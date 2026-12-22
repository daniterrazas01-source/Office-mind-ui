// Servidores y Cómputo: qué rack le toca a cada monito, cuánta potencia se está usando y las letras chiquitas de sus pantallas.
export const RACKS = 8;
export const COLORES_RACK = ['#ff4d6d', '#ff9f43', '#ffe14d', '#5dff7a', '#3fe0d0', '#4fa3ff', '#a07bff', '#ff6be0'];

// lista = [{ id, trabaja }] (los que están en la oficina) · antes = Map id -> rack de la vuelta pasada.
// Cada quien conserva su rack; si no hay libres, el que trabaja le gana el lugar a uno que solo espera, y con más de
// ocho trabajando se comparten (el de menos gente). Quien espera y ya no cupo se queda sin rack.
export function repartirRacks(antes, lista, cuantos = RACKS) {
  const quien = Array.from({ length: cuantos }, () => []), sale = new Map();
  const poner = (x, n) => { quien[n].push(x); sale.set(x.id, n); };
  const trabajan = lista.filter((x) => x.trabaja), esperan = lista.filter((x) => !x.trabaja);
  const libre = () => quien.findIndex((q) => !q.length);
  const conserva = (x) => { const n = antes.get(x.id); if (n !== undefined && n < cuantos && !quien[n].length) poner(x, n); };
  trabajan.forEach(conserva);
  const reservados = new Set(esperan.map((x) => antes.get(x.id)).filter((n) => n !== undefined));
  for (const x of trabajan) if (!sale.has(x.id)) {
    let n = quien.findIndex((q, i) => !q.length && !reservados.has(i));   // de preferencia uno que nadie esté apartando
    if (n < 0) n = libre();
    if (n < 0) n = quien.reduce((m, q, i) => (q.length < quien[m].length ? i : m), 0);
    poner(x, n);
  }
  esperan.forEach(conserva);
  for (const x of esperan) if (!sale.has(x.id)) { const n = libre(); if (n >= 0) poner(x, n); }
  return sale;
}

// La potencia: se suma el esfuerzo (1 a 5) de los que trabajan; cuatro en su máximo ya es el 100 %.
export const TOPE_POTENCIA = 20;
const NIVELES = ['En espera', 'Tranquilo', 'Medio', 'Fuerte', 'Muy fuerte', 'A tope'];
export function medirPotencia(esfuerzos) {
  const suma = esfuerzos.reduce((s, e) => s + Math.min(5, Math.max(1, e || 2)), 0);   // sin dato, cuenta como medio
  const por = Math.min(100, Math.round((suma / TOPE_POTENCIA) * 100)), nivel = Math.min(5, Math.ceil(por / 20));
  return { suma, por, nivel, texto: NIVELES[nivel] };
}

// De dónde se conecta: 'nube', 'laptop', 'tableta' o 'programado' (los monitos con horario)
export function origenDe(a) {
  if (a.rol === 'programado') return 'programado';
  if (a.tableta) return 'tableta';
  const d = String(a.dispositivo || '').toLowerCase();
  if (/tableta|tablet|tel[eé]fono|android|iphone|ipad/.test(d)) return 'tableta';
  return a.deLaptop || /laptop|windows/.test(d) ? 'laptop' : 'nube';
}

// Letras de 3x5 puntos: cada una es un renglón de cinco números (0 a 7), de arriba a abajo
const L = { A: 25755, B: 65656, C: 34443, D: 65556, E: 74647, F: 74644, G: 34553, H: 55755, I: 72227, J: 11152, K: 55655, L: 44447, M: 57755, N: 65555, O: 25552,
  P: 65644, Q: 25563, R: 65655, S: 34216, T: 72222, U: 55557, V: 55552, W: 55775, X: 55255, Y: 55222, Z: 71247, 0: 75557, 1: 26227, 2: 71747, 3: 71717, 4: 55711,
  5: 74717, 6: 74757, 7: 71122, 8: 75757, 9: 75717, '%': 51245, '-': '00700', '.': '00002', ':': '02020', '+': '02720' };
export function puntosDe(texto) {   // [x, y] de cada puntito prendido; cada letra ocupa 4 de ancho
  const sale = [];
  [...String(texto).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()].forEach((c, i) => {
    const f = L[c]; if (f === undefined) return;
    [...String(f)].forEach((n, y) => { for (let x = 0; x < 3; x++) if (Number(n) & (4 >> x)) sale.push([i * 4 + x, y]); });
  });
  return sale;
}
