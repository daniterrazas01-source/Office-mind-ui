// Medidores del tablero y carriles de gráfica.
import { h, num, convertir } from './base.js';
import { senal, vivo } from './sesion.js';

const ROJA = { rpm: [6200, 8000], refrigerante: [106, 140], aceite: [130, 160], volt_ecu: [15.2, 16], volt_ad: [15.2, 16] };
const redondo = (x) => { const p = 10 ** Math.floor(Math.log10(x)); return [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= x); };
const INI = -120, FIN = 120;
const punto = (g, r) => { const a = ((g - 90) * Math.PI) / 180; return [100 + r * Math.cos(a), 98 + r * Math.sin(a)]; };
const arco = (a, b, r) => { const [x, y] = punto(a, r), [x2, y2] = punto(b, r); return `M${x.toFixed(1)} ${y.toFixed(1)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`; };

/** Crea un medidor. tipo: aguja | numero | barra | linea. Devuelve { el, pinta(valores) } */
export function medidor(id, tipo = 'aguja') {
  const s = senal(id);
  if (!s) return { el: h('div.medidor.vacio', h('p', 'Este carro no da este dato')), pinta() {} };
  const [min, u] = convertir(s.min, s.unidad), [max] = convertir(s.max, s.unidad);
  const a = (v) => convertir(v, s.unidad)[0];
  const val = h('span.val', '—');
  const pie = h('span.nom', s.nombre);
  if (tipo === 'numero') {
    const el = h('div.medidor.numero', pie, h('div.lectura', val, h('span.un', u)));
    return { el, pinta: (v) => { val.textContent = v[id] == null ? '—' : num(a(v[id]), s.dec); } };
  }
  if (tipo === 'barra') {
    const b = h('i');
    const el = h('div.medidor.barra', pie, h('div.lectura', val, h('span.un', u)), h('div.pista', b), h('div.ext', h('span', num(min)), h('span', num(max))));
    return { el, pinta: (v) => { const x = v[id]; val.textContent = x == null ? '—' : num(a(x), s.dec); b.style.transform = `scaleX(${x == null ? 0 : Math.max(0, Math.min(1, (a(x) - min) / (max - min)))})`; } };
  }
  if (tipo === 'linea') {
    const c = new Carril(id, { alto: 84, compacto: true });
    const el = h('div.medidor.linea', pie, h('div.lectura', val, h('span.un', u)), c.el);
    return { el, pinta: (v) => { val.textContent = v[id] == null ? '—' : num(a(v[id]), s.dec); c.pinta(vivo.historia.get(id) || []); } };
  }
  // Aguja
  const mil = id === 'rpm' && u === 'rpm' ? 1000 : 1;
  const paso = redondo((max - min) / 8), tope = Math.ceil(max / paso) * paso, base = Math.floor(min / paso) * paso;
  const g = (v) => INI + ((v - base) / (tope - base)) * (FIN - INI);
  const marcas = [];
  for (let v = base, i = 0; v <= tope + 1e-6; v += paso / 2, i++) {
    const [x1, y1] = punto(g(v), 88), [x2, y2] = punto(g(v), i % 2 ? 81 : 75);
    marcas.push(h('line', { x1, y1, x2, y2, class: i % 2 ? 'tic' : 'tic mayor' }));
    if (i % 2 === 0) { const [x, y] = punto(g(v), 62); marcas.push(h('text', { x, y: y + 4.5, class: 'esc' }, String(+(v / mil).toFixed(1)))); }
  }
  const z = ROJA[id];
  const aguja = h('g', { class: 'aguja' }, h('path', { d: 'M97.6 98 L99.3 20 L100.7 20 L102.4 98 Z' }), h('circle', { cx: 100, cy: 98, r: 6.5 }));
  aguja.style.transform = `rotate(${INI}deg)`;
  const el = h('div.medidor.reloj', h('svg', { viewBox: '0 0 200 168', role: 'img', 'aria-label': s.nombre }, h('path', { d: arco(INI, FIN, 88), class: 'aro' }), z ? h('path', { d: arco(g(a(z[0])), Math.min(FIN, g(a(z[1]))), 88), class: 'roja' }) : null, marcas, aguja), h('div.lectura', val, h('span.un', mil > 1 ? 'rpm' : u)), pie);
  return { el, pinta: (v) => { const x = v[id]; val.textContent = x == null ? '—' : num(a(x), s.dec); aguja.style.transform = `rotate(${x == null ? INI : Math.max(INI - 3, Math.min(FIN + 3, g(a(x))))}deg)`; } };
}

