"""Que la computadora no se suspenda en la mitad de la película.

El video sale de acá: si la máquina se duerme, el televisor se queda sin nada.
Y como se maneja con el control remoto, para el escritorio no hay nadie usándola.

El pedido lo sostiene un proceso aparte (`systemd-inhibit … cat`) que lee de
nosotros: si ltc se cierra, aunque sea de golpe, el `cat` termina y el pedido se
va con él. Nunca queda la computadora despierta de más.
"""

from __future__ import annotations

import os
import shutil
import subprocess
import threading
import time

from .logutil import get_logger

log = get_logger("awake")

# Una pausa para ir a la cocina, o el rato entre dos capítulos, no la sueltan.
GRACE = 300.0

REASON = "Playing a video on the TV"


def _command() -> list[str] | None:
    if not (systemd := shutil.which("systemd-inhibit")):
        return None
    cmd = [systemd, "--what=sleep:idle", "--who=LTC", f"--why={REASON}", "--mode=block", "cat"]
    # A GNOME hay que decírselo también en su idioma. Con el de systemd alcanza
    # para frenarlo, pero intenta una vez, falla, y después de la película no
    # vuelve a intentar: la máquina quedaba prendida toda la noche.
    if "GNOME" in os.environ.get("XDG_CURRENT_DESKTOP", "").upper().split(":") \
            and (gnome := shutil.which("gnome-session-inhibit")):
        cmd = [gnome, "--app-id", "ltc", "--reason", REASON, "--inhibit", "suspend", *cmd]
    return cmd


class KeepAwake:
    def __init__(self, enabled: bool = True, grace: float = GRACE):
        self._command = _command() if enabled else None
        self._grace = grace
        self._proc: subprocess.Popen | None = None
        self._last_active = 0.0
        self._lock = threading.Lock()

    @property
    def held(self) -> bool:
        return self._proc is not None and self._proc.poll() is None

    def update(self, active: bool) -> None:
        """Se llama seguido, con si hay algo reproduciéndose en este momento."""
        with self._lock:
            now = time.monotonic()
            if active:
                self._last_active = now
                if self._proc is None:
                    self._hold()
            elif self._proc is not None and now - self._last_active > self._grace:
                self._release()

    def close(self) -> None:
        with self._lock:
            self._release()
            self._command = None

    def _hold(self) -> None:
        if self._command is None:
            return
        try:
            self._proc = subprocess.Popen(
                self._command, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL, start_new_session=True)
        except OSError as exc:
            log.warning("No se puede evitar la suspensión: %s", exc)
            self._command = None

    def _release(self) -> None:
        proc, self._proc = self._proc, None
        if proc is None:
            return
        try:
            proc.stdin.close()
            proc.wait(timeout=3)
        except (OSError, subprocess.TimeoutExpired):
            proc.kill()
            proc.wait()
