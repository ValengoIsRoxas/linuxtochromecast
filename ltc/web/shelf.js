'use strict';
/* Shelf at night: la biblioteca como un mueble. La caja se abre al frenar sobre un lomo. */
const RH = 664, SHELF_W = 770, BOX_W = 990;
class ShelfHome {
  constructor() { this.el = h('div.screen'); this.r = 0; this.c = 0; this.zone = 'shelf'; this.build(); }
  build() {
    const was = this.rows && this.rows[this.r] && this.rows[this.r].cards[this.c];
    const span = l => l[0].L === l[l.length - 1].L ? l[0].L : `${l[0].L} to ${l[l.length - 1].L}`;
    this.rows = [];
    if (lib.keep.length) this.rows.push({ kind: 'keep', name: 'Keep watching', cards: lib.keep.slice(0, 5) });
    const m = shelves(lib.movies, SHELF_W, true), s = shelves(lib.shows, BOX_W, false);
    m.forEach((l, k) => this.rows.push({ kind: 'movie', name: 'Movies, ' + span(l), cards: l, plant: k === m.length - 1 }));
    s.forEach(l => this.rows.push({ kind: 'show', name: 'Series', cards: l, plant: !m.length }));
    this.stops = [];
    this.rows.forEach((row, r) => {
      if (row.kind === 'keep') this.stops.push({ t: '', r, c: 0 });
      else if (row.kind === 'movie') row.cards.forEach((c, i) => { if (!this.stops.some(x => x.t === c.L)) this.stops.push({ t: c.L, r, c: i }); });
      else if (!this.stops.some(x => x.t === 'Series')) this.stops.push({ t: 'Series', r, c: 0 });
    });
    if (was) this.rows.some((row, r) => { const c = row.cards.findIndex(x => (x.key || x.id) === (was.key || was.id)); if (c >= 0 && row.kind === this.kindWas) { this.r = r; this.c = c; return true; } });
    this.r = clamp(this.r, 0, Math.max(0, this.rows.length - 1)); this.c = clamp(this.c, 0, Math.max(0, (this.rows[this.r] || { cards: [0] }).cards.length - 1));
    this.live = new Map(); this.camera = h('div.camera'); this.rail = h('div.stops');
    this.top = h('div', { style: 'position:absolute;right:96px;top:54px;display:flex;gap:12px' });
    this.camera.append(h('div', { style: `position:absolute;left:0;top:${this.rows.length * RH}px;width:1920px;height:300px;background:url(/web/img/ledge.jpg) 50% 0 / 1920px 300px;filter:brightness(.5)` }));
    this.dim = h('div.fill');
    this.el.replaceChildren(this.camera, h('div.fill', { style: 'background:radial-gradient(ellipse 80% 90% at 50% 45%,rgba(8,4,2,0) 58%,rgba(8,4,2,.55) 100%)' }), this.dim, h('div.upright'), this.rail, this.top);
    if (!this.rows.length) this.el.append(h('div', { style: 'position:absolute;left:180px;top:480px;font-size:40px' }, 'There are no videos in this folder yet.'));
    this.opened = null; this.draw(); this.settle();
  }
  makeRow(r) {
    const row = this.rows[r], items = h('div.items');
    row.els = row.cards.map((c, i) => { const e = spine(c); e.onclick = () => { this.r = r; this.c = i; this.zone = 'shelf'; this.draw(); openCard(c); }; return e; });
    items.append(...row.els);
    if (row.kind === 'keep') {
      this.hands = h('div', { style: 'position:absolute;inset:0' }); this.deck = h('div.deck.hide');
      items.append(h('div', { style: 'flex:1' }), h('div', { style: 'display:flex;align-items:flex-end;gap:30px' },
        h('div', { style: 'position:relative;flex:none;width:172px;height:172px;background:url(/web/img/clock.svg) 0 0 / 100% 100%;filter:drop-shadow(18px 10px 14px rgba(0,0,0,.6))' }, this.hands), this.deck));
      this.tick(); if (this.last) this.status(this.last);
    } else if (row.plant) items.append(h('div', { style: 'flex:1' }), h('img', { src: '/web/img/plant.svg', alt: '', style: 'flex:none;width:340px;height:480px;margin:0 60px -190px 0;filter:drop-shadow(14px 8px 12px rgba(0,0,0,.55))' }));
    row.glow = h('img.glow.hide', { alt: '', style: 'top:-60px;width:1100px;height:700px' });
    return h('div.shelfrow', { style: `top:${r * RH}px;z-index:${this.rows.length - r}` },
      h('div', { style: 'position:absolute;left:0;top:0;width:1920px;height:584px;background:url(/web/img/wall.jpg) 0 0 / 100% 100%' }),
      h('div', { style: 'position:absolute;left:0;top:576px;width:1920px;height:88px;background:url(/web/img/shelf.jpg) 0 0 / 100% 100%' }),
      h('div', { style: 'position:absolute;inset:0 0 88px;overflow:hidden' }, row.glow), items, h('div.plate', {}, row.name));
  }
  tick() {
    if (!this.hands) return;
    const d = new Date(), m = d.getMinutes(), hand = (len, w, deg) => h('div', { style: `position:absolute;left:50%;bottom:50%;width:${w}px;height:${len}px;margin-left:${-w / 2}px;border-radius:${w}px;background:#2A1A0C;transform-origin:50% 100%;transform:rotate(${deg}deg)` });
    this.hands.replaceChildren(hand(36, 7, (d.getHours() % 12) * 30 + m / 2), hand(52, 5, m * 6), h('div', { style: 'position:absolute;left:50%;top:50%;width:13px;height:13px;margin:-6.5px;border-radius:50%;background:#8A3B16' }));
  }
  status(s) {
    this.last = s; this.tick();
    if (!this.deck) return;
    const c = converting(s); this.deck.classList.toggle('hide', !c);
    if (c) this.deck.replaceChildren(h('div', {}, h('span', { style: 'overflow:hidden;text-overflow:ellipsis' }, c.t), h('s', {}, Array.from({ length: 16 }, (_, k) => h('u', { class: k < c.pct / 6.25 ? 'lit' : '' }))), h('span', {}, `Converting, ${Math.floor(c.pct)}%`)));
  }
  current() { const row = this.rows[this.r]; return row && row.cards[this.c]; }
  close() { if (!this.opened) return; const { r, c, el, info } = this.opened, row = this.rows[r]; info.remove(); el.replaceWith(row.els[c]); row.glow.classList.add('hide'); this.opened = null; }
  settle() { clearTimeout(this.timer); this.timer = setTimeout(() => { if (this.zone === 'shelf') this.open(); this.ahead(); }, 260); }
  /* Con la pantalla quieta se van armando los próximos estantes, de a uno. */
  ahead() {
    const k = [1, 2, 3, 4, 5, -1, -2].map(d => this.r + d).find(k => k >= 0 && k < this.rows.length && !this.live.has(k));
    if (k == null) return;
    this.timer = setTimeout(() => { const e = this.makeRow(k); this.live.set(k, e); this.camera.append(e); this.ahead(); }, 200);
  }
  closed() { clearTimeout(this.timer); }
  async open() {
    const c = this.current(), r = this.r, i = this.c, row = this.rows[r];
    if (!c || this.opened) return;
    await look(c).ready;
    if (this.opened || this.zone !== 'shelf' || this.r !== r || this.c !== i || !this.live.has(r)) return;
    const L = look(c), el = openCase(c), wide = row.kind === 'movie' ? 386 : 440;
    const title = h('h1.shadow', { style: type(L) + 'font-size:' + sizeFor(c.t.split(' ').length > 1 ? c.t.slice(0, Math.max(Math.ceil(c.t.length * .62), Math.max(...c.t.split(' ').map(x => x.length)))) : c.t, L.font, wide - 10, 112) + 'px' }, c.t);
    const info = h('div.info.shadow', { style: `width:${wide}px` }, title, h('div', { style: 'font-size:32px;font-weight:500' }, metaOf(c)),
      h('div', { style: 'display:flex' }, h('div.btn.on', { style: 'height:78px;line-height:78px;font-size:32px' }, row.kind === 'keep' && PLAY(), row.kind === 'keep' ? action(c.item) : 'Open')));
    row.els[i].replaceWith(el); el.after(info); el.onclick = info.onclick = () => this.key('ok');
    if (L.glow) { row.glow.src = L.glow; row.glow.classList.remove('hide'); row.glow.style.left = el.offsetLeft - 160 + 'px'; }
    this.opened = { r, c: i, el, info };
  }
  draw() {
    const { r, rows } = this, N = rows.length; this.close(); this.kindWas = rows[r] && rows[r].kind;
    const y = r ? Math.min(r * RH - 96, N * RH - 1020) : 0;
    this.camera.style.transform = `translateY(${-y}px)`;
    this.live.forEach((e, k) => { if (Math.abs(k - r) > 5) { e.remove(); this.live.delete(k); if (rows[k].kind === 'keep') this.hands = this.deck = null; } });
    for (let k = Math.max(0, r - 1); k <= Math.min(N - 1, r + 2); k++) if (!this.live.has(k)) { const e = this.makeRow(k); this.live.set(k, e); this.camera.append(e); }
    this.live.forEach((_, k) => rows[k].els.forEach((e, i) => e.classList.toggle('on', k === r && i === this.c)));
    this.dim.style.background = r === N - 1 && N > 1 ? 'linear-gradient(to bottom,rgba(8,4,2,.6) 0%,rgba(8,4,2,0) 40%)' : 'linear-gradient(to top,rgba(8,4,2,.55) 0%,rgba(8,4,2,.2) 24%,rgba(8,4,2,0) 38%)';
    const lh = Math.min(62, Math.floor(950 / Math.max(1, this.stops.length))), here = this.here();
    this.rail.replaceChildren(...this.stops.map((s, k) => h('span', { class: k === here ? (this.zone === 'rail' ? 'on' : 'here') : '', style: `height:${lh}px;line-height:${lh}px;font-size:${s.t.length > 1 ? 24 : Math.min(32, lh - 6)}px`, onclick: () => { this.r = s.r; this.c = s.c; this.zone = 'shelf'; this.draw(); this.settle(); } }, s.t || h('span', { style: 'display:inline-block;width:24px;margin:0;vertical-align:-3px' }, PLAY()))));
    this.top.replaceChildren(...buttons([{ t: 'Search', go: () => nav.push(new Search()) }, { t: 'Theme', go: () => nav.push(new Themes()) }], this.zone === 'top' ? this.n : -1));
    this.top.classList.toggle('hide', r > 0);
  }
  here() {
    const c = this.current(), row = this.rows[this.r]; if (!row) return -1;
    return this.stops.findIndex(s => row.kind === 'keep' ? s.t === '' : row.kind === 'show' ? s.t === 'Series' : s.t === c.L);
  }
  key(k) {
    const row = this.rows[this.r];
    if (this.zone === 'top') {
      if (k === 'left' && !this.n) this.zone = 'shelf'; else if (k === 'left' || k === 'right') this.n = clamp(this.n + (k === 'left' ? -1 : 1), 0, 1);
      else if (k === 'down') this.zone = 'shelf'; else if (k === 'ok') return nav.push(this.n ? new Themes() : new Search());
    } else if (!row) { if (k === 'up') { this.zone = 'top'; this.n = 0; } }
    else if (this.zone === 'rail') {
      const n = this.stops.length;
      if (k === 'up' || k === 'down') { const s = this.stops[(this.here() + (k === 'up' ? -1 : 1) + n) % n]; this.r = s.r; this.c = s.c; }
      else if (k === 'right' || k === 'ok') this.zone = 'shelf';
    } else if (k === 'ok') { const c = this.current(); return row.kind === 'keep' ? playItem(c.item) : openCard(c); }
    else if (k === 'left') { if (this.c) this.c--; else this.zone = 'rail'; }
    else if (k === 'right') { if (this.c === row.cards.length - 1) return; this.c++; }
    else if (k === 'up') { if (this.r) { this.r--; this.c = Math.min(this.c, this.rows[this.r].cards.length - 1); } else { this.zone = 'top'; this.n = 0; } }
    else if (k === 'down') { if (this.r === this.rows.length - 1) return; this.r++; this.c = Math.min(this.c, this.rows[this.r].cards.length - 1); }
    this.draw(); this.settle();
  }
  back() { if (!this.r && !this.c && this.zone === 'shelf') return false; this.r = this.c = 0; this.zone = 'shelf'; this.draw(); this.settle(); return true; }
}
