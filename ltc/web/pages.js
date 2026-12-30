'use strict';
/* Las pantallas de la biblioteca, para el teléfono y la PC, en los dos temas. */
const GEAR = () => svg('<path d="M3 5h18v12H3zM8 21h8" fill="none" stroke="currentColor" stroke-width="2"/>');
const href = c => c.kind === 'show' ? '#/show/' + c.id : '#/item/' + c.id;
const cardOf = it => it && (it.kind === 'episode' ? lib.cards.get(it.show_id) : lib.cards.get(it.id));
const titleOf = it => !it ? '' : it.kind === 'episode' ? `${it.show}, S${it.season} E${it.episode}` : it.title;
function converted(c) {
  if (!c || c.done) return '';
  return c.queued ? 'Waiting to convert' : 'Converting, ' + (c.duration ? Math.floor(c.end / c.duration * 100) : 0) + '%' + (c.eta ? `, ${long(c.eta)} left` : '');
}
const fold = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function tile(c) {
  const im = pic(frame(c.item.id, 960)); im.loading = 'lazy';
  return h('a.tile', { href: href(c), 'data-l': c.L, 'data-id': c.item.id }, im, h('div.t', {}, h('b', {}, c.t), h('span', { 'data-note': c.note }, c.note)), c.pct > 0 && h('div.bar', {}, h('i', { style: `width:${c.pct}%` })));
}
/* Un lomo acostado, para el teléfono. */
function lying(c, act) {
  const L = look(c), n = hash(c.t), im = h('img', { alt: '' }), name = h('span', { style: type(L) + `font-size:${sizeFor(c.t, L.font, Math.min(innerWidth, 430) * .56, 25)}px` }, c.t);
  const el = h(act ? 'button.lying' : 'a.lying', { href: act ? null : href(c), onclick: act, 'data-l': c.L, style: `margin-left:${n % 14}px` }, im, name, c.pct > 0 && h('div.bar', {}, h('i', { style: `width:${c.pct}%` })));
  const color = () => { el.style.background = L.bg; name.style.color = L.fg; if (L.thumb) im.src = L.art; else im.remove(); };
  el.style.background = L.bg; L.ready.then(color); near(el, L.load);
  return el;
}
/* Lo que no se ve no se pide. */
const seen = new IntersectionObserver(l => l.forEach(e => { if (e.isIntersecting) { seen.unobserve(e.target); e.target.near(); } }), { rootMargin: '600px' });
const near = (el, fn) => { el.near = fn; seen.observe(el); };
function pressable(el, label, act) {
  el.tabIndex = 0; el.setAttribute('role', 'link'); el.setAttribute('aria-label', label); el.onclick = act;
  el.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); act(); } }; return el;
}
function letters(cards, extra) {
  const ls = [...new Set(cards.map(c => c.L))], jump = q => { const e = document.querySelector(q); if (e) e.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
  return h('div.letters', { role: 'group', 'aria-label': 'Jump to a letter' }, ls.map(l => h('button', { onclick: () => jump(`[data-l="${l}"]`) }, l)), extra && lib.shows.length > 0 && h('button.w', { onclick: () => jump('[data-shows]') }, 'Series'));
}
const resume = c => h('button.b.main', { onclick: () => start(c.item, {}) }, PLAY(), action(c.item));
const tvButton = () => h('button.b.tv', { onclick: settings }, GEAR(), h('span', { 'data-device': '' }, status ? status.device : 'TV'));
function topBar(q) {
  const field = h('input.field', { type: 'search', placeholder: 'Search', 'aria-label': 'Search', value: q || '', autocomplete: 'off' });
  field.oninput = () => page.search(field.value);
  const jump = t => e => { e.preventDefault(); field.value = ''; page.search(''); const el = document.querySelector(t); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  return h('div.top', {}, theme === 'full' && [h('a.s', { href: '#/', onclick: jump('[data-movies]') }, 'Movies'), h('a.s', { href: '#/', onclick: jump('[data-shows]') }, 'Series')], field, tvButton());
}
function results(q) {
  const f = fold(q.trim()); if (!f) return null;
  return [...lib.movies, ...lib.shows].filter(c => fold(c.t).includes(f) || c.show && c.show.episodes.some(e => fold(e.title || '').includes(f)));
}
const nothing = () => h('p.empty', {}, 'There are no videos in this folder yet. Add some and press Refresh library.', h('br'), h('button.link', { onclick: settings }, 'Open settings'));
const grid = l => theme === 'shelf' && !wide() ? h('div.pile', {}, l.map(c => lying(c))) : h('div.tiles', {}, l.map(tile));

class Home {
  constructor() { this.i = 0; this.tab = 'movies'; this.el = h('div.page.home'); this.build(); this.sized = () => { if (this.el.isConnected) { if (theme === 'shelf' && wide()) this.build(); else this.fit(); } }; addEventListener('resize', this.sized); }
  gone() { removeEventListener('resize', this.sized); }
  build() {
    this.keep = lib.keep.slice(0, 5); this.i = Math.min(this.i, Math.max(0, this.keep.length - 1)); this.body = h('div'); this.found = h('div.hide');
    this.el.replaceChildren(...[wide() ? topBar(this.q) : h('button.gear', { 'aria-label': 'TV, theme and settings', onclick: settings }, GEAR()), this.body, this.found].filter(Boolean));
    if (!lib.movies.length && !lib.shows.length) this.body.append(nothing());
    else if (theme === 'full') this.full(); else if (wide()) this.furniture(); else this.stack();
    if (this.q) this.search(this.q);
  }
  search(q) {
    this.q = q; const r = results(q); this.body.classList.toggle('hide', !!r); this.found.classList.toggle('hide', !r);
    if (r) this.found.replaceChildren(h('h2.hgroup.head', { style: theme === 'shelf' ? 'padding:90px 40px 14px 110px' : '' }, r.length ? plural(r.length, 'result', 'results') : 'Nothing matches that'), h('div', { style: theme === 'shelf' ? 'padding:0 40px 0 110px' : '' }, grid(r)));
  }
  /* --- Full frame --- */
  full() {
    this.panels = this.keep.map((c, k) => {
      const t = h('h1.big.shadow'), p = h('div.panel', {}, h('div.art', {}, pic(frame(c.item.id, wide() ? 1920 : 960, c.pct ? c.item.progress.position : null))), h('div.shade'),
        h('button.pick.head.shadow', { onclick: () => this.open(k), 'aria-label': 'Show ' + c.t }, h('b', {}, c.t)), h('div.opened', {}, h('a.t', { href: href(c) }, t), h('div.shadow', {}, c.meta), h('div.acts', {}, resume(c), wide() && h('a.b', { href: '#/item/' + c.item.id }, 'Subtitles and more'))), h('div.bar', {}, h('i', { style: `width:${c.pct}%` })));
      p.title$ = t; let hover; if (wide()) { p.onmouseenter = () => { hover = setTimeout(() => this.open(k), 160); }; p.onmouseleave = () => clearTimeout(hover); }
      return p;
    });
    if (this.keep.length) this.body.append(h('div.panels', {}, this.panels));
    if (wide()) {
      if (lib.movies.length) this.body.append(h('h2.hgroup.head', { 'data-movies': '', style: 'scroll-margin-top:60px' }, 'Movies'), h('div.alpha', {}, grid(lib.movies), lib.movies.length > 6 && letters(lib.movies))); if (lib.shows.length) this.body.append(h('h2.hgroup.head', { 'data-shows': '', style: 'scroll-margin-top:60px' }, 'Series'), grid(lib.shows));
    } else this.sections(l => grid(l));
    this.open(this.i); requestAnimationFrame(() => this.fit());
  }
  open(k) { this.i = k; this.panels.forEach((p, i) => p.classList.toggle('open', i === k)); }
  fit() {
    if (theme !== 'full' || !this.keep.length) return; const w = this.el.clientWidth, n = this.keep.length - 1, openw = wide() ? (w - 5 * n) * 5.2 / (5.2 + n) : w;
    this.el.style.setProperty('--tall', (wide() ? clamp(innerWidth * .41, 420, innerHeight * .74) : clamp(innerHeight * .4, 300, 420)) + 'px'); this.el.style.setProperty('--openw', openw + 'px');
    this.panels.forEach((p, k) => fitTitle(p.title$, this.keep[k].t, openw - (wide() ? 90 : 36), wide() ? 170 : 96));
  }
  sections(make) {
    const box = h('div'), bar = h('div.sect'), both = lib.movies.length && lib.shows.length; if (!lib[this.tab].length) this.tab = this.tab === 'movies' ? 'shows' : 'movies';
    const draw = () => { bar.replaceChildren(...[['movies', 'Movies'], ['shows', 'Series']].filter(([k]) => both || k === this.tab).map(([k, t]) => h('button' + (theme === 'shelf' ? '.chip' : ''), { 'aria-pressed': String(this.tab === k), onclick: () => { this.tab = k; draw(); } }, t))); box.replaceChildren(make(lib[this.tab])); };
    draw(); this.body.append(bar, box);
  }
  /* --- Shelf at night, teléfono: una pila --- */
  stack() {
    const top = h('div.wallbg'), draw = () => {
      const c = this.keep[this.i]; if (!c) return; const L = look(c); L.load();
      const box = h('div', { style: 'flex:none;min-width:175px' }), title = h('h1.shadow', { style: type(L) + `font-size:${sizeFor(c.t.split(' ').sort((a, b) => b.length - a.length)[0], L.font, innerWidth - 240, 38)}px` }, c.t); L.ready.then(() => box.replaceChildren(openCase(c)));
      top.replaceChildren(h('div.stackhead', {}, h('a', { href: '#/item/' + c.item.id, 'aria-label': 'Details of ' + c.t }, box), h('div.in', {}, title, h('div.shadow', {}, c.kind === 'show' ? `S${c.item.season} E${c.item.episode}` : started(c.item) ? left(c.item) : c.meta), h('button.b.main', { onclick: () => start(c.item, {}) }, PLAY(), started(c.item) ? 'Resume' : 'Play'))),
        h('div.pile', {}, this.keep.map((x, k) => k !== this.i && lying(x, () => { this.i = k; draw(); }))), h('div.plank'));
    };
    draw(); this.body.append(top); if (!this.keep.length) top.style.height = '70px';
    this.sections(l => h('div.library.wallbg', { style: 'background-size:cover' }, h('div.pile', {}, l.map(c => lying(c))), l.length > 8 && letters(l)));
  }
  /* --- Shelf at night, PC: el mueble --- */
  furniture() {
    const z = clamp(innerWidth / 1920, .6, 1), full = innerWidth / z, room = full - 136 - 96, unit = h('div.unit', { style: `zoom:${z}` }), rows = [];
    if (this.keep.length) rows.push({ kind: 'keep', name: 'Keep watching', cards: this.keep });
    const span = l => l[0].L === l[l.length - 1].L ? l[0].L : `${l[0].L} to ${l[l.length - 1].L}`, m = shelves(lib.movies, room - 380, true);
    m.forEach((l, k) => rows.push({ name: 'Movies, ' + span(l), cards: l, plant: k === m.length - 1 })); shelves(lib.shows, room - 20, false).forEach((l, k) => rows.push({ name: 'Series', cards: l, shows: !k, plant: !m.length && !k }));
    rows.forEach((row, k) => {
      const items = h('div.items'), el = h('div.shelfrow', { 'data-shows': row.shows ? '' : null, style: `z-index:${rows.length - k}` + (k ? '' : ';padding-top:0') }, h('div', { style: 'position:absolute;left:0;top:0;width:100%;height:584px;background:url(/web/img/wall.jpg) 0 0 / 100% 100%' }), h('div', { style: 'position:absolute;left:0;top:576px;width:100%;height:88px;background:url(/web/img/shelf.jpg) 0 0 / 100% 100%' }), items, h('div.plate', {}, row.name));
      near(el, () => { if (row.kind === 'keep') this.keepShelf(items); else { items.append(...row.cards.map(c => this.spine(c))); if (row.plant) items.append(h('div', { style: 'flex:1' }), h('img', { src: '/web/img/plant.svg', alt: '', style: 'flex:none;width:340px;height:480px;margin:0 60px -190px 0;filter:drop-shadow(14px 8px 12px rgba(0,0,0,.55))' })); } });
      // Las letras tienen que encontrar su estante aunque todavía esté vacío.
      if (row.kind !== 'keep' && !row.name.startsWith('Series')) new Set(row.cards.map(c => c.L)).forEach(l => el.append(h('i', { 'data-l': l, style: 'position:absolute;top:50%' })));
      unit.append(el);
    });
    this.body.append(h('div.furniture', {}, unit, letters(lib.movies, true)));
  }
  spine(c) { const e = pressable(spine(c), c.t, () => go(href(c).slice(1))); e.title = c.t; return e; }
  keepShelf(items) {
    const c = this.keep[this.i], L = look(c); L.load();
    items.replaceChildren(...this.keep.map((x, k) => {
      if (k !== this.i) return pressable(spine(x), 'Show ' + x.t, () => { this.i = k; this.keepShelf(items); });
      const slot = h('div', { style: 'display:flex;align-items:flex-end;min-height:514px' });
      L.ready.then(() => { const box = pressable(openCase(c), 'Details of ' + c.t, () => go('/item/' + c.item.id)); box.style.cursor = 'pointer'; slot.append(box, h('div.info.shadow', {}, h('h1', { style: type(L) + `font-size:${sizeFor(c.t.split(' ').length > 1 ? c.t.slice(0, Math.max(Math.ceil(c.t.length * .62), ...c.t.split(' ').map(w => w.length))) : c.t, L.font, 420, 104)}px` }, c.t), h('div', {}, c.meta), resume(c))); });
      return slot;
    }), h('div', { style: 'flex:1' }), this.clock = clock(), this.deck = h('div.deck.hide', { style: 'margin-left:30px' })); this.status(status);
  }
  status(s) {
    const c = s && converting(s); document.querySelectorAll('[data-note]').forEach(e => { const x = s && s.conversions && s.conversions[e.closest('[data-id]').dataset.id], t = x && !x.done ? converted(x).split(', ').slice(0, 2).join(', ') : e.dataset.note; if (e.textContent !== t) e.textContent = t; });
    if (this.deck) { this.deck.classList.toggle('hide', !c); this.clock.classList.toggle('hide', !!c); if (c) this.deck.replaceChildren(h('div', {}, h('span', { style: 'overflow:hidden;text-overflow:ellipsis' }, c.t), h('s', {}, Array.from({ length: 16 }, (_, k) => h('u', { class: k < c.pct / 6.25 ? 'lit' : '' }))), h('span', {}, `Converting, ${Math.floor(c.pct)}%`))); }
  }
}
function clock() {
  const d = new Date(), m = d.getMinutes(), hand = (len, w, deg) => h('div', { style: `position:absolute;left:50%;bottom:50%;width:${w}px;height:${len}px;margin-left:${-w / 2}px;border-radius:${w}px;background:#2A1A0C;transform-origin:50% 100%;transform:rotate(${deg}deg)` });
  return h('div', { 'aria-hidden': 'true', style: 'position:relative;flex:none;width:172px;height:172px;background:url(/web/img/clock.svg) 0 0 / 100% 100%;filter:drop-shadow(18px 10px 14px rgba(0,0,0,.6))' }, hand(36, 7, (d.getHours() % 12) * 30 + m / 2), hand(52, 5, m * 6), h('div', { style: 'position:absolute;left:50%;top:50%;width:13px;height:13px;margin:-6.5px;border-radius:50%;background:#8A3B16' }));
}

/* --- buscar, en el teléfono --- */
class Find {
  constructor() {
    this.out = h('div'); this.field = h('input.field', { type: 'search', placeholder: 'Title of a film, series or episode', 'aria-label': 'Search', autocomplete: 'off', value: Find.last });
    this.field.oninput = () => this.search(this.field.value); this.el = h('div.page', {}, h('div.find', {}, this.field), this.out); this.search(Find.last);
  }
  shown() { this.field.focus(); }
  search(q) { Find.last = q; const r = results(q); this.out.replaceChildren(!r ? '' : r.length ? grid(r) : h('p.empty', {}, 'Nothing matches that.')); }
}
Find.last = '';

/* --- fondo y título de una ficha, en cada tema --- */
function sheet(c, body, title, item) {
  const back = h('div.bar2', {}, h('a.backlink' + (theme === 'shelf' ? '.b' : ''), { href: item.kind === 'episode' && c.kind === 'show' && body.episode ? '#/show/' + c.id : '#/' }, CHEV(), wide() ? (body.episode ? 'Back to ' + c.t : theme === 'shelf' ? 'Back to the shelf' : 'Back to the library') : ''), wide() && tvButton()), h1 = h('h1.big');
  body.prepend(h1); back.firstChild.setAttribute('aria-label', 'Back');
  if (theme === 'full') {
    requestAnimationFrame(() => fitTitle(h1, title, Math.min(innerWidth, 1700) - (wide() ? 90 : 40), wide() ? Math.min(210, innerHeight * .21) : 92));
    return h('div.item', {}, h('div.bg', {}, pic(frame(item.id, wide() ? 1920 : 960))), back, body);
  }
  const L = look(c), holder = h('div.holder', { style: 'min-height:' + (wide() ? 600 : 385) + 'px;min-width:300px' }); L.load(); L.ready.then(() => holder.replaceChildren(openCase(c)));
  h1.style.cssText = type(L); requestAnimationFrame(() => { fitTitle(h1, title, body.clientWidth - (wide() ? 10 : 34), wide() ? 100 : 56); });
  return h('div.item', {}, h('div.bg.wallbg'), h('div.desk'), back, wide() ? h('div.two', {}, holder, body) : [holder, body]);
}

/* --- un video: película o capítulo --- */
const SUBS = '.srt,.ass,.ssa,.vtt,.sub,.smi,.ssf';
class ItemPage {
  constructor(id) {
    this.id = id; this.it = lib.items.get(id); this.c = cardOf(this.it); this.sub = null; this.audio = null; this.el = h('div.page');
    if (!this.it) { this.el.append(h('p.empty', {}, 'That video is not in the library any more. ', h('a', { href: '#/' }, 'Back'))); return; }
    this.info = h('div', { style: 'display:contents' }); this.body = h('div.body'); this.body.episode = this.it.kind === 'episode'; this.body.append(this.info);
    this.el.append(sheet(this.c, this.body, this.it.kind === 'episode' ? this.it.title || 'Episode ' + this.it.episode : this.it.title, this.it)); this.draw(); this.read();
    this.el.ondragover = e => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); this.el.classList.add('dragging'); } }; this.el.ondragleave = e => { if (!this.el.contains(e.relatedTarget)) this.el.classList.remove('dragging'); };
    this.el.ondrop = e => { e.preventDefault(); this.el.classList.remove('dragging'); this.add(e.dataTransfer.files); };
  }
  async read(file) {
    try { this.d = await api('/api/item/' + this.id); this.error = ''; if (file) { const t = this.d.subs.find(t => t.file === file); if (t) this.sub = t.id; } else if (this.sub == null) this.sub = this.d.default_sub == null ? 'off' : this.d.default_sub; } catch (e) { this.error = e.message; }
    this.draw();
  }
  /* 'none', 'needed' o 'running': si hay que convertirlo antes de verlo. */
  get conv() { const d = this.d; if (!d || d.mode !== 'transcode' || d.saved) return 'none'; const r = status && status.conversions && status.conversions[this.id]; if (r && r.saved) return 'none'; return r || status && status.pending && status.pending.id === this.id ? 'running' : 'needed'; }
  options(wait) { return Object.assign({ sub: this.sub == null ? 'auto' : this.sub, wait: !!wait }, this.audio == null ? {} : { audio: this.audio }); }
  play(startAt, wait) { this.busy = true; this.draw(); start(this.it, Object.assign(this.options(wait), { stay: wait && this.conv === 'needed' }, startAt == null ? {} : { start: startAt })).catch(e => { this.error = e.message; }).finally(() => { this.busy = false; this.draw(); }); }
  draw() {
    const { it, d } = this, conv = this.shownConv = this.conv, at = d ? d.resume : started(it) ? it.progress.position : 0, dev = status ? status.device : 'the TV', off = this.busy || status && status.phase === 'loading';
    const b = (t, cls, act) => { const x = h('button.b' + cls, { onclick: act }, cls === '.main' && PLAY(), t); x.disabled = !!off; return x; }, plays = [];
    if (conv === 'running') plays.push(this.note = h('div'), b('Play now, before it is ready', '', () => this.play(null, false)), h('button.link', { onclick: () => api('/api/cancel', { id: this.id }).then(onStatus) }, 'Cancel conversion'));
    else { plays.push(b(at ? 'Resume at ' + time(at) : 'Play on ' + dev, '.main', () => this.play(null, true))); if (at) plays.push(b('From the beginning', '', () => this.play(0, true))); if (conv === 'needed') plays.push(b('Play right now instead', '.lineb', () => this.play(null, false))); }
    const chips = (list, cur, set) => h('div.chips', {}, list.map(([t, v]) => h('button.chip', { 'aria-pressed': String(v === cur), onclick: () => { set(v); this.draw(); } }, t)));
    const file = h('input', { type: 'file', multiple: '', accept: SUBS, style: 'position:absolute;opacity:0;width:1px;height:1px' }); file.onchange = () => this.add(file.files);
    this.info.replaceChildren(...[
      it.kind === 'episode' && h('a.link.shadow', { href: '#/show/' + this.c.id, style: 'order:-1;font-weight:600' }, `${it.show}, season ${it.season}, episode ${it.episode}`),
      h('div.meta.shadow', {}, h('span', {}, [it.year, d && d.duration && long(d.duration), at && d && long(d.duration - at) + ' left', !at && it.progress && it.progress.watched && 'watched'].filter(Boolean).join(', ')), d && d.links && [h('a', { href: d.links.imdb, target: '_blank', rel: 'noopener' }, 'IMDb'), it.kind === 'movie' && d.links.letterboxd && h('a', { href: d.links.letterboxd, target: '_blank', rel: 'noopener' }, 'Letterboxd')]),
      this.meter = h('div.conv.hide', {}, h('i'), h('i.seen')), h('div.plays', {}, plays), conv === 'needed' && h('div.mute', {}, 'The TV can’t play this file as it is, so it gets converted first and starts by itself when it is ready. Playing right now works too, but skipping is slow until the conversion finishes.'), h('div.err', { role: 'alert' }, this.error || ''),
      d && h('div.group', {}, h('b', {}, 'Subtitles'), d.subs.length ? chips([...d.subs.map(s => [s.label, s.id]), ['Off', 'off']], this.sub, v => { this.sub = v; }) : h('span.mute', {}, 'None in this file.'), h('label.drop', {}, file, this.dropped || (wide() ? 'Drop a subtitle file, or click to choose' : 'Add a subtitle file')), h('button.link', { onclick: () => this.search() }, 'Find on OpenSubtitles')),
      d && this.os && this.found(), d && d.image_subs > 0 && h('div.mute', {}, plural(d.image_subs, 'image-based subtitle was', 'image-based subtitles were') + ' left out: those can only be burned in, from the terminal.'),
      d && d.audio.length > 1 && h('div.group', {}, h('b', {}, 'Audio'), chips(d.audio.map(a => [a.label, a.index]), this.audio == null ? (d.audio.find(a => a.default) || d.audio[0]).index : this.audio, v => { this.audio = v; })),
      d && h('div.mute', { style: 'font-size:14px;overflow-wrap:anywhere' }, d.file)].filter(Boolean)); this.status(status);
  }
  status(s) {
    if (!this.info) return; if (this.conv !== this.shownConv) { if (this.conv === 'none') return void this.read(); return this.draw(); }
    const r = s && s.conversions && s.conversions[this.id]; if (this.note && this.shownConv === 'running') this.note.textContent = (converted(r) || 'Converting') + '. It starts on the TV by itself when it is ready.';
    const p = this.it.progress, seen = p && p.watched ? 100 : percent(this.it), c = r && r.duration ? r.end / r.duration * 100 : 0; if (this.meter) { this.meter.classList.toggle('hide', !seen && !c); this.meter.children[0].style.width = c + '%'; this.meter.children[1].style.width = seen + '%'; }
  }
  async add(files) {
    let ok = '', bad = ''; if (!files.length) return; this.dropped = 'Adding…'; this.draw();
    for (const f of files) { if (!SUBS.split(',').some(x => f.name.toLowerCase().endsWith(x))) { bad = f.name + ' isn’t a subtitle file'; continue; } try { const r = await fetch(`/api/item/${this.id}/subtitle-file?name=${encodeURIComponent(f.name)}`, { method: 'POST', body: f }), d = await r.json(); if (!r.ok) throw new Error(d.error); ok = d.file; } catch (e) { bad = e.message; } }
    this.dropped = bad || 'Subtitle added'; await this.read(ok);
  }
  async search() {
    this.os = { note: 'Searching OpenSubtitles…' }; this.draw();
    if (!this.d.opensubtitles.search) this.os = { note: 'Searching OpenSubtitles needs a free API key. Run ltc setup, or add it to ~/.config/ltc/config.toml under [opensubtitles].' };
    else try { const r = await api(`/api/item/${this.id}/subtitles`); this.os = { list: r.results, can: r.can_download, note: !r.results.length ? 'Nothing found for this one.' : r.can_download ? '' : 'To download, add your opensubtitles.com username and password with ltc setup.' }; } catch (e) { this.os = { note: e.message }; } this.draw();
  }
  found() {
    const o = this.os; return h('div.os', {}, o.note && h('div', {}, o.note), (o.list || []).map(r => { const x = h('button', { onclick: () => this.download(r) }, h('i', {}, r.language), h('span', {}, h('b', {}, o.busy === r.file_id ? 'Downloading…' : r.release), h('small', {}, [r.downloaded && 'already downloaded', r.hash_match && 'matches this file', r.downloads && r.downloads.toLocaleString() + ' downloads', r.hearing_impaired && 'hearing impaired', r.machine && 'machine translated'].filter(Boolean).join(', ')))); x.disabled = !o.can || !!o.busy; return x; }));
  }
  async download(r) { this.os.busy = r.file_id; this.draw(); try { const d = await api(`/api/item/${this.id}/subtitles`, { file_id: r.file_id, language: r.language }); this.os = null; await this.read(d.file); } catch (e) { this.os.busy = 0; this.os.note = e.message; this.draw(); } }
}

