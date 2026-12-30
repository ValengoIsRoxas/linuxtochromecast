'use strict';
/* Lo que comparten el tele, la PC y el teléfono: datos y armado del DOM. */
/* h('div.clase', {style, on…}, hijos…) */
function h(tag, props, ...kids) {
  const [name, ...cls] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (cls.length) el.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'style') el.style.cssText = v;
    else if (k.startsWith('on')) el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...kids.flat(9).filter(x => x != null && x !== false));
  return el;
}
const svg = d => { const t = document.createElement('template'); t.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`; return t.content.firstChild; };
const PLAY = () => svg('<path d="M6 3.500v17L20.500 12z" fill="currentColor"/>');
const CHEV = () => svg('<path d="M15 4l-8 8 8 8" fill="none" stroke="currentColor" stroke-width="3"/>');

/* Una imagen que aparece cuando llegó, en vez de pintarse por partes. */
function pic(src, cls = 'cover', style) {
  const el = h('img', { alt: '', style, decoding: 'async' });
  el.className = cls + ' late';
  el.onload = () => el.classList.add('in');
  el.onerror = () => el.remove();
  el.src = src;
  return el;
}
const frame = (id, w, t) => `/frame/${id}?w=${w}` + (t == null ? '' : `&t=${Math.floor(t / 10) * 10}`);

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function time(s) {
  s = Math.max(0, Math.floor(s || 0));
  const hh = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, ss = String(s % 60).padStart(2, '0');
  return hh ? `${hh}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}
function long(s) {
  const m = Math.max(1, Math.round((s || 0) / 60));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h` + (m % 60 ? ` ${m % 60} min` : '');
}
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/* Dónde se mide el texto: tiene que tener puesta la clase del tema. */
let measureIn = document.body;
/* El título, lo más grande que entre en `width`, en una o dos líneas. */
const ruler = h('span.big', { style: 'position:absolute;visibility:hidden;font-size:100px;left:0;top:0' });
const fitted = new Map();
function fitTitle(el, text, width, cap) {
  const key = [text, Math.round(width), cap, measureIn.className, el.style.fontFamily].join('|'), known = fitted.get(key);
  if (known) { el.textContent = known[0]; el.style.fontSize = known[1]; return; }
  measureIn.append(ruler);
  ruler.style.fontFamily = el.style.fontFamily;
  const size = lines => {
    const widest = Math.max(...lines.map(l => { ruler.textContent = l; return ruler.offsetWidth; }));
    return Math.min(cap, Math.floor(width * 100 / Math.max(1, widest)));
  };
  const words = text.split(' ');
  let best = [text], two = null;
  for (let k = 1; k < words.length; k++) {
    const l = [words.slice(0, k).join(' '), words.slice(k).join(' ')];
    if (l[1].length < 3 && words.length === 2) continue;   // un número solo abajo queda huérfano
    if (!two || size(l) > size(two)) two = l;
  }
  if (two && size(two) > size(best) * 1.2) best = two;
  el.textContent = best.join('\n');
  el.style.fontSize = size(best) + 'px';
  fitted.set(key, [el.textContent, el.style.fontSize]);
  ruler.remove();
}

async function api(path, body) {
  const res = await fetch(path, body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `The computer answered ${res.status}`);
  return data;
}

/* --- subtítulos --- */
function parseVtt(text) {
  const at = s => s.trim().split(':').reduce((a, x) => a * 60 + parseFloat(x), 0), out = [];
  for (const block of text.replace(/\r/g, '').split(/\n\n+/)) {
    const lines = block.split('\n'), k = lines.findIndex(l => l.includes('-->'));
    if (k < 0) continue;
    const [a, b] = lines[k].split('-->'), t = h('div');
    t.innerHTML = lines.slice(k + 1).join('\n').replace(/<(?!\/?[ibu]>)[^>]*>/g, '');
    if (t.textContent.trim()) out.push({ a: at(a), b: at(b.trim().split(/\s+/)[0]), html: t.innerHTML, text: t.textContent.replace(/\s+/g, ' ') });
  }
  return out;
}

/* --- la biblioteca --- */
const lib = { root: '', movies: [], shows: [], keep: [], cards: new Map(), items: new Map() };
const ARTICLE = /^(the|an?|el|la|los|las|un|una|le|les|il|der|die|das)\s+/i;
const sortKey = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(ARTICLE, '').toLowerCase();
const letter = t => { const c = (sortKey(t)[0] || '#').toUpperCase(); return c >= 'A' && c <= 'Z' ? c : '#'; };
const started = it => it.progress && !it.progress.watched && it.progress.position >= 30;
const percent = it => started(it) && it.progress.duration ? clamp(it.progress.position / it.progress.duration * 100, 1, 100) : 0;
const left = it => long(it.progress.duration - it.progress.position) + ' left';

function movieCard(m) {
  return { id: m.id, kind: 'movie', t: m.title, L: letter(m.title), item: m, pct: percent(m), year: m.year,
    note: started(m) && m.progress.duration ? left(m) : m.year ? String(m.year) : '' };
}
function showCard(s) {
  // El capítulo que tocaría ver: el empezado, o el siguiente al último visto.
  const last = s.episodes.reduce((a, e) => e.progress && (!a || e.progress.updated > a.progress.updated) ? e : a, null);
  let next = s.episodes[0];
  if (last) next = last.progress.watched ? s.episodes[s.episodes.indexOf(last) + 1] || s.episodes[0] : last;
  return { id: s.id, kind: 'show', t: s.name, L: letter(s.name), show: s, item: next, pct: percent(next),
    note: plural(s.seasons.length, 'season', 'seasons'), seasons: s.seasons.length };
}
function episodeCard(e) {
  return { id: e.id, kind: 'episode', t: e.title || `Episode ${e.episode}`, item: e, pct: percent(e),
    note: e.code + (e.progress && e.progress.watched ? ', watched' : started(e) ? ', ' + left(e) : '') };
}
function keepCard(it) {
  const c = it.kind === 'movie' ? lib.cards.get(it.id) : lib.cards.get(it.show_id);
  return Object.assign({}, c, { key: it.id, item: it, pct: percent(it),
    meta: it.kind === 'movie' ? [it.year, it.progress && left(it)].filter(Boolean).join(', ')
      : `Season ${it.season}, episode ${it.episode}` + (it.title ? `. ${it.title}` : '') });
}
async function loadLibrary() {
  const d = await api('/api/library');
  lib.root = d.root;
  const by = (a, b) => sortKey(a.t) < sortKey(b.t) ? -1 : 1;
  lib.movies = d.movies.map(movieCard).sort(by);
  lib.shows = d.shows.map(showCard).sort(by);
  lib.cards = new Map([...lib.movies, ...lib.shows].map(c => [c.id, c]));
  lib.items = new Map([...d.movies, ...d.shows.flatMap(s => s.episodes)].map(i => [i.id, i]));
  lib.keep = d.continue.filter(i => lib.cards.has(i.kind === 'movie' ? i.id : i.show_id)).map(keepCard);
}
const action = it => (started(it) ? 'Resume at ' + time(it.progress.position)
  : it.kind === 'movie' ? 'Play' : `Play S${it.season} E${it.episode}`);

/* Las conversiones en curso, para el cartel de abajo. */
function converting(status) {
  const [id, c] = Object.entries(status && status.conversions || {}).find(([, x]) => !x.done) || [];
  const it = id && lib.items.get(id);
  if (!it || !c.duration) return null;
  return { t: it.kind === 'movie' ? it.title : `${it.show} S${it.season} E${it.episode}`, pct: clamp(c.end / c.duration * 100, 0, 100) };
}
