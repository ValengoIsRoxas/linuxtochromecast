'use strict';
let theme = document.body.dataset.theme, player = null, home = null, starting = '';

const post = data => fetch('/api/tv/state', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ page: PAGE_ID }, data)) }).catch(() => {});

function playItem(item, start, more) {
  starting = item.id;
  toast('Starting…', 0);
  api('/api/play', Object.assign({ id: item.id, wait: false }, start == null ? {} : { start }, more)).catch(e => { starting = ''; toast(e.message); });
}
const openCard = c => nav.push(new Film(c));

/* --- una película o serie, en su propia pantalla --- */
class Film {
  constructor(c) {
    this.c = c; this.at = 0; this.sub = 'auto'; this.audio = null; this.el = h('div.screen');
    this.build();
    api('/api/item/' + c.item.id).then(d => { this.d = d; this.build(); }).catch(e => { this.error = e.message; this.build(); });
  }
  subName() {
    const d = this.d, id = this.sub === 'auto' ? d.default_sub : this.sub === 'off' ? null : this.sub, t = d.subs.find(s => s.id === id);
    return t ? t.label : d.subs.length ? 'Off' : 'none in this file';
  }
  options() {
    const { c, d } = this, more = () => Object.assign({ sub: this.sub }, this.audio == null ? {} : { audio: this.audio });
    return [{ t: action(c.item), play: true, go: () => playItem(c.item, null, more()) },
      started(c.item) && { t: 'From the beginning', go: () => playItem(c.item, 0, more()) },
      c.kind === 'show' && { t: 'Episodes', go: () => nav.push(new Episodes(c)) },
      d && { t: 'Subtitles: ' + this.subName(), go: () => { if (d.subs.length) nav.push(menu('Subtitles', [{ t: 'Off', value: 'off' }, ...d.subs.map(s => ({ t: s.label, value: s.id }))], this.sub === 'auto' ? d.default_sub : this.sub, v => { this.sub = v; this.build(); })); else toast('Add a subtitle from your phone or computer'); } },
      d && d.audio.length > 1 && { t: 'Audio', go: () => nav.push(menu('Audio', d.audio.map(a => ({ t: a.label, value: a.index })), this.audio == null ? (d.audio.find(a => a.default) || d.audio[0]).index : this.audio, v => { this.audio = v; this.build(); })) },
    ].filter(Boolean);
  }
  meta() {
    const { c, d } = this, bits = [c.kind === 'show' ? metaOf(Object.assign({}, c, { meta: null })) : c.year, c.kind === 'movie' && d && d.duration && long(d.duration), started(c.item) && c.item.progress.duration && left(c.item)];
    return [bits.filter(Boolean).join(', '), this.error || (d && d.mode === 'transcode' && !d.saved ? 'This one is converted while it plays' : '')].filter(Boolean).join('. ');
  }
  build() {
    const o = this.options(); this.at = clamp(this.at, -1, o.length - 1);
    this.back$ = h('div.back.shadow', { onclick: () => goBack() }, h('span', { style: 'display:inline-block;width:26px;margin-right:14px;vertical-align:-3px' }, CHEV()), 'Back');
    this.row = h('div.row', { style: (theme === 'full' ? 'font-size:36px;' : 'flex-direction:column;align-items:flex-start;gap:14px;font-size:34px;') });
    const title = h('h1.big'), meta = h('div', { style: 'font-size:32px;font-weight:500;margin:18px 0 26px' }, this.meta());
    if (theme === 'full') {
      if (!this.bg) this.bg = pic(frame(this.c.item.id, 1920));
      this.el.replaceChildren(this.bg, h('div.fill', { style: 'background:linear-gradient(to top,rgba(7,7,6,.94) 0%,rgba(7,7,6,.74) 24%,rgba(7,7,6,.34) 46%,rgba(7,7,6,0) 66%),linear-gradient(to bottom,rgba(7,7,6,.6) 0%,rgba(7,7,6,0) 16%)' }), this.back$,
        h('div.shadow', { style: 'position:absolute;left:96px;right:96px;bottom:76px;display:flex;flex-direction:column;align-items:flex-start' }, title, meta, this.row));
      fitTitle(title, this.c.t, 1728, 270);
    } else {
      const L = look(this.c);
      if (!this.box) { this.box = h('div', { style: 'position:absolute;left:104px;bottom:116px;transform-origin:0 100%;transform:scale(1.5)' }); this.lamp = h('img.glow.hide', { alt: '', style: 'left:0;top:-80px;width:1700px;height:1100px' }); L.load(); L.ready.then(() => { this.box.append(openCase(this.c)); if (L.glow) { this.lamp.src = L.glow; this.lamp.classList.remove('hide'); } }); }
      this.el.replaceChildren(h('div', { style: 'position:absolute;left:0;top:-60px;width:1920px;height:960px;background:url(/web/img/wall.jpg) 50% 0 / cover' }), this.lamp,
        h('div', { style: 'position:absolute;left:0;top:880px;width:1920px;height:200px;background:url(/web/img/ledge.jpg) 50% 0 / 1920px 200px' }), h('div.fill', { style: 'background:radial-gradient(ellipse 80% 90% at 46% 42%,rgba(8,4,2,0) 56%,rgba(8,4,2,.6) 100%)' }), this.box, this.back$,
        h('div.shadow', { style: 'position:absolute;left:1030px;width:794px;top:90px;height:800px;display:flex;flex-direction:column;justify-content:center;align-items:flex-start' }, title, meta, this.row));
      title.style.cssText = type(L); fitTitle(title, this.c.t, 780, 170);
    }
    this.draw();
  }
  draw() { this.back$.classList.toggle('on', this.at < 0); this.row.replaceChildren(...buttons(this.options(), this.at)); }
  key(k) {
    const o = this.options(), col = theme === 'shelf', prev = col ? 'up' : 'left', next = col ? 'down' : 'right';
    if (this.at < 0) { if (k === 'ok') return goBack(); if (k === 'down' || k === 'right') this.at = 0; }
    else if (k === 'ok') return o[this.at].go();
    else if (k === prev) this.at = col ? this.at - 1 : Math.max(0, this.at - 1);
    else if (k === next) this.at = Math.min(o.length - 1, this.at + 1);
    else if (k === 'up') this.at = -1;
    this.draw();
  }
  refresh() { const c = lib.cards.get(this.c.id); if (c) { this.c = c; this.build(); } }
}