/** Una señal en el tiempo. Cada señal lleva su propio carril y su propia escala. */
export class Carril {
  constructor(id, { alto = 104, segundos = 60, compacto = false } = {}) {
    this.id = id; this.alto = alto; this.segundos = segundos; this.compacto = compacto;
    this.s = senal(id);
    this.lienzo = h('canvas', { estilo: `height:${alto}px` });
    this.el = this.lienzo;
    this.marca = null;
  }
  /** puntos: [[t, v]…]. rango: [desde, hasta] fijo para grabaciones. */
  pinta(puntos, rango = null) {
    const c = this.lienzo, dpr = Math.min(3, devicePixelRatio || 1), an = c.clientWidth, al = this.alto;
    if (!an) return;
    if (c.width !== Math.round(an * dpr)) { c.width = Math.round(an * dpr); c.height = Math.round(al * dpr); }
    const x = c.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, an, al);
    const est = getComputedStyle(document.documentElement), col = (n) => est.getPropertyValue(n).trim();
    const fin = rango ? rango[1] : Date.now(), ini = rango ? rango[0] : fin - this.segundos * 1000;
    let i0 = 0; while (i0 < puntos.length - 1 && puntos[i0 + 1][0] < ini) i0++;
    const vis = puntos.slice(i0);
    if (vis.length < 2) return;
    let lo = Infinity, hi = -Infinity;
    for (const [, v] of vis) { if (v == null) continue; if (v < lo) lo = v; if (v > hi) hi = v; }
    if (lo === Infinity) return;
    const minimo = this.s ? (this.s.max - this.s.min) * 0.04 : 1; if (hi - lo < minimo) { const c0 = (hi + lo) / 2; lo = c0 - minimo / 2; hi = c0 + minimo / 2; }
    const aire = (hi - lo) * 0.12; lo -= aire; hi += aire;
    const der = this.compacto ? 0 : 46;
    const px = (t) => ((t - ini) / (fin - ini)) * (an - der), py = (v) => al - 6 - ((v - lo) / (hi - lo)) * (al - 12);
    x.strokeStyle = col('--borde'); x.lineWidth = 1;
    if (!this.compacto) { x.font = '500 13px "Barlow Condensed"'; x.fillStyle = col('--suave'); x.textBaseline = 'middle'; for (const k of [0, 0.5, 1]) { const v = lo + aire + (hi - lo - 2 * aire) * k, y = Math.round(py(v)) + 0.5; x.beginPath(); x.moveTo(0, y); x.lineTo(an - der, y); x.stroke(); x.fillText(num(convertir(v, this.s?.unidad)[0], this.s?.dec ?? 1), an - der + 6, y); } }
    x.strokeStyle = col('--aguja'); x.lineWidth = 2; x.lineJoin = 'round'; x.beginPath();
    let sube = true;
    const salto = Math.max(1, Math.floor(vis.length / (an * 2)));
    for (let i = 0; i < vis.length; i += salto) { const [t, v] = vis[i]; if (v == null) { sube = true; continue; } if (sube) x.moveTo(px(t), py(v)); else x.lineTo(px(t), py(v)); sube = false; }
    x.stroke();
    this.ult = { ini, fin, ancho: an - der, vis };
    if (this.marca != null) { const mx = this.marca * (an - der); x.strokeStyle = col('--suave'); x.lineWidth = 1; x.beginPath(); x.moveTo(mx, 0); x.lineTo(mx, al); x.stroke(); }
  }
  en(frac) { const u = this.ult; if (!u) return null; const t = u.ini + frac * (u.fin - u.ini); let b = null; for (const p of u.vis) { if (p[1] == null) continue; if (!b || Math.abs(p[0] - t) < Math.abs(b[0] - t)) b = p; } return b; }
}

