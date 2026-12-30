"""La interfaz propia en el televisor.

El receptor por defecto del Chromecast sólo sabe mostrar un video. Acá le
pedimos que abra una página servida por ltc (`/tv`): la biblioteca, manejada
con las flechas del control remoto, que además reproduce ella misma el video y
dibuja los subtítulos.

Del otro lado nada cambia: `ScreenCaster` se comporta como un `Caster`, así que
`Session`, `Player` y el control del teléfono siguen igual. Mientras la página
esté viva los comandos van a ella; si no está (la cerraron, el tele no la pudo
abrir), se castea al receptor de siempre.

    servidor → página   GET /api/tv/events?since=N   (long-poll)
    página → servidor   POST /api/tv/state           (estado del <video>)
"""

from __future__ import annotations

import threading
import time
from dataclasses import dataclass

from pychromecast.controllers.dashcast import APP_DASHCAST, DashCastController

from .caster import Caster, Device
from .logutil import get_logger

log = get_logger("screen")

# Cuánto se retiene un pedido de eventos sin novedades.
POLL_SECONDS = 15.0
# Sin noticias de la página por más que esto, se la da por cerrada.
SILENCE = 6.0
# Lo que el receptor dice cuando no hay ninguna aplicación abierta.
IDLE_APPS = (None, "", "E8C28D3C")

STATES = ("IDLE", "PLAYING", "PAUSED", "BUFFERING")


@dataclass
class ScreenStatus:
    """Los campos de `MediaStatus` que mira el resto del programa."""
    content_id: str | None = None
    player_state: str = "IDLE"
    idle_reason: str | None = None
    current_time: float = 0.0
    media_session_id: int = 1


class Screen:
    """El buzón entre el servidor y la página del televisor."""

    def __init__(self):
        self._cond = threading.Condition()
        self._events: list[dict] = []
        self._seq = 0
        self._polls = 0
        self._last_seen = 0.0
        self._closed = False
        self._page = ""
        self._status = ScreenStatus()
        self._status_at = 0.0

    # --- la página ---

    @property
    def alive(self) -> bool:
        with self._cond:
            return self._alive()

    def _alive(self) -> bool:
        if self._closed:
            return False
        return self._polls > 0 or time.monotonic() - self._last_seen < SILENCE

    def wait(self, page: str, since: int, timeout: float = POLL_SECONDS) -> dict:
        """Los eventos posteriores a `since`; espera si todavía no hay.

        Una página recién abierta manda `since=-1`: no le interesan los
        comandos viejos, sólo desde qué número escuchar.
        """
        with self._cond:
            # Una que ya estaba escuchando y encuentra a otra en su lugar no la
            # desplaza. Si no hay ninguna, es que ltc se reinició.
            if page != self._page and since >= 0:
                if self._page:
                    return {"seq": self._seq, "events": [], "replaced": True}
                since = -1
            if page != self._page:
                # Se abrió de nuevo: lo que reproducía la anterior ya no existe.
                if self._page and self._status.player_state != "IDLE":
                    self._set(ScreenStatus(self._status.content_id, "IDLE", "CANCELLED",
                                           self._status.current_time))
                self._page, self._closed = page, False
            self._last_seen = time.monotonic()
            if since < 0:
                return {"seq": self._seq, "events": []}
            self._polls += 1
            try:
                self._cond.wait_for(
                    lambda: self._seq > since or page != self._page, timeout)
            finally:
                self._polls -= 1
                self._last_seen = time.monotonic()
            if page != self._page:
                return {"seq": self._seq, "events": [], "replaced": True}
            return {"seq": self._seq,
                    "events": [e for e in self._events if e["seq"] > since]}

    def push(self, cmd: str, **data) -> None:
        with self._cond:
            self._seq += 1
            self._events.append({"seq": self._seq, "cmd": cmd, **data})
            del self._events[:-50]
            self._cond.notify_all()

    def report(self, page: str, data: dict) -> None:
        """Lo que cuenta la página: el estado de su `<video>`, o que se cierra."""
        with self._cond:
            if page != self._page:
                return
            self._last_seen = time.monotonic()
            if data.get("closed"):
                self._closed = True
                return
            url = data.get("url")
            # Una carga nueva ya reemplazó a ésta: el informe llega tarde.
            if url and self._status.content_id and url != self._status.content_id:
                return
            state = str(data.get("state", "IDLE"))
            if state not in STATES:
                raise ValueError(f"Unknown state: {state!r}")
            self._set(ScreenStatus(
                self._status.content_id, state,
                str(data["reason"]) if data.get("reason") else None,
                max(0.0, float(data.get("position") or 0.0))))

    # --- el estado, como lo espera Player ---

    def _set(self, status: ScreenStatus) -> None:
        self._status, self._status_at = status, time.monotonic()

    def loading(self, url: str, position: float) -> None:
        with self._cond:
            self._set(ScreenStatus(url, "BUFFERING", None, position))

    @property
    def status(self) -> ScreenStatus:
        with self._cond:
            status = self._status
            if status.player_state != "IDLE" and not self._alive():
                # Apretaron Inicio en el tele, o se apagó: se terminó acá.
                status = ScreenStatus(status.content_id, "IDLE", "CANCELLED",
                                      status.current_time)
            return status

    def position(self) -> float:
        with self._cond:
            at = self._status.current_time
            if self._status.player_state == "PLAYING":
                # La página informa cada segundo; lo del medio se estima.
                at += min(2.0, time.monotonic() - self._status_at)
            return at


