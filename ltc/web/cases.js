'use strict';
/* Cada película como objeto: el color, la letra y el formato de su caja. */
const FONTS = [
  { f: "'Sofia Sans Extra Condensed', 'Arial Narrow', sans-serif", w: 800, max: 46, ls: 0 },
  { f: "'DM Serif Display', Georgia, serif", w: 400, max: 38, ls: 0 },
  { f: "'Alfa Slab One', Rockwell, serif", w: 400, max: 30, ls: 0 },
  { f: "Michroma, 'Arial Black', sans-serif", w: 400, max: 26, ls: .04 },
  { f: "'Sofia Sans Extra Condensed', 'Arial Narrow', sans-serif", w: 700, max: 44, ls: .04 },
  { f: "Yesteryear, 'Brush Script MT', cursive", w: 400, max: 44, ls: 0 },
];
/* Los títulos se miden para que entren: las letras tienen que estar antes. */
const loadFonts = () => Promise.all(['750 40px Archivo', "600 40px 'Sofia Sans'", ...FONTS.map(f => `${f.w} 40px ${f.f}`)].map(f => document.fonts.load(f)));
const hash = t => { let n = 7; for (const c of t) n = (n * 31 + c.charCodeAt(0)) >>> 0; return n; };

function sizeFor(text, font, width, cap) {
  ruler.className = ''; ruler.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;left:0;top:0;font:${font.w} 100px ${font.f};letter-spacing:${font.ls}em`;
  ruler.textContent = text; measureIn.append(ruler);
  const px = Math.min(cap, Math.floor(width * 100 / Math.max(1, ruler.offsetWidth)));
  ruler.remove(); ruler.className = 'big'; ruler.style.cssText = 'position:absolute;visibility:hidden;font-size:100px;left:0;top:0';
  return px;
}

/* Cómo es cada caja. Sale del título, así que siempre es la misma. */
const looks = new Map();
function look(c) {
  if (looks.has(c.id)) return looks.get(c.id);
  const n = hash(c.t), show = c.kind === 'show';
  const fmt = show ? 'box' : c.year && c.year < 1950 ? 'reel' : c.year && c.year < 2003 ? 'vhs' : 'dvd';
  const font = FONTS[(n >>> 3) % FONTS.length];
  const w = show ? clamp(c.seasons * 46, 104, 420) : Math.round((50 + n % 17) * (fmt === 'dvd' ? 1 : 1.28));
  const L = { fmt, font, w, h: show ? 490 : 462 + n % 5 * 6, bg: '#2b2723', fg: '#F6EBDC', glow: null };
  L.fs = show ? sizeFor(c.t, font, w - 16, 36) : sizeFor(c.t, font, L.h * .68 - 40, font.max);
  // La tapa: el póster; si no hay, un cuadro del video.
  L.art = `/poster/${c.id}`;
  L.ready = new Promise(done => {
    const img = new Image();
    img.onload = () => { try { paint(img, L); } catch (e) { /* sin colores, queda el gris */ } done(); };
    img.onerror = () => { if (L.art.startsWith('/poster/')) img.src = L.art = frame(c.item.id, 480); else { L.art = ''; done(); } };
    L.load = () => { if (!img.src) img.src = L.art; };
  });
  looks.set(c.id, L);
  return L;
}

/* El color del lomo: el más vivo de los que más aparecen en la tapa. */
function paint(img, L) {
  const cv = document.createElement('canvas'); cv.width = 16; cv.height = 24;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, 16, 24);
  const d = g.getImageData(0, 0, 16, 24).data, bins = new Map();
  for (let k = 0; k < d.length; k += 4) {
    const [r, gr, b] = [d[k], d[k + 1], d[k + 2]], hi = Math.max(r, gr, b), sat = hi ? (hi - Math.min(r, gr, b)) / hi : 0;
    const key = (r >> 5) << 10 | (gr >> 5) << 5 | b >> 5, x = bins.get(key) || [0, 0, 0, 0, 0];
    x[0] += r; x[1] += gr; x[2] += b; x[3]++; x[4] += .25 + sat * (hi / 255) * 2.2; bins.set(key, x);
  }
  const best = [...bins.values()].sort((a, b) => b[4] - a[4])[0], c = best.slice(0, 3).map(v => v / best[3]);
  const lum = v => { const f = v.map(x => (x /= 255) <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; };
  const y = lum(c), mix = (a, b, t) => a.map((v, k) => Math.round(v + (b[k] - v) * t)), css = v => `rgb(${v.map(Math.round).join(',')})`;
  // Los tonos del medio no contrastan con nada: se aclaran o se oscurecen.
  const ground = y > .3 ? mix(c, [255, 255, 255], .08) : mix(c, [0, 0, 0], y > .16 ? .42 : .15);
  L.bg = css(ground); L.fg = css(lum(ground) > .22 ? mix(c, [0, 0, 0], .86) : mix(c, [255, 246, 228], .84));
  const small = document.createElement('canvas'); small.width = 16; small.height = 9;
  const sg = small.getContext('2d'); sg.drawImage(img, 0, 0, 16, 9);
  const px = sg.getImageData(0, 0, 16, 9);
  for (let k = 0; k < 144; k++) px.data[k * 4 + 3] = 255 * clamp(1.15 - Math.hypot((k % 16 - 7.5) / 7.5, ((k >> 4) - 4) / 4) * 1.15, 0, 1);
  sg.putImageData(px, 0, 0); L.glow = small.toDataURL();
  // El lomo muestra un pedacito: con el póster entero el tele se traba.
  const w = Math.round(L.w * 4 / 3), t = document.createElement('canvas'); t.width = w; t.height = Math.round(w * img.naturalHeight / img.naturalWidth);
  t.getContext('2d').drawImage(img, 0, 0, t.width, t.height); L.thumb = t.toDataURL('image/jpeg', .85);
}
const type = L => `font-family:${L.font.f};font-weight:${L.font.w};letter-spacing:${L.font.ls}em;`;

function spine(c) {
  const L = look(c), box = L.fmt === 'box';
  const art = h('img.art', { alt: '', style: box ? `height:${L.h - 74}px;object-position:50% 26%` : '' });
  const name = h('span', { class: box ? '' : 'name', style: type(L) + `font-size:${L.fs}px;` + (box ? 'position:absolute;left:0;right:0;top:0;height:74px;line-height:74px;text-align:center;white-space:nowrap' : '') }, c.t);
  const el = h('div.spine', { style: `width:${L.w}px;height:${L.h}px` }, art, name);
  if (box) {
    const n = Math.min(c.seasons, Math.floor(L.w / 30));
    for (let k = 0; k < n; k++) el.append(h('span', { style: `position:absolute;top:0;bottom:0;left:${L.w * k / n}px;width:${L.w / n}px;padding-top:446px;text-align:center;font-size:24px;line-height:1;font-weight:700;color:#fff;text-shadow:0 1px 4px #000;background:linear-gradient(90deg,rgba(0,0,0,.5) 0%,rgba(255,255,255,.26) 7%,rgba(255,255,255,.05) 20%,rgba(0,0,0,0) 62%,rgba(0,0,0,.5) 100%)` }, String(c.show.seasons[k])));
  } else el.append(h('span.round'));
  if (c.pct > 0) el.append(h('div.bar', { style: 'height:9px' }, h('i', { style: `width:${c.pct}%` })));
  const color = () => { el.style.background = L.bg; name.style.color = L.fg; if (box) name.style.background = L.bg; art.style.display = L.glow ? '' : 'none'; if (L.glow) art.src = L.thumb; };
  color(); L.ready.then(color); L.load();
  return el;
}

