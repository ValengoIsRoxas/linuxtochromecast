'use strict';
/* El control remoto: lo que se está viendo, visto desde el sillón. */
const PAUSE = () => svg('<path d="M6 4h4.500v16H6zM13.500 4H18v16h-4.500z" fill="currentColor"/>');
const VOL = () => svg('<path d="M4 9v6h4l5 4V5L8 9zM16 9c1.300 1.600 1.300 4.400 0 6M18.500 6.500c2.700 3 2.700 8 0 11" fill="none" stroke="currentColor" stroke-width="2"/>');
const STRIP = 78;   // píxeles por segundo en la tira de subtítulos

function send(cmd, value) {
  return api('/api/cmd', { cmd, value }).then(onStatus).catch(e => { if (page && page.fail) page.fail(e.message); });
}

/* Un botón que pide confirmación tocándolo de nuevo. */
function twice(el, ask, go) {
  const was = el.textContent; let armed = 0;
  el.onclick = () => {
    if (armed) { clearTimeout(armed); armed = 0; el.textContent = was; return go(); }
    el.textContent = ask; armed = setTimeout(() => { armed = 0; el.textContent = was; }, 3000);
  };
  return el;
}

class Remote {
  constructor() {
    const b = (t, label, go) => h('button', { 'aria-label': label, onclick: go }, t);
    this.title = h('h1.head'); this.dev = h('span'); this.say = h('div.say', { 'aria-hidden': 'true' });
    this.pp = h('button.pp', { onclick: () => send('toggle') });
    this.pos = h('span.num'); this.dur = h('span.num'); this.ends = h('div.mute.num', { style: 'text-align:center' });
    this.seek = h('input.range', { type: 'range', min: 0, max: 1000, step: 1, 'aria-label': 'Position' });
    this.seek.oninput = () => { this.dragging = true; this.showTime(this.seek.value / 1000 * this.s.duration); };
    this.seek.onchange = () => { this.dragging = false; send('seek', this.seek.value / 1000 * this.s.duration); };
    this.vol = h('input.range', { type: 'range', min: 0, max: 100, 'aria-label': 'Volume', style: '--fill:var(--ink)' });
    this.vol.oninput = () => { this.volDrag = true; this.vol.style.setProperty('--v', this.vol.value + '%'); };
    this.vol.onchange = () => { this.volDrag = false; send('volume', this.vol.value / 100); };
    this.mute = h('button.link', { onclick: () => send('mute', !this.s.muted) }, 'Mute');
    this.off = h('button.num', { onclick: () => send('delay', 0), title: 'Back to zero' });
    this.strip = h('div.strip', { 'aria-hidden': 'true' });
    this.timing = h('div.timing', {}, h('div.cap', {}, h('span', {}, 'Subtitle timing'), this.off), this.strip,
      h('div.nudge', {}, [-.5, -.1, .1, .5].map(v => h('button', { 'aria-label': `Show subtitles ${Math.abs(v)} seconds ${v < 0 ? 'earlier' : 'later'}`, onclick: () => send('nudge_delay', v) }, (v < 0 ? '−' : '+') + Math.abs(v)))));
    this.subs = h('div.chips', { role: 'group', 'aria-label': 'Subtitles' }); this.next = h('button.link', { onclick: () => send('next') });
    this.stop = twice(h('button.link', {}, single ? 'Stop and quit' : 'Stop'), 'Tap again to stop', () => single ? send('quit').then(() => { ended = 'Done. You can close this tab.'; this.error(); }) : send('stop').then(() => go('/')));
    this.box = h('div.box', { role: 'alert' }); this.how = h('details', {}, h('summary'), h('p'));
    this.bg = h('div.bg');
    const keys = mid => h('div.keys', {}, b('−30', 'Back 30 seconds', () => send('skip', -30)), b('−10', 'Back 10 seconds', () => send('skip', -10)), mid, b('+10', 'Forward 10 seconds', () => send('skip', 10)), b('+30', 'Forward 30 seconds', () => send('skip', 30)));
    this.ring = theme === 'shelf' && h('div.ring', {}, this.disk = h('div.disk'), this.pp);
    this.main = h('div', { style: 'display:contents' }, this.ring, this.say, this.ring ? keys(this.ends) : keys(this.pp),
      h('div.slide', {}, this.pos, this.seek, this.dur), !this.ring && this.ends, this.timing, this.subs,
      h('div.slide', {}, VOL(), this.vol, this.mute), h('div.foot', {}, this.how, this.next, this.stop));
    this.idle = h('div', { style: 'flex:1;display:grid;place-items:center;text-align:center;font-size:19px' });
    this.el = h('div.remote', {}, this.bg, h('div.inner', {}, wide() && !single && h('a.backlink', { href: '#/' }, CHEV(), 'Back to the library'), h('div.hd', {}, this.title, this.dev), this.box, this.main, this.idle));
    this.cues = []; this.timer = setInterval(() => this.tick(), 200); this.status(status);
  }
  closed() { clearInterval(this.timer); }
  fail(text) { this.note = text; this.error(); }