/* --- pantallas con una grilla: capítulos y búsqueda --- */
class Episodes {
  constructor(c) {
    this.c = c; this.el = h('div.screen'); this.focus = 'wall'; this.build();
    this.wall.g = Math.max(0, this.wall.cards.findIndex(e => e.id === c.item.id)); this.draw();
  }
  build() {
    const s = this.c.show, g = this.wall ? this.wall.g : 0;
    this.wall = new Wall({ top: 110, sections: s.seasons.map(n => ({ title: n ? 'Season ' + n : 'Specials', cards: s.episodes.filter(e => e.season === n).map(episodeCard) })), onopen: e => playItem(e.item) });
    this.wall.g = g; this.back$ = h('div.back', { onclick: () => goBack() }, '‹  Back');
    this.el.replaceChildren(this.wall.el, h('div', { style: 'position:absolute;left:0;top:0;width:1920px;height:108px;background:var(--bg)' }), this.back$, h('div.head', { style: 'position:absolute;left:260px;top:36px;font-size:38px;line-height:50px' }, this.c.t)); this.draw();
  }
  draw() { this.wall.draw(this.focus === 'wall' ? 'on' : 'at'); this.back$.classList.toggle('on', this.focus === 'back'); }
  key(k) {
    if (this.focus === 'back') { if (k === 'ok') return goBack(); if (k === 'down') this.focus = 'wall'; }
    else { const out = this.wall.key(k); if (k === 'ok') return; if (out === 'up') this.focus = 'back'; }
    this.draw();
  }
  refresh() { const c = lib.cards.get(this.c.id); if (c) { this.c = c; this.build(); } }
}

