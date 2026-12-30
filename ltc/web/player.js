'use strict';
/* El reproductor. Los comandos pasan siempre por la computadora, igual que los
   del teléfono; acá sólo se obedecen los que llegan y se cuenta cómo va. */
const SCENES = 8, LANE = 150;

class PlayerView {
  constructor(e) {
    this.v = h('video', { playsinline: '' }); this.v.disableRemotePlayback = true;
    this.cue = h('div.cue'); this.spin = h('div.wait'); this.over = h('div.over');
    this.el = h('div.player', { onclick: () => this.key('ok') }, this.v, this.over, this.cue, this.spin);
    this.mode = ''; this.tab = 0; this.focus = 'tabs'; this.delay = 0; this.cues = [];
    const v = this.v;
    v.onplaying = () => this.report(); v.onpause = () => { if (!v.ended && !this.dead) this.report(); };
    v.onwaiting = () => this.nearEnd() ? this.finish() : this.report(); v.onseeked = () => this.report();
    v.onended = () => this.finish(); v.onerror = () => this.fail();
    v.ontimeupdate = () => this.subtitles();
    this.timer = setInterval(() => { this.report(); if (this.mode) this.paint(); }, 1000);
    this.load(e);
  }
  load(e) {
    Object.assign(this, { url: e.url, title: e.title, total: e.duration, offset: e.offset, live: e.live, tracks: e.tracks, scale: e.scale || 1, dead: false, target: null });
    clearTimeout(this.ending);
    // Los .vtt ya vienen corridos por el retraso que había al cargar.
    this.base = this.delay = this.delayIn(e); this.pick(e.sub);
    this.cue.style.fontSize = 58 * this.scale + 'px';
    const v = this.v; v.src = e.url;
    v.onloadedmetadata = () => { if (!e.live && e.start) v.currentTime = e.start; };
    if (!e.paused) v.play().catch(err => { if (err.name === 'NotAllowedError') toast('Press OK to start'); });
    this.show('info'); this.paint();
  }
  delayIn(e) { const t = e.tracks[0]; return t ? parseFloat(new URL(t.url, location).searchParams.get('d')) || 0 : 0; }
  get now() { return this.offset + this.v.currentTime; }
  nearEnd() { return this.total && this.now > this.total - 1.5; }
  get state() { const v = this.v; return v.paused ? 'PAUSED' : v.seeking || v.readyState < 3 ? 'BUFFERING' : 'PLAYING'; }

  report(extra) {
    if (this.dead) return;
    const s = this.state; this.spin.classList.toggle('hide', s !== 'BUFFERING');
    post(Object.assign({ url: this.url, state: s, position: this.v.currentTime }, extra));
  }
  /* Si hay un capítulo siguiente, la computadora lo manda enseguida: se espera
     un poco antes de volver a la biblioteca. */
  finish() { if (this.dead) return; this.report({ state: 'IDLE', reason: 'FINISHED' }); this.dead = true; this.ending = setTimeout(() => this.leave(), 3000); }
  fail() {
    if (this.dead || !this.v.getAttribute('src')) return;
    if (this.nearEnd()) return this.finish();
    this.report({ state: 'IDLE', reason: 'ERROR' }); this.dead = true;
    toast('This video stopped: the TV could not read it'); this.leave();
  }
  leave() { if (nav.stack.includes(this)) { while (nav.top !== this) nav.pop(); nav.pop(); } }
  closed() { clearInterval(this.timer); clearTimeout(this.hider); clearTimeout(this.seeker); clearTimeout(this.ending); this.dead = true; this.v.removeAttribute('src'); this.v.load(); player = null; refresh(); }

  /* --- subtítulos --- */
  async pick(id) {
    this.sub = id; this.cues = []; this.subtitles();
    const t = this.tracks.find(x => x.id === id);
    if (!t) return;
    try { const r = await fetch(t.url); if (!r.ok) throw 0; const c = parseVtt(await r.text()); if (this.sub === id) { this.cues = c; this.subtitles(); } } catch (e) { toast('Those subtitles could not be loaded'); }
  }
  get shift() { return this.delay - this.base; }
  subtitles() {
    const t = this.v.currentTime - this.shift, on = this.cues.filter(c => t >= c.a && t < c.b).map(c => c.html).join('\n');
    if (this.lineNow !== on) { this.lineNow = on; this.cue.innerHTML = on; }
    if (this.mode === 'full' && this.tab === 1) this.lane();
  }

