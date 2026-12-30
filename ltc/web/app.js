'use strict';
/* Direcciones, estado y lo que está siempre a la vista. */
let theme = document.body.className, status = null, offline = false, ended = '', dismissed = '', page = null, home = null, single = false;
const $ = s => document.querySelector(s), view = $('#view'), wide = () => innerWidth >= 860;
const go = path => { location.hash = '#' + path; };

/* Empezar un video. Con `wait`, si el tele no lo puede leer, primero se convierte entero:
   tarda más en arrancar, pero después se puede adelantar. `stay` se queda en la página. */
async function start(item, { stay, ...opts }) {
  try { onStatus(await api('/api/play', Object.assign({ id: item.id, wait: true }, opts))); if (!stay) go('/remote'); }
  catch (e) { if (!page || !page.play) alert(e.message); throw e; }
}

/* --- direcciones --- */
let homeScroll = 0;
function route() {
  const [, kind, id] = location.hash.replace(/^#/, '').split('/');
  if (page === home && home) homeScroll = scrollY; else if (page && page.closed) page.closed();
  if (single || kind === 'remote') page = new Remote(); else if (kind === 'item') page = new ItemPage(id); else if (kind === 'show') page = new ShowPage(id); else if (kind === 'search' && !wide()) page = new Find(); else page = home = home || new Home();
  view.replaceChildren(page.el); document.title = kind === 'item' || kind === 'show' ? ((page.c || {}).t || 'LTC') : 'LTC';
  // La biblioteca vuelve a donde estaba; lo demás empieza arriba.
  scrollTo(0, page === home ? homeScroll : 0); if (page.shown) page.shown(); if (page.fit) page.fit(); if (page.status) page.status(status); tabs(kind); now();
}
function tabs(kind) {
  const el = $('#tabs'); el.hidden = single; if (single) return;
  const T = [['/', theme === 'full' ? 'Films' : 'Shelf', theme === 'full' ? '<path d="M3 5h18v14H3zM3 15h18" fill="none" stroke="currentColor" stroke-width="2"/>' : '<path d="M4 4h4v16H4zM8 4h4v16H8zM13 5l4-1 4 15-4 1z" fill="none" stroke="currentColor" stroke-width="2"/>', !kind || kind === 'item' || kind === 'show'], ['/search', 'Search', '<path d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5" fill="none" stroke="currentColor" stroke-width="2"/>', kind === 'search'], ['/remote', 'Remote', '<path d="M7 2h10v20H7zM12 6v3M12 9v.1" fill="none" stroke="currentColor" stroke-width="2"/>', kind === 'remote']];
  el.replaceChildren(...T.map(([p, t, d, on]) => h('a', { href: '#' + p, 'aria-current': on ? 'page' : null }, svg(d), t)));
}

/* --- lo que se está reproduciendo, desde cualquier pantalla --- */
let nowKey = '';
function now() {
  const el = $('#now'), s = status, it = s && (s.loading || s.item || s.pending), oops = s && !it && (s.library_error || s.error_kind === 'playback' && s.error), on = !single && (it || oops) && !(page instanceof Remote); el.classList.toggle('bad', !!oops); el.hidden = !on; document.body.classList.toggle('playing', !!on); if (!on) { nowKey = ''; return; }
  if (oops) { if (nowKey !== oops) { nowKey = oops; el.replaceChildren(h('a.what', { href: '#/remote', style: 'padding-left:16px' }, h('b', {}, 'That video couldn’t be played'), h('span', {}, 'See what happened'))); } return; }
  const live = s.phase === 'playing', key = [it.id, live, s.playing, !!s.pending, theme].join();
  if (key !== nowKey) {
    nowKey = key; const skip = v => h('button.wideonly', { 'aria-label': (v < 0 ? 'Back ' : 'Forward ') + Math.abs(v) + ' seconds', onclick: () => send('skip', v) }, (v < 0 ? '−' : '+') + Math.abs(v));
    el.replaceChildren(...[h('a.shot', { href: '#/remote', tabindex: '-1', 'aria-hidden': 'true' }, pic(frame(it.id, 480))), h('a.what', { href: '#/remote' }, h('b', {}, titleOf(it)), h('span.num')), live && skip(-10), live && h('button.rnd', { 'aria-label': s.playing ? 'Pause' : 'Play', onclick: () => send('toggle') }, s.playing ? PAUSE() : PLAY()), live && skip(10), !live && s.pending && h('button.link', { onclick: () => api('/api/cancel', { id: it.id }).then(onStatus) }, 'Cancel'), h('div.bar', {}, h('i'))].filter(Boolean));
  }
  const c = s.pending && s.pending.conversion; el.querySelector('.what span').textContent = live ? `${time(s.position)} of ${time(s.duration)}` : s.loading ? 'Starting on ' + s.device : converted(c) || 'Converting'; el.querySelector('.bar i').style.width = (live && s.duration ? s.position / s.duration * 100 : c && c.duration ? c.end / c.duration * 100 : 0) + '%';
}

/* --- estado --- */
let lastItem = '', wasTheme = theme;
function onStatus(s) {
  if (!s || !s.device) return; offline = false; status = s;
  if (s.ended) ended = s.ended + (s.ended_ok ? ' ltc has closed, you can close this tab.' : ' ltc has closed. Run it again to cast again.');
  // Terminó, o cambió de video: hay progreso nuevo que mostrar.
  const it = s.library ? (s.item ? s.item.id : '') : ''; if (it !== lastItem) { const done = lastItem && !it && !s.loading; lastItem = it; if (s.library && lib.cards.size) reload(); if (done && page instanceof Remote && !s.library_error) go('/'); }
  document.querySelectorAll('[data-device]').forEach(e => { e.textContent = s.device; }); if (page && page.status) page.status(s); now();
}
async function poll() { try { onStatus(await api('/api/status')); } catch (e) { offline = true; if (page && page.error instanceof Function) page.error(); } }
async function reload(refresh) {
  try { if (refresh) await api('/api/library?refresh=1'); await loadLibrary(); } catch (e) { return; }
  if (home) { const s = page === home ? scrollY : 0; home.build(); home.fit(); home.status(status); if (page === home) scrollTo(0, s); }
}

/* --- ajustes --- */
function settings() {
  const s = status || {}, d = h('dialog', { 'aria-label': 'Settings' }), close = () => { d.close(); d.remove(); }, some = [...lib.keep, ...lib.movies, ...lib.shows], msg = h('div.err', { role: 'alert' });
  const act = (t, fn) => h('button.b', { onclick: async e => { const b = e.currentTarget; b.disabled = true; msg.textContent = ''; try { await fn(); close(); } catch (x) { msg.textContent = x.message; b.disabled = false; } } }, t);
  const choose = id => async () => { await api('/api/theme', { theme: id }).catch(() => {}); close(); setTheme(id); };
  d.onclick = e => { if (e.target === d) close(); }; d.oncancel = () => setTimeout(() => d.remove());
  d.append(h('h2.head', {}, s.device || 'TV'), h('div', {}, offline ? 'Can’t reach ltc' : s.connected === false ? 'Not connected' : s.tv ? 'Connected. The library is open on it.' : 'Connected'), h('div.col', {},
    s.tv === false && act('Open the library on the TV', () => api('/api/tv/open', {})), h('b', {}, 'Theme'),
    h('div.pickers', {}, h('button.f', { 'aria-pressed': String(theme === 'full'), onclick: choose('full') }, h('i', {}, some.slice(0, 4).map(c => h('u', {}, h('img', { src: frame(c.item.id, 480), alt: '' })))), 'Full frame'),
      h('button.s', { 'aria-pressed': String(theme === 'shelf'), onclick: choose('shelf') }, h('i', {}, some.slice(0, 9).map(c => { const L = look(c), u = h('u', { style: `flex:1;height:${L.h / 8}px;background:${L.bg}` }); L.load(); L.ready.then(() => { u.style.background = L.bg; }); return u; })), 'Shelf at night')),
    act('Refresh library', () => reload(true)), twice(h('button.b', {}, 'Quit ltc'), 'Sure? Tap again to quit', () => api('/api/quit', {}).finally(() => { ended = 'ltc has closed. You can close this tab.'; close(); view.replaceChildren(h('p.empty', {}, ended)); page = null; clearInterval(polling); $('#now').hidden = $('#tabs').hidden = true; })),
    msg, h('div.mute', { style: 'font-size:14px;overflow-wrap:anywhere' }, lib.root), h('button.link', { onclick: close }, 'Close')));
  document.body.append(d); d.showModal();
}
function setTheme(id) { theme = document.body.className = id; if (home) { if (home.gone) home.gone(); home = null; } if (page && page.closed) page.closed(); page = null; route(); }

/* --- teclado: los atajos del control en cualquier pantalla --- */
addEventListener('keydown', e => {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'range' || $('dialog')) return;
  if (e.key === '/' && !single) { const f = $('.field'); if (f) { e.preventDefault(); f.focus(); } return; }
  if (e.key === 'Escape' && !single && page !== home) return history.length > 1 ? history.back() : go('/');
  if (!status || !status.title || /^(BUTTON|A)$/.test(e.target.tagName) && (e.key === ' ' || e.key === 'Enter') || e.target.type === 'range' && e.key.startsWith('Arrow')) return;
  const r = page instanceof Remote, K = { ' ': ['toggle'], '[': ['nudge_delay', -.1], ']': ['nudge_delay', .1], m: ['mute', !status.muted], ArrowLeft: ['skip', -10], ArrowRight: ['skip', 10], ArrowDown: r && ['skip', -30], ArrowUp: r && ['skip', 30] }[e.key];
  if (K) { e.preventDefault(); send(...K); }
});
let was = wide(); addEventListener('resize', () => { if (wide() !== was) { was = wide(); setTheme(theme); } });
addEventListener('hashchange', route); document.addEventListener('visibilitychange', () => { if (!document.hidden) { poll(); if (!single) reload(); } });
for (const ev of ['dragover', 'drop']) addEventListener(ev, e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); });

let polling;
(async () => {
  await Promise.race([loadFonts(), new Promise(r => setTimeout(r, 2500))]);
  for (;;) { try { onStatus(await api('/api/status')); single = !status.library; document.body.classList.toggle('single', single); if (!single) await loadLibrary(); break; } catch (e) { view.replaceChildren(h('p.empty', {}, 'Looking for ltc…')); await new Promise(r => setTimeout(r, 1500)); } }
  lastItem = status.item ? status.item.id : ''; route(); polling = setInterval(poll, 1000);
})();
