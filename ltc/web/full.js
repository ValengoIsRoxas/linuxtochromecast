'use strict';
/* Full frame: lo que estás viendo ocupa la pantalla; la biblioteca, justo abajo. */
class FullHome {
  constructor() {
    this.el = h('div.screen');
    this.build();
  }
  build() {
    const old = this.zone;
    this.keep = lib.keep.slice(0, 5);
    this.i = clamp(this.i || 0, 0, Math.max(0, this.keep.length - 1));
    this.zone = old || (this.keep.length ? 'keep' : 'wall'); this.o = 0; this.n = 0;
    if (!this.keep.length && (this.zone === 'keep' || this.zone === 'opts')) this.zone = 'wall';
    const top = this.keep.length ? 910 : 110, g = this.wall ? this.wall.cards[this.wall.g] : null;
    this.wall = new Wall({ top, sections: [{ title: 'Movies', cards: lib.movies }, { title: 'Series', cards: lib.shows }], onopen: c => openCard(c) });
    if (g) this.wall.g = Math.max(0, this.wall.cards.findIndex(c => c.id === g.id));
    this.letters = [];
    lib.movies.forEach((c, k) => { if (!this.letters.some(l => l.t === c.L)) this.letters.push({ t: c.L, g: k }); });

    this.panels = this.keep.map((c, k) => h('div.panel', { onclick: () => { this.zone = 'keep'; if (this.i === k) playItem(c.item); this.i = k; this.draw(); } },
      h('div.art', {}, pic(frame(c.item.id, 1920, c.pct ? c.item.progress.position : null))), h('div.shade'), h('b.shadow', {}, c.t), h('div.bar', {}, h('i', { style: `width:${c.pct}%` }))));
    this.title = h('h1.big'); this.meta = h('div', { style: 'font-size:32px;font-weight:500;margin:22px 0 20px' }); this.row = h('div.row');
    this.shownKey = null;
    this.opened = h('div.opened.shadow', {}, this.title, this.meta, this.row);
    this.conv = h('div', { style: `position:absolute;right:78px;top:${top + 24}px;display:flex;align-items:center;gap:18px;font-size:26px` });
    if (this.keep.length) this.wall.el.prepend(h('div.panels', {}, this.panels), h('div', { style: 'position:absolute;left:0;top:0;width:1920px;height:190px;background:linear-gradient(to bottom,rgba(7,7,6,.78) 0%,rgba(7,7,6,.42) 50%,rgba(7,7,6,0) 100%)' }), this.opened);
    this.wall.el.append(this.conv);
    this.band = h('div', { style: 'position:absolute;left:0;top:0;width:1920px;height:108px;background:var(--bg)' });
    this.nav = h('div.nav.shadow'); this.rail = h('div.rail');
    this.el.replaceChildren(this.wall.el, this.band, this.nav, this.rail);
    if (!this.wall.cards.length) this.el.append(h('div', { style: 'position:absolute;left:132px;top:480px;font-size:40px' }, 'There are no videos in this folder yet.'));
    this.draw();
  }
  options() {
    const c = this.keep[this.i];
    return [{ t: action(c.item), play: true, go: () => playItem(c.item) },
      started(c.item) && { t: 'From the beginning', go: () => playItem(c.item, 0) },
      c.kind === 'show' && { t: 'Episodes', go: () => nav.push(new Episodes(c)) },
      { t: 'Subtitles and more', go: () => openCard(c) }].filter(Boolean);
  }
  go(n) {
    const dest = ['Keep watching', 'Movies', 'Series', 'Search', 'Theme'][n];
    if (dest === 'Search') return nav.push(new Search());
    if (dest === 'Theme') return nav.push(new Themes());
    if (dest === 'Keep watching') { this.zone = this.keep.length ? 'keep' : 'wall'; return this.draw(); }
    const first = this.wall.cards.findIndex(c => c.kind === (dest === 'Movies' ? 'movie' : 'show'));
    if (first >= 0) { this.zone = 'wall'; this.wall.g = first; }
    this.draw();
  }
  draw() {
    const deep = this.zone === 'wall' || this.zone === 'rail', c = this.keep[this.i];
    this.wall.draw(this.zone === 'wall' ? 'on' : this.zone === 'rail' ? 'at' : '');
    this.band.classList.toggle('hide', !deep);
    if (c) {
      // Los cerrados miden lo mismo; el abierto se lleva el resto.
      const n = this.keep.length, slice = (W - 6 * (n - 1)) * 232 / (1206 + 232 * (n - 1)), open = W - (n - 1) * (slice + 6);
      this.panels.forEach((p, k) => {
        const on = k === this.i, seen = on ? open : slice, [art, , name, bar] = p.children;
        p.classList.toggle('open', on); p.style.width = open + 6 + 'px';
        p.style.transform = `translateX(${k * (slice + 6) + (k > this.i ? open - slice : 0) - (k ? 6 : 0)}px)`;
        art.style.transform = `translateX(${(seen - open) / 2}px)`;
        name.style.width = slice - 30 + 'px'; bar.style.width = seen + (k ? 6 : 0) + 'px';
      });
      this.opened.style.left = this.i * (slice + 6) + 'px'; this.opened.style.width = open + 'px';
      if (this.shownKey !== c.key) { this.shownKey = c.key; fitTitle(this.title, c.t, open - 100, 230); this.meta.textContent = c.meta; }
      this.row.replaceChildren(...buttons(this.options(), this.zone === 'keep' ? 0 : this.zone === 'opts' ? this.o : -1));
    }
    const card = this.wall.cards[this.wall.g], active = deep && card ? (card.kind === 'movie' ? 1 : 2) : this.keep.length ? 0 : 1;
    this.nav.replaceChildren(...['Keep watching', 'Movies', 'Series', 'Search', 'Theme'].map((t, k) => h('span', { class: this.zone === 'nav' && k === this.n ? 'on' : k === active ? 'here' : '', onclick: () => this.go(k) }, t)));
    this.rail.classList.toggle('hide', !deep);
    const lh = Math.min(58, Math.floor(870 / Math.max(1, this.letters.length)));
    this.rail.replaceChildren(...this.letters.map((l, k) => h('div', { class: k === this.here() ? (this.zone === 'rail' ? 'on' : 'here') : '', style: `height:${lh}px;line-height:${lh}px;font-size:${lh < 40 ? 26 : 30}px`, onclick: () => { this.wall.g = l.g; this.zone = 'wall'; this.draw(); } }, l.t)));
  }
  here() { const c = this.wall.cards[this.wall.g]; return c && c.kind === 'movie' ? this.letters.findIndex(l => l.t === c.L) : -1; }
  status(s) {
    const c = converting(s);
    this.conv.replaceChildren(...(c ? [h('span', {}, `Converting ${c.t}, ${Math.floor(c.pct)}%`), h('div', { style: 'position:relative;width:140px;height:6px;background:rgba(246,244,238,.4)' }, h('div', { style: `width:${c.pct}%;height:6px;background:var(--ink)` }))] : []));
  }
  key(k) {
    const z = this.zone;
    if (z === 'nav') {
      if (k === 'left' || k === 'right') this.n = clamp(this.n + (k === 'left' ? -1 : 1), 0, 4);
      else if (k === 'down') this.zone = this.from || (this.keep.length ? 'keep' : 'wall');
      else if (k === 'ok') return this.go(this.n);
    } else if (z === 'keep') {
      if (k === 'left' || k === 'right') this.i = clamp(this.i + (k === 'left' ? -1 : 1), 0, this.keep.length - 1);
      else if (k === 'up') { this.zone = 'opts'; this.o = Math.min(1, this.options().length - 1); }
      else if (k === 'down') { if (this.wall.cards.length) this.zone = 'wall'; }
      else if (k === 'ok') return playItem(this.keep[this.i].item);
    } else if (z === 'opts') {
      const o = this.options();
      if (k === 'left' || k === 'right') this.o = clamp(this.o + (k === 'left' ? -1 : 1), 0, o.length - 1);
      else if (k === 'up') { this.zone = 'nav'; this.n = 0; this.from = 'keep'; }
      else if (k === 'down') this.zone = 'keep';
      else if (k === 'ok') return o[this.o].go();
    } else if (z === 'wall') {
      const out = this.wall.key(k);
      if (k === 'ok') return;
      if (out === 'up') { if (this.keep.length) this.zone = 'keep'; else { this.zone = 'nav'; this.n = 1; this.from = 'wall'; } }
      else if (out === 'left' && this.here() >= 0) this.zone = 'rail';
    } else if (z === 'rail') {
      const n = this.letters.length;
      if (k === 'up' || k === 'down') this.wall.g = this.letters[(this.here() + (k === 'up' ? -1 : 1) + n) % n].g;
      else if (k === 'right' || k === 'ok') this.zone = 'wall';
    }
    this.draw();
  }
  back() {
    const rest = this.keep.length ? 'keep' : 'wall';
    if (this.zone === rest) return false;
    this.zone = rest; if (rest === 'wall') this.wall.g = 0; this.draw(); return true;
  }
}