class ScreenCaster(Caster):
    """Un `Caster` que prefiere la página de ltc al receptor por defecto."""

    def __init__(self, device: Device, timeout: float = 15.0, screen: Screen | None = None):
        super().__init__(device, timeout)
        self.screen = screen or Screen()
        # True mientras lo que se reproduce lo reproduce la página.
        self._on_page = False
        self._dash = DashCastController()
        self.cast.register_handler(self._dash)

    # --- abrirla ---

    def open_screen(self, url: str, *, take_over: bool = True) -> bool:
        """Abre la interfaz en el tele. Sin `take_over`, sólo si está libre."""
        if self.screen.alive:
            return True
        app = self.cast.app_id
        if app not in IDLE_APPS:
            if not take_over and app != APP_DASHCAST:
                log.info("El tele está usando %s: no se abre la interfaz", app)
                return False
            # Con la página ya cargada DashCast no escucha más: hay que cerrarlo
            # para que acepte otra dirección.
            self.cast.quit_app()
            deadline = time.monotonic() + 5
            while self.cast.app_id == app and time.monotonic() < deadline:
                time.sleep(0.1)
        # `force` navega a la página en vez de meterla en un iframe, que desde
        # un sitio https no puede cargar un http de la red local.
        self._dash.load_url(url, force=True)
        return True

    # --- reproducción ---

    def load(self, url: str, content_type: str, **kw) -> None:
        self._on_page = self.screen.alive
        if not self._on_page:
            return super().load(url, content_type, **kw)
        self.failure = ""
        start = kw.get("current_time")
        self.screen.loading(url, start or 0.0)
        self.screen.push("load", url=url, type=content_type, title=kw.get("title", ""),
                         duration=kw.get("duration") or 0.0, live=bool(kw.get("live")),
                         start=start or 0.0,
                         offset=kw.get("offset") or 0.0,
                         paused=bool(kw.get("paused")),
                         scale=(kw.get("text_style") or {}).get("fontScale", 1.0),
                         tracks=[{"id": t["trackId"], "url": t["trackContentId"],
                                  "name": t["name"], "lang": t["language"]}
                                 for t in kw.get("tracks") or []],
                         sub=kw.get("active_track_id"))

    def play(self) -> None:
        self.screen.push("play") if self._on_page else super().play()

    def pause(self) -> None:
        self.screen.push("pause") if self._on_page else super().pause()

    def seek(self, position: float) -> None:
        if not self._on_page:
            return super().seek(position)
        self.screen.push("seek", position=max(0.0, position))

    def stop(self) -> None:
        self.screen.push("stop") if self._on_page else super().stop()

    def enable_subtitle(self, track_id: int) -> None:
        self.screen.push("sub", id=track_id) if self._on_page \
            else super().enable_subtitle(track_id)

    def disable_subtitle(self, track_id: int) -> None:
        self.screen.push("sub", id=None) if self._on_page \
            else super().disable_subtitle(track_id)

    def shift_subtitles(self, delay: float) -> bool:
        """La página corre los subtítulos sola: no hace falta recargar el video."""
        if not self._on_page:
            return False
        self.screen.push("delay", value=delay)
        return True

    # --- estado ---

    @property
    def status(self):
        return self.screen.status if self._on_page else super().status

    @property
    def player_state(self) -> str:
        return self.screen.status.player_state if self._on_page else super().player_state

    def position(self) -> float:
        return self.screen.position() if self._on_page else super().position()