  /* --- lo que se muestra encima --- */
  show(mode) {
    this.mode = mode; clearTimeout(this.hider);
    this.over.classList.toggle('show', !!mode); this.cue.style.bottom = mode === 'full' ? '360px' : mode ? '170px' : '70px';
    if (mode && !(mode === 'full' && this.tab === 1)) this.hider = setTimeout(() => { if (this.v.paused) return; this.show(''); }, mode === 'full' ? 9000 : 3500);
    if (mode) this.paint();
  }
  tabs() { return ['Scenes', this.cues.length || this.sub != null ? 'Subtitle timing' : null, 'Subtitles', this.item && this.item.audio && this.item.audio.length > 1 ? 'Audio' : null, 'Back to the library']; }
  paint() {
    const full = this.mode === 'full', at = this.target == null ? this.now : this.target, kids = [
      h('h1.head.shadow', { style: 'position:absolute;left:96px;top:50px;font-size:44px;max-width:1300px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, this.title),
      h('div.num.shadow', { style: 'position:absolute;right:96px;top:56px' }, `${time(at)} of ${time(this.total)}`),
      h('div.seekline', {}, h('i', { style: `width:${this.total ? clamp(at / this.total * 100, 0, 100) : 0}%` }))];
    if (!full) kids.push(h('div.shadow', { style: 'position:absolute;left:96px;right:96px;bottom:60px;text-align:center;font-size:40px;font-weight:600' }, this.target != null ? h('span.num', { style: 'font-size:72px' }, time(this.target)) : this.v.paused ? 'Paused' : ''));
    else {
      kids.push(h('div.tabs', {}, this.tabs().map((t, k) => t && h('span', { class: k === this.tab ? (this.focus === 'tabs' ? 'on' : 'here') : '' }, t))));
      if (this.tab === 0) {
        const id = this.item && this.item.id;
        kids.push(h('div.scenes', {}, Array.from({ length: SCENES }, (_, k) => h('div.scene' + (k === this.scene ? (this.focus === 'body' ? '.on' : '.at') : ''), {}, id && pic(frame(id, 480, this.total * k / SCENES), 'cover'), h('b.shadow', {}, time(this.total * k / SCENES))))));
        if (this.focus === 'body') kids.push(h('div.head.shadow', { style: 'position:absolute;left:0;right:0;top:600px;text-align:center;font-size:110px;line-height:1;font-weight:750;color:var(--accent)' }, 'Play from ' + time(this.total * this.scene / SCENES)));
      }
      if (this.tab === 1) {
        this.laneEl = h('div.lane'); const d = Math.round(this.delay * 10) / 10;
        kids.push(this.laneEl, h('div.num', { style: 'position:absolute;left:0;right:0;top:962px;text-align:center;font-size:38px;font-weight:700' }, (this.focus === 'body' ? '‹   ' : '') + (d ? `${Math.abs(d).toFixed(1)} s ${d < 0 ? 'earlier' : 'later'}` : 'In sync') + (this.focus === 'body' ? '   ›' : '')));
      }
    }
    // Volver a crear las miniaturas en cada segundo las haría parpadear.
    const sig = [full, this.tab, this.focus, this.scene, this.item && this.item.id].join();
    if (full && this.tab === 0 && this.sig === sig) { const o = this.over.children; o[1].textContent = kids[1].textContent; o[2].replaceWith(kids[2]); return; }
    this.sig = sig; this.over.replaceChildren(...kids); if (full && this.tab === 1) this.lane();
  }
  lane() {
    if (!this.laneEl) return;
    const t = this.v.currentTime - this.shift;
    this.laneEl.replaceChildren(...this.cues.filter(c => c.b > t - 7 && c.a < t + 7).map(c => h('span', { class: t >= c.a && t < c.b ? 'on' : '', style: `left:${960 + (c.a - t) * LANE}px;width:${Math.max(40, (c.b - c.a) * LANE - 6)}px` }, c.text)));
  }

  /* --- control remoto --- */
  cmd(cmd, value) { api('/api/cmd', { cmd, value }).catch(e => toast(e.message)); }
  /* Varias flechas seguidas son un solo salto. */
  skip(by) {
    this.target = clamp((this.target == null ? this.now : this.target) + by, 0, Math.max(0, this.total - 2)); this.show('info');
    clearTimeout(this.seeker); this.seeker = setTimeout(() => { this.cmd('seek', this.target); this.landed = setTimeout(() => { this.target = null; if (this.mode) this.paint(); }, 900); }, 450); clearTimeout(this.landed);
  }
  key(k) {
    if (k === 'playpause') return this.cmd('toggle'), this.show(this.mode || 'info');
    if (k === 'play' || k === 'pause') return this.cmd(k), this.show(this.mode || 'info');
    if (k === 'rewind' || k === 'forward') return this.skip(k === 'rewind' ? -30 : 30);
    if (k === 'next') return this.cmd('next');
    if (this.mode !== 'full') {
      if (k === 'left' || k === 'right') return this.skip(k === 'left' ? -10 : 10);
      if (k === 'ok') { this.cmd('toggle'); return this.show('info'); }
      if (k === 'up' || k === 'down') { this.tab = 0; this.focus = 'tabs'; this.scene = clamp(Math.round(this.now / (this.total || 1) * SCENES), 0, SCENES - 1); return this.show('full'); }
      return;
    }
    if (this.focus === 'tabs') {
      const t = this.tabs();
      if (k === 'left' || k === 'right') { let n = this.tab; do n += k === 'left' ? -1 : 1; while (n >= 0 && n < t.length && !t[n]); if (n >= 0 && n < t.length) this.tab = n; }
      else if (k === 'down' || k === 'ok') {
        if (this.tab < 2) this.focus = 'body';
        else if (k === 'ok' && this.tab === 2) return this.chooseSub();
        else if (k === 'ok' && this.tab === 3) return this.chooseAudio();
        else if (k === 'ok') return this.cmd('stop');
      } else if (k === 'up') return this.show('');
    } else if (k === 'up') this.focus = 'tabs';
    else if (this.tab === 0) {
      if (k === 'left' || k === 'right') this.scene = clamp(this.scene + (k === 'left' ? -1 : 1), 0, SCENES - 1);
      else if (k === 'ok') { this.cmd('seek', this.total * this.scene / SCENES); return this.show('info'); }
    } else if (k === 'left' || k === 'right') { this.delay = Math.round((this.delay + (k === 'left' ? -.1 : .1)) * 10) / 10; this.subtitles(); clearTimeout(this.tuner); this.tuner = setTimeout(() => this.cmd('delay', this.delay), 250); }
    else if (k === 'ok') return this.show('');
    this.show('full');
  }
  chooseSub() { nav.push(menu('Subtitles', [{ t: 'Off', value: null }, ...this.tracks.map(t => ({ t: t.name, value: t.id }))], this.sub == null ? null : this.sub, v => this.cmd('sub', v))); }
  chooseAudio() {
    const a = this.item.audio; nav.push(menu('Audio', a.map(x => ({ t: x.label, value: x.index })), this.audio == null ? (a.find(x => x.default) || a[0]).index : this.audio, v => { this.audio = v; playItem(this.item, this.now, { audio: v, sub: this.sub == null ? 'off' : this.sub }); }));
  }
  back() {
    if (this.dead) { this.leave(); return true; }
    if (this.mode === 'full') { if (this.focus === 'body') { this.focus = 'tabs'; this.show('full'); } else this.show(''); return true; } this.cmd('stop'); return true;
  }

  /* --- lo que manda la computadora --- */
  obey(e) {
    const v = this.v;
    if (e.cmd === 'play') v.play().catch(() => {}); else if (e.cmd === 'pause') v.pause();
    else if (e.cmd === 'seek') { v.currentTime = e.position; this.subtitles(); this.show(this.mode || 'info'); }
    else if (e.cmd === 'sub') this.pick(e.id); else if (e.cmd === 'delay') { this.delay = e.value; this.subtitles(); if (this.mode) this.paint(); }
    else if (e.cmd === 'stop') { this.report({ state: 'IDLE', reason: 'CANCELLED' }); this.leave(); }
  }
}