/** Varios carriles con una sola línea de lectura al tocar. */
export function carriles(ids, op = {}) {
  const l = ids.map((id) => { const c = new Carril(id, op), s = senal(id), v = h('b'); return { id, c, s, v, el: h('div.carril', h('header', h('span', s?.nombre || id), h('span.lee', v, ' ', convertir(0, s?.unidad)[1])), c.el) }; });
  let marca = null;
  const cont = h('div.carriles', l.map((x) => x.el));
  const mover = (e) => { const r = l[0]?.c.lienzo.getBoundingClientRect(); if (!r) return; marca = Math.max(0, Math.min(1, (e.clientX - r.left) / (l[0].c.ult?.ancho || r.width))); l.forEach((x) => { x.c.marca = marca; }); op.alMarcar?.(marca); };
  cont.addEventListener('pointerdown', mover); cont.addEventListener('pointermove', (e) => (e.pointerType === 'mouse' || e.buttons) && mover(e));
  cont.addEventListener('pointerleave', () => { marca = null; l.forEach((x) => { x.c.marca = null; }); op.alMarcar?.(null); });
  return { el: cont, pinta(datos, rango) { for (const x of l) { const p = datos(x.id) || []; x.c.pinta(p, rango); const q = marca != null ? x.c.en(marca) : p.at(-1); x.v.textContent = q ? num(convertir(q[1], x.s?.unidad)[0], x.s?.dec ?? 1) : '—'; } } };
}

// ── Conector del carro (SAE J1962): qué pines están en uso ────────────
const USO = { 1: 'GM un cable', 2: 'J1850', 3: 'Ford media', 4: 'Tierra', 5: 'Tierra', 6: 'CAN alto', 7: 'Línea K', 8: 'Marca', 9: 'Marca', 10: 'J1850', 11: 'Ford media', 12: 'Marca', 13: 'Marca', 14: 'CAN bajo', 15: 'Línea L', 16: 'Batería' };
export function conector({ activos = [], alim = false, extra = false, latido = false } = {}) {
  const pines = [];
  for (let i = 1; i <= 16; i++) {
    const arriba = i <= 8, k = (i - 1) % 8, x = 47 + k * 38, y = arriba ? 30 : 78;
    const e = activos.includes(i) ? 'uso' : [4, 5, 16].includes(i) && alim ? 'alim' : [1, 3, 11].includes(i) && !extra ? 'fuera' : 'libre';
    pines.push(h('g', { class: `pin ${e}` }, h('rect', { x: x - 8, y: y - 6, width: 16, height: 26, rx: 2.5 }), h('text', { x, y: arriba ? y - 13 : y + 33 }, String(i))));
  }
  const nombre = activos.length ? `Conector OBD2. Pines en uso: ${activos.map((p) => `${p}, ${USO[p]}`).join('; ')}` : 'Conector OBD2 sin comunicación';
  return h('svg.conector', { viewBox: '0 0 360 130', role: 'img', 'aria-label': nombre, clase: latido ? 'latido' : '' }, h('path', { d: 'M14 5h332a9 9 0 0 1 8.8 10.8l-20 101A9 9 0 0 1 326 124H34a9 9 0 0 1-8.8-7.2l-20-101A9 9 0 0 1 14 5z', class: 'caja' }), h('path', { d: 'M30 64h300', class: 'lengua' }), pines);
}