const KEYS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890'];
class Search {
  constructor() {
    this.q = ''; this.k = 0; this.focus = 'keys'; this.el = h('div.screen');
    this.wall = new Wall({ sections: [], cols: 3, x: 800, band: 110, top: 110, onopen: openCard });
    this.box = h('div.head', { style: 'position:absolute;left:96px;top:130px;width:600px;height:90px;line-height:90px;font-size:52px;white-space:nowrap;overflow:hidden;border-bottom:4px solid var(--ink)' });
    this.pad = h('div', { style: 'position:absolute;left:96px;top:250px;width:600px;display:flex;flex-wrap:wrap;gap:8px' }); this.none = h('div', { style: 'position:absolute;left:800px;top:230px;font-size:34px' }); this.back$ = h('div.back', { onclick: () => goBack() }, '‹  Back');
    this.el.append(this.wall.el, h('div', { style: 'position:absolute;left:0;top:0;width:1920px;height:108px;background:var(--bg)' }), this.back$, this.box, this.pad, this.none); this.find();
  }
  find() {
    const q = sortKey('x ' + this.q).slice(2).trim(), all = [...lib.movies, ...lib.shows], norm = c => c.t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const hits = q ? all.filter(c => norm(c).includes(q)).sort((a, b) => norm(a).indexOf(q) - norm(b).indexOf(q)) : [];
    this.wall.g = 0; this.wall.set([{ title: plural(hits.length, 'result', 'results'), cards: hits }], 110);
    this.none.textContent = q && !hits.length ? `Nothing called “${this.q}”` : q ? '' : 'Type a few letters of the title'; this.draw();
  }
  type(k) { if (k === 36) this.q += ' '; else if (k === 37) this.q = this.q.slice(0, -1); else if (k === 38) this.q = ''; else this.q += KEYS[k]; this.find(); }
  draw() {
    this.back$.classList.toggle('on', this.focus === 'back'); this.box.textContent = this.q || ' '; this.wall.draw(this.focus === 'wall' ? 'on' : '');
    this.pad.replaceChildren(...[...KEYS, 'Space', 'Delete', 'Clear'].map((t, k) => h('div.key' + (k > 35 ? '.wide' : '') + (this.focus === 'keys' && k === this.k ? '.on' : ''), { onclick: () => { this.k = k; this.type(k); } }, t)));
  }
  key(k) {
    if (this.focus === 'back') { if (k === 'ok') return goBack(); if (k === 'down') this.focus = 'keys'; }
    else if (this.focus === 'wall') { const out = this.wall.key(k); if (k === 'ok') return; if (out === 'left') this.focus = 'keys'; else if (out === 'up') this.focus = 'back'; }
    else {
      const n = this.k, low = n > 35;
      if (k === 'ok') return this.type(n);
      if (k === 'left') { if (low ? n > 36 : n % 6) this.k--; }
      else if (k === 'right') { if (low ? n < 38 : n % 6 < 5) this.k++; else if (this.wall.cards.length) this.focus = 'wall'; }
      else if (k === 'up') { if (low) this.k = 30 + (n - 36) * 2; else if (n > 5) this.k -= 6; else this.focus = 'back'; }
      else if (k === 'down' && !low) this.k = n > 29 ? 36 + (n % 6 >> 1) : n + 6;
    }
    this.draw();
  }
  char(c) { if (/^[\p{L}\p{N} ]$/u.test(c)) { this.q += c.toUpperCase(); this.find(); } }
}

/* --- elegir el tema, con tu propia biblioteca de muestra --- */
class Themes {
  constructor() { this.el = h('div.screen'); this.k = theme === 'full' ? 0 : 1; this.draw(); }
  shots() {
    const some = [...lib.keep, ...lib.movies, ...lib.shows].filter((c, k, a) => a.findIndex(x => x.id === c.id) === k);
    const full = h('div.shot', { style: 'display:flex;gap:3px' }, some.slice(0, 4).map((c, k) => h('div', { style: `position:relative;flex:${k ? 1 : 5} 1 0;overflow:hidden` }, pic(frame(c.item.id, 960)), !k && h('div.shadow', { style: "position:absolute;left:24px;bottom:30px;font:750 54px Archivo;font-stretch:125%;letter-spacing:-.03em;color:#F6F4EE" }, c.t))));
    const shelf = h('div.shot', { style: 'background:url(/web/img/wall.jpg) 0 0 / 100% 88%' }, h('div', { style: 'position:absolute;left:0;right:0;bottom:0;height:62px;background:url(/web/img/shelf.jpg) 0 0 / 100% 100%' }), h('div', { style: 'position:absolute;left:40px;bottom:-48px;transform-origin:0 100%;transform:scale(.72);display:flex;align-items:flex-end;gap:4px;padding-bottom:110px' }, some.slice(0, 13).map(spine)));
    return [full, shelf];
  }
  draw() {
    if (!this.pics) this.pics = this.shots();
    const T = [['Full frame', 'Your film fills the screen, paused where you left it.', 'full'], ['Shelf at night', 'Your library as a bookcase, lit by a lamp.', 'shelf']];
    this.back$ = h('div.back' + (this.k < 0 ? '.on' : ''), { onclick: () => goBack() }, '‹  Back');
    this.el.replaceChildren(this.back$, h('h1.head', { style: 'position:absolute;left:96px;top:120px;font-size:72px;line-height:1.1' }, 'Theme'), h('div', { style: 'position:absolute;left:96px;top:270px;display:flex;gap:48px' },
      T.map(([n, about, id], k) => h('div.theme' + (k === this.k ? '.on' : ''), { onclick: () => this.pick(id) }, this.pics[k], h('div', { style: 'display:flex;justify-content:space-between;align-items:baseline;margin:30px 0 8px' }, h('b', { style: 'font-size:44px' }, n), h('span', { style: 'font-weight:600;color:var(--accent)' }, id === theme ? 'In use' : '')), about))));
  }
  pick(id) { api('/api/theme', { theme: id }).catch(e => toast(e.message)); setTheme(id); }
  key(k) {
    if (this.k < 0) { if (k === 'ok') return goBack(); if (k === 'down') this.k = theme === 'full' ? 0 : 1; }
    else if (k === 'ok') return this.pick(['full', 'shelf'][this.k]); else if (k === 'left' || k === 'right') this.k = k === 'left' ? 0 : 1; else if (k === 'up') this.k = -1;
    this.draw();
  }
}

