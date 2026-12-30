'use strict';
/* La pantalla del tele: escala, pilas de pantallas, botones y grillas. */
const W = 1920, H = 1080;
const stage = document.getElementById('stage');
const PAGE_ID = Math.random().toString(36).slice(2);

function fitStage() {
  // El tele informa 1280x720 con pixeles dobles: con `zoom` el texto se dibuja
  // a la resolución real, cosa que un transform no garantiza.
  stage.style.zoom = Math.min(innerWidth / W, innerHeight / H);
}
addEventListener('resize', fitStage);
fitStage();
measureIn = stage;

/* --- piezas comunes --- */
function buttons(list, at, cls = 'btn') {
  return list.map((o, k) => h('div.' + cls + (k === at ? '.on' : ''), { onclick: o.go }, o.play && PLAY(), o.t));
}

let toastTimer;
function toast(text, ms = 4500) {
  document.querySelectorAll('.toast').forEach(e => e.remove());
  clearTimeout(toastTimer);
  if (!text) return;
  stage.append(h('div.toast', { role: 'status' }, text));
  if (ms) toastTimer = setTimeout(() => toast(''), ms);
}

/* Una lista al costado: subtítulos, audio. */
function menu(title, options, current, pick) {
  let at = Math.max(0, options.findIndex(o => o.value === current));
  const list = h('div'), el = h('div.menu', { style: 'z-index:20' }, h('h2.head', { style: 'font-size:52px' }, title), h('div.list', {}, list));
  const draw = () => {
    list.replaceChildren(...options.map((o, k) => h('div.opt' + (k === at ? '.on' : ''), { onclick: () => choose(k) }, h('span', { style: 'overflow:hidden;text-overflow:ellipsis' }, o.t), o.value === current && h('span', {}, '✓'))));
    list.style.transform = `translateY(${-Math.max(0, (at - 8) * 76)}px)`;
  };
  const choose = k => { nav.pop(); pick(options[k].value); };
  draw();
  return { el, overlay: true, key(k) {
    if (k === 'up' || k === 'down') { at = clamp(at + (k === 'up' ? -1 : 1), 0, options.length - 1); draw(); }
    else if (k === 'ok') choose(at);
    else if (k === 'left') nav.pop();
  } };
}

/* --- pantallas apiladas: Atrás siempre saca la de arriba --- */
const nav = {
  stack: [],
  get top() { return this.stack[this.stack.length - 1]; },
  push(view) { this.stack.push(view); stage.append(view.el); if (view.shown) view.shown(); },
  pop() {
    if (this.stack.length < 2) return false;
    const gone = this.stack.pop();
    gone.el.remove();
    if (gone.closed) gone.closed();
    if (this.top.shown) this.top.shown();
    return true;
  },
  home(view) { this.stack.forEach(v => { v.el.remove(); if (v.closed) v.closed(); }); this.stack = []; this.push(view); },
};

/* --- una grilla de cuadros: biblioteca, capítulos, resultados --- */
const TW = 337, TH = 190, GAP = 6;
class Wall {
  /* sections: [{title, cards}]. Sólo existen en el DOM las filas cercanas. */
  constructor({ sections, top = 0, cols = 5, x = 132, band = 110, onopen, onfocus }) {
    Object.assign(this, { cols, x, band, onopen, onfocus, g: 0, live: new Map() });
    this.el = h('div.camera', { style: 'height:0' });
    this.set(sections, top);
  }
  set(sections, top) {
    this.rows = []; this.cards = []; this.heads = []; this.live.forEach(e => e.forEach(x => x.remove())); this.live.clear();
    this.el.querySelectorAll('h2').forEach(e => e.remove());
    let y = top;
    for (const s of sections) {
      if (!s.cards.length) continue;
      const head = { t: s.title, y, first: this.cards.length };
      this.heads.push(head);
      this.el.append(h('h2.head', { style: `position:absolute;left:${this.x}px;top:${y}px;font-size:46px;line-height:80px;white-space:nowrap` }, s.title));
      y += 80;
      for (let k = 0; k < s.cards.length; k += this.cols) {
        const row = s.cards.slice(k, k + this.cols).map((c, i) => { this.cards.push(c); return this.cards.length - 1; });
        this.rows.push({ y, row, sec: s }); y += TH + GAP;
      }
    }
    this.bottom = y; this.g = clamp(this.g, 0, Math.max(0, this.cards.length - 1));
  }
  place() { const r = this.rows.findIndex(x => x.row.includes(this.g)); return [r, r < 0 ? 0 : this.rows[r].row.indexOf(this.g)]; }
  /* `mode`: 'on' con foco, 'at' marcado pero el foco está en las letras, '' afuera. */
  draw(mode, home = 0) {
    const [r, c] = this.place();
    let off = home;
    if (mode && r >= 0) {
      const sec = this.heads.filter(x => x.y <= this.rows[r].y).pop();
      off = clamp(this.rows[r].y - 80 - this.band - (this.rows[r].y - 80 > sec.y ? TH / 2 : 0), Math.max(0, this.rows[0].y - 80 - this.band), Math.max(0, this.rows[0].y - 80 - this.band, this.bottom - H + 24));
    }
    this.el.style.transform = `translateY(${-off}px)`;
    const seen = new Set();
    this.rows.forEach((row, k) => { if (row.y > off - TH * 2 && row.y < off + H + TH) seen.add(k); });
    this.live.forEach((els, k) => { if (!seen.has(k)) { els.forEach(e => e.remove()); this.live.delete(k); } });
    seen.forEach(k => { if (!this.live.has(k)) { const els = this.rows[k].row.map((g, i) => this.tile(g, i, this.rows[k].y)); this.live.set(k, els); this.el.append(...els); } });
    this.live.forEach((els, k) => els.forEach((e, i) => {
      const hit = k === r && i === c;
      e.classList.toggle('on', hit && mode === 'on'); e.classList.toggle('at', hit && mode === 'at');
    }));
    if (mode && this.onfocus) this.onfocus(this.cards[this.g]);
    return off;
  }
  tile(g, i, y) {
    const c = this.cards[g];
    return h('div.tile', { style: `left:${this.x + i * (TW + GAP)}px;top:${y}px;transform-origin:${i * 100 / Math.max(1, this.cols - 1)}% 50%`, onclick: () => { this.g = g; this.onopen(c); } },
      pic(frame(c.item.id, 960)), h('div.t', {}, h('b', {}, c.t), h('span', {}, c.note)), c.pct > 0 && h('div.bar', {}, h('i', { style: `width:${c.pct}%` })));
  }
  /* Devuelve 'up', 'left' o 'right' cuando se sale por ese borde. */
  key(k) {
    const [r, c] = this.place(), row = this.rows[r];
    if (!row) return k;
    if (k === 'left') { if (!c) return 'left'; this.g--; }
    else if (k === 'right') { if (c === row.row.length - 1) return 'right'; this.g++; }
    else if (k === 'up' || k === 'down') {
      const to = this.rows[r + (k === 'up' ? -1 : 1)];
      if (!to) return k === 'up' ? 'up' : '';
      this.g = to.row[Math.min(c, to.row.length - 1)];
    } else if (k === 'ok') { this.onopen(this.cards[this.g]); }
    return '';
  }
}