const HOLES = 'repeating-linear-gradient(180deg,#17110d 0 7px,#d9ccb2 7px 17px,#17110d 17px 24px)', STEEL = 'linear-gradient(90deg,#6d7276,#eef0f1 40%,#7b8185)';
function openCase(c) {
  const L = look(c), vhs = L.fmt === 'vhs', reel = L.fmt === 'reel', dvd = L.fmt === 'dvd', box = L.fmt === 'box';
  const cw = vhs ? 300 : 346, dp = vhs ? 92 : reel ? 84 : dvd ? 54 : 62, at = Math.round(dp * .58), G = `linear-gradient(${L.bg},${L.bg})`;
  const skin = vhs ? `${G} 9px 40px / calc(100% - 18px) calc(100% - 80px) no-repeat, repeating-linear-gradient(180deg,#3b342f 0 2px,#15110f 2px 7px)`
    : reel ? `${G} 25px 0 / calc(100% - 50px) 100% no-repeat, ${STEEL} 0 0 / 10px 100% no-repeat, ${STEEL} 100% 0 / 10px 100% no-repeat, ${HOLES} 13px 0 / 8px 100% no-repeat, ${HOLES} calc(100% - 13px) 0 / 8px 100% no-repeat, #17110d` : L.bg;
  return h('div.case', { style: `width:${at + Math.round(cw * .86) + (dvd ? 130 : vhs ? 172 : reel ? 176 : 24) + (box ? 56 : 42)}px` },
    h('span', { style: 'position:absolute;left:30px;right:30px;bottom:-8px;height:34px;background:radial-gradient(closest-side,rgba(0,0,0,.85),rgba(0,0,0,0))' }),
    dvd && h('div.peek', { style: 'bottom:84px' }, h('div.disc', {}, L.art && h('img', { src: L.art, alt: '', style: 'width:350px;height:350px;object-fit:cover;object-position:50% 24%' }), h('i'))),
    vhs && h('img.peek', { src: '/web/img/vhs.svg', alt: '', style: 'bottom:12px;width:270px;height:470px' }),
    reel && h('img.peek', { src: '/web/img/reel.svg', alt: '', style: 'bottom:14px;width:400px;height:400px' }),
    h('div.body', { style: `left:${at}px;width:${cw}px;background:${L.bg}` },
      L.art ? h('img.cover', { src: L.art, alt: '', style: `height:${vhs ? 446 : 512}px` }) : h('div', { style: `position:absolute;inset:${vhs ? 90 : 40}px 24px 24px;color:${L.fg};${type(L)}font-size:${sizeFor(c.t.split(' ').sort((a, b) => b.length - a.length)[0], L.font, cw - 60, 72)}px;line-height:1.05` }, c.t),
      vhs && h('div', { style: 'position:absolute;left:0;right:0;top:0;height:66px;background:#17130f;display:flex;align-items:center' }, h('div', { style: 'flex:1;height:24px;background:linear-gradient(180deg,#B8321F 0 33%,#E8772E 33% 66%,#F4B24C 66% 100%)' })),
      h('span.gloss'),
      h('div.side', { style: `width:${dp}px;transform:rotateY(-90deg) translateX(-${dp}px);background:linear-gradient(90deg,rgba(0,0,0,.45),rgba(0,0,0,.1)),${skin}` },
        h('span', { style: `left:${(dp - 52) / 2}px;top:${vhs ? 60 : 26}px;${type(L)}font-size:${box ? sizeFor(c.t, L.font, 420, 40) : L.fs}px;color:${L.fg}` }, c.t))));
}
const metaOf = c => c.meta || (c.kind === 'show' ? plural(c.seasons, 'season', 'seasons') + ', ' + plural(c.show.episodes.length, 'episode', 'episodes')
  : [c.year, started(c.item) && c.item.progress.duration ? left(c.item) : c.item.progress && c.item.progress.duration ? long(c.item.progress.duration) : ''].filter(Boolean).join(', '));

/* Cada estante lleva letras enteras mientras entren. */
function shelves(cards, max, whole) {
  const out = [], wd = l => l.reduce((a, c) => a + look(c).w + 4, 0), groups = [];
  cards.forEach(c => { const g = groups[groups.length - 1]; if (whole && g && g[0].L === c.L) g.push(c); else groups.push([c]); });
  let cur = [];
  const put = g => { if (cur.length && wd(cur) + wd(g) > max) { out.push(cur); cur = []; } cur = cur.concat(g); };
  groups.forEach(g => wd(g) > max ? g.forEach(c => put([c])) : put(g));
  if (cur.length) out.push(cur);
  return out;
}