function setTheme(id) {
  theme = id; stage.className = id;
  home = id === 'shelf' ? new ShelfHome() : new FullHome(); home.look = id; nav.home(home);
}

/* Al volver de ver algo cambió el progreso: se vuelve a leer todo. */
async function refresh() {
  try { await loadLibrary(); } catch (e) { return; }
  // Cambiaron el tema desde el teléfono mientras había un video.
  if (home && home.look !== theme && !player) return setTheme(theme);
  nav.stack.forEach(v => { if (v === home) v.build(); else if (v.refresh) v.refresh(); });
}

/* --- teclas --- */
const KEYMAP = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', Enter: 'ok', Select: 'ok', ' ': 'playpause', MediaPlayPause: 'playpause', MediaPlay: 'play', MediaPause: 'pause', MediaRewind: 'rewind', MediaFastForward: 'forward', MediaTrackNext: 'next', MediaStop: 'back', Backspace: 'back', Escape: 'back', BrowserBack: 'back', GoBack: 'back', XF86Back: 'back' };
function goBack() {
  const v = nav.top;
  if (v && v.back && v.back()) return true;
  if (nav.stack.length > 1) { nav.pop(); return true; }
  return false;
}
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const v = nav.top; if (!v) return;
  if (v.char && e.key.length === 1) { v.char(e.key); return e.preventDefault(); }
  const k = v.char && e.key === 'Backspace' && v.q ? null : KEYMAP[e.key];
  if (k === null) { v.type(37); return e.preventDefault(); }
  if (!k) return;
  if (k === 'back') { if (goBack()) { e.preventDefault(); e.stopPropagation(); } return; }
  e.preventDefault(); v.key(k);
}, true);
// En algunos televisores Atrás no es una tecla sino "página anterior".
history.replaceState('ltc', ''); history.pushState('ltc-in', '');
addEventListener('popstate', () => { if (goBack()) history.pushState('ltc-in', ''); });
addEventListener('pagehide', () => post({ closed: true }));

/* --- el enlace con la computadora --- */
async function listen() {
  let seq = -1, down = 0;
  for (;;) {
    try {
      const d = await api(`/api/tv/events?page=${PAGE_ID}&since=${seq}`);
      if (d.replaced) { toast('LTC was opened again on another screen', 0); if (player) player.leave(); return; }
      if (down > 2) { toast(''); refresh(); } down = 0; seq = d.seq;
      for (const e of d.events) {
        if (e.cmd === 'load') { starting = ''; toast(''); if (player) player.load(e); else { while (nav.top !== home && nav.top.overlay) nav.pop(); player = new PlayerView(e); nav.push(player); } details(); }
        else if (e.cmd === 'theme') { if (e.name !== theme) { if (player) theme = stage.className = e.name; else setTheme(e.name); } }
        else if (player) player.obey(e);
      }
    } catch (e) {
      if (++down === 3) toast('The computer is not answering. Is LTC still running?', 0);
      await new Promise(r => setTimeout(r, 1500));
    }
  }
}
/* Qué video es el que arrancó: hace falta para las escenas y el audio. */
async function details() {
  const p = player, url = p.url;
  try { const s = await api('/api/status'); if (p.url === url && s.item) { p.item = s.item; const it = lib.items.get(s.item.id); p.title = !it ? s.title : it.kind === 'movie' ? it.title : `${it.show}, season ${it.season} episode ${it.episode}`; p.item = await api('/api/item/' + s.item.id); if (p.mode) p.paint(); } } catch (e) { /* sin escenas */ }
}
async function watch() {
  let shown = '';
  for (;;) {
    if (!player) try {
      const s = await api('/api/status'); if (home) home.status(s);
      if (s.library_error && s.library_error !== shown) { starting = ''; toast(s.library_error, 8000); } shown = s.library_error;
    } catch (e) { /* lo avisa listen() */ }
    await new Promise(r => setTimeout(r, 2500));
  }
}
(async () => {
  stage.className = theme;
  for (;;) { try { await loadLibrary(); break; } catch (e) { toast('Looking for the computer…', 0); await new Promise(r => setTimeout(r, 1500)); } }
  toast(''); await Promise.race([loadFonts(), new Promise(r => setTimeout(r, 1500))]);
  setTheme(theme); listen(); watch();
})();