/* --- una serie --- */
class ShowPage {
  constructor(id) {
    this.c = lib.cards.get(id); this.el = h('div.page'); if (!this.c) return void this.el.append(h('p.empty', {}, 'That series is not in the library any more. ', h('a', { href: '#/' }, 'Back')));
    const { c } = this, s = c.show; this.season = c.item.season; this.eps = h('div.eps'); this.pick = h('div.chips', { style: 'padding:0 0 4px' }); const body = h('div.body', {}, h('div.shadow', {}, metaOf(Object.assign({}, c, { meta: null })) + (s.unwatched && s.unwatched < s.episodes.length ? `, ${s.unwatched} to watch` : '')), h('div.plays', {}, resume(c), h('a.b', { href: '#/item/' + c.item.id }, 'Subtitles and more')), this.pick);
    this.el.append(sheet(c, body, c.t, c.item), this.eps); const item = this.el.querySelector('.item'); item.style.minHeight = wide() ? '78vh' : '0'; if (theme === 'full') item.querySelector('.bg').style.position = 'absolute'; this.draw();
  }
  draw() {
    const s = this.c.show; this.pick.replaceChildren(...(s.seasons.length > 1 ? s.seasons.map(n => h('button.chip', { 'aria-pressed': String(n === this.season), onclick: () => { this.season = n; this.draw(); } }, n ? 'Season ' + n : 'Specials')) : []));
    this.eps.replaceChildren(...s.episodes.filter(e => e.season === this.season).map(e => { const c = episodeCard(e), t = tile(c); t.querySelector('b').textContent = `${e.episode}. ${c.t}`; const n = t.querySelector('span'); n.dataset.note = n.textContent = e.progress && e.progress.watched ? 'watched' : started(e) ? left(e) : ''; return t; }));
  }
}