  status(s) {
    if (!s) return this.error();
    this.s = s; const on = s.phase ? s.phase === 'playing' : !!s.title, it = s.item, wait = s.loading || s.pending;
    this.main.classList.toggle('hide', !on); this.main.style.display = on ? 'contents' : 'none'; this.idle.classList.toggle('hide', on);
    this.dev.textContent = s.device; this.title.textContent = on ? titleOf(it) || s.title : wait ? titleOf(wait) : 'Nothing is playing';
    if (!on) {
      const text = s.loading ? `Starting on ${s.device}…` : s.pending ? (converted(s.pending.conversion) || 'Converting') + '. It starts by itself when it is ready.' : 'Pick something from the library and it shows up here.';
      if (this.idleText !== text) { this.idleText = text; this.idle.replaceChildren(h('div', {}, text, h('br'), s.pending && !s.loading && h('button.link', { onclick: () => api('/api/cancel', { id: s.pending.id }).then(onStatus) }, 'Cancel conversion'))); }
      this.bg.replaceChildren(); this.pic = this.key = null; return this.error();
    }
    this.at = performance.now();
    const play = s.playing && !ended; if (this.play !== play) { this.play = play; this.pp.replaceChildren(play ? PAUSE() : PLAY()); this.pp.setAttribute('aria-label', play ? 'Pause' : 'Play'); }
    // Un cuadro por minuto: cada uno hay que sacarlo del video.
    const shot = it && (this.ring ? it.id : `/frame/${it.id}?w=960&t=${Math.floor(s.position / 60) * 60}`);
    if (shot && shot !== this.pic) {
      this.pic = shot;
      if (this.ring) { const c = cardOf(it), L = c && look(c); if (L) { L.load(); L.ready.then(() => { if (L.art) this.disk.replaceChildren(h('img.cover', { src: L.art, alt: '', style: 'object-position:50% 24%' })); if (L.glow) this.bg.replaceChildren(h('img.cover', { src: L.glow, alt: '' })); }); } }
      else { const im = pic(shot); im.addEventListener('load', () => setTimeout(() => { while (this.bg.children.length > 1) this.bg.firstChild.remove(); }, 400)); this.bg.append(im); }
    }
    const key = [s.active_sub, s.subs.length, it ? it.id : s.title].join(); if (this.key !== key) { this.key = key; this.tracks(); }
    const d = Math.round(s.sub_delay * 10) / 10; this.off.textContent = d ? `${Math.abs(d).toFixed(1)} s ${d < 0 ? 'earlier' : 'later'}` : 'In sync';
    this.timing.classList.toggle('hide', s.active_sub == null);
    if (!this.volDrag) { this.vol.value = s.muted ? 0 : s.volume * 100; this.vol.style.setProperty('--v', this.vol.value + '%'); } this.mute.textContent = s.muted ? 'Unmute' : 'Mute';
    this.next.classList.toggle('hide', !s.next); if (s.next) this.next.textContent = `Next: S${s.next.season} E${s.next.episode}`;
    this.how.children[0].textContent = { direct: 'Plays as it is', remux: 'Repackaged for the TV', transcode: 'Converted for the TV' }[s.mode] || s.mode; this.how.children[1].textContent = (s.mode_detail || []).join('. ');
    this.error(); this.tick();
  }
  tracks() {
    const s = this.s, on = s.active_sub;
    this.subs.replaceChildren(...(s.subs.length ? [...s.subs.map(t => [t.label, t.id]), ['Off', null]].map(([t, id]) => h('button.chip', { 'aria-pressed': String(on === id), onclick: () => send('sub', id == null ? 'off' : id) }, t)) : [h('span.mute', {}, 'This file has no text subtitles.')]));
    this.cues = []; if (on == null) return;
    fetch(`/sub/${on}.vtt?plain=1`).then(r => r.ok ? r.text() : '').then(t => { if (this.s.active_sub === on) this.cues = parseVtt(t); }).catch(() => {});
  }
  error() {
    const s = this.s || {}, lost = s.connected === false && 'Lost the connection to the Chromecast. Check that it is on and on the same Wi-Fi.';
    const text = ended || (offline && 'Can’t reach ltc. Is it still running on your computer?') || lost || s.library_error || '', soft = s.error && s.error !== dismissed ? s.error : '', key = [text, soft, s.error_kind, this.note].join('|');
    if (key === this.errKey) return; this.errKey = key; this.box.classList.toggle('hide', !text && !soft && !this.note); this.box.classList.toggle('calm', !!ended);
    if (ended) { this.main.style.display = 'none'; this.bg.replaceChildren(); }
    if (text || !soft) return this.box.replaceChildren(text || this.note || '');
    const playback = s.error_kind === 'playback';
    this.box.replaceChildren(h('b', {}, playback ? 'The Chromecast couldn’t play this video.' : 'Some subtitles couldn’t be loaded and were skipped.'), h('details', {}, h('summary', {}, 'Details'), h('p', {}, soft)),
      h('button.b', { onclick: () => { if (playback) send('retry'); else { dismissed = soft; this.error(); } } }, playback ? 'Try again' : 'Dismiss'));
  }
  get now() { const s = this.s; return clamp(s.position + (s.playing && !ended ? (performance.now() - this.at) / 1000 : 0), 0, s.duration || 1e9); }
  showTime(p) {
    const s = this.s, v = s.duration ? p / s.duration * 100 : 0, left = Math.max(0, s.duration - p);
    this.pos.textContent = time(p); this.dur.textContent = time(s.duration); this.seek.style.setProperty('--v', v + '%'); this.seek.setAttribute('aria-valuetext', time(p)); if (!this.dragging) this.seek.value = v * 10;
    this.ends.textContent = !s.duration ? '' : this.ring ? time(left) + ' left' : `${time(left)} left` + (s.playing ? ', ends at ' + new Date(Date.now() + left * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : s.buffering ? ', loading' : ', paused');
    if (this.ring) this.ring.style.background = `conic-gradient(var(--accent) ${v}%, rgba(0,0,0,.55) ${v}%)`;
  }
  tick() {
    const s = this.s; if (!s || !s.title || this.main.style.display === 'none') return;
    if (!this.dragging) this.showTime(this.now);
    const t = this.now - s.sub_delay, near = this.cues.filter(c => c.b > t - 6 && c.a < t + 6), half = this.strip.clientWidth / 2;
    const text = near.filter(c => t >= c.a && t < c.b).map(c => { const d = h('div'); d.innerHTML = c.html; return d.textContent; }).join('\n'); if (this.say.textContent !== text) this.say.textContent = text;
    this.strip.replaceChildren(...near.map(c => h('span', { class: t >= c.a && t < c.b ? 'on' : '', style: `left:${half + (c.a - t) * STRIP}px;width:${Math.max(34, (c.b - c.a) * STRIP - 4)}px` }, c.text)));
  }
}
