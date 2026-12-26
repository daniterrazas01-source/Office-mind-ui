// El juego: caminar por la oficina con tu propio personaje. Aquí van las reglas (cómo se mueve, con qué choca, qué
// tiene enfrente, qué cambió) y los dibujos de los personajes: funciones puras, con pruebas. Lo que toca la página
// (teclas, palanca, cámara, tarjetas) está en oficina.html, sección «El juego».

const T = 16;
export const PASO = 88, CARRERA = 165;                                      // pixeles por segundo: caminando y corriendo
export const PIES_CAJA = { medio: 4, alto: 5 };                             // lo que choca son los pies, no la cabeza

/* ---------- Moverse ---------- */
const TECLAS = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
export const esDeMover = (codigo) => codigo in TECLAS;
/* De las teclas apretadas a un rumbo. En diagonal no va más rápido. */
export function rumboTeclas(apretadas) {
  let x = 0, y = 0;
  for (const c of apretadas) if (TECLAS[c]) { x += TECLAS[c][0]; y += TECLAS[c][1]; }
  x = Math.sign(x); y = Math.sign(y);
  const n = Math.hypot(x, y) || 1;
  return { x: x / n, y: y / n, corre: false };
}
/* De la palanca del teléfono: qué tan lejos está el dedo del centro. Poquito no cuenta; hasta la orilla, corre. */
export function rumboPalanca(dx, dy, radio) {
  const d = Math.hypot(dx, dy), f = Math.min(1, d / radio);
  if (f < 0.18) return { x: 0, y: 0, corre: false };
  const fuerza = f >= 0.92 ? 1 : 0.55 + 0.45 * (f - 0.18) / 0.74;
  return { x: dx / d * fuerza, y: dy / d * fuerza, corre: f >= 0.92 };
}
/* Hacia dónde voltea: el eje que más pesa; casi en diagonal se queda como iba, para que no parpadee. */
export function mirada(x, y, antes) {
  if (!x && !y) return antes;
  const h = x < 0 ? 'izq' : 'der', v = y < 0 ? 'arriba' : 'abajo';
  if (Math.abs(Math.abs(x) - Math.abs(y)) < 0.18 * Math.hypot(x, y) && (antes === h && x || antes === v && y)) return antes;
  return Math.abs(x) > Math.abs(y) ? h : v;
}
/* ¿Caben los pies en (x, y)? libre(columna, fila) dice si esa casilla se puede pisar. */
export function cabe(x, y, libre) {
  const { medio: m, alto: a } = PIES_CAJA;
  for (const px of [x - m, x + m - 0.01]) for (const py of [y - a, y - 0.01]) if (!libre(Math.floor(px / T), Math.floor(py / T))) return false;
  return true;
}
/* Avanza sin atravesar nada: en pasitos, un eje a la vez, así se desliza por la pared. Si choca por poquito con una
   esquina (el marco de una puerta), se hace a un lado solo. */
export function avanzar(p, dx, dy, libre) {
  const pasos = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 2)), sx = dx / pasos, sy = dy / pasos;
  let { x, y } = p;
  for (let i = 0; i < pasos; i++) {
    const x0 = x, y0 = y;
    if (sx && cabe(x + sx, y, libre)) x += sx;
    if (sy && cabe(x, y + sy, libre)) y += sy;
    if (x !== x0 || y !== y0) continue;
    const largo = Math.hypot(sx, sy);
    if (sx && !sy) { const l = orilla((d) => cabe(x + sx, y + d, libre)); if (l && cabe(x, y + l * largo, libre)) y += l * largo; }
    else if (sy && !sx) { const l = orilla((d) => cabe(x + d, y + sy, libre)); if (l && cabe(x + l * largo, y, libre)) x += l * largo; }
  }
  return { x, y };
}
function orilla(pasa) { for (let d = 1; d <= 7; d++) { if (pasa(d)) return 1; if (pasa(-d)) return -1; } return 0; }

/* ---------- Qué tiene enfrente ---------- */
export const ALCANCE = 26;
const FRENTE = { arriba: [0, -1], abajo: [0, 1], izq: [-1, 0], der: [1, 0] };
/* cosas: [{ id, x, y, w, h, gente }] en pixeles del mapa. Gana lo más cercano; la gente antes que los muebles, lo chico
   antes que un cuarto entero, lo que está viendo antes que lo de atrás, y lo que ya estaba elegido no cambia por nada. */
export function enfrente(p, cosas, antes) {
  const cx = p.x, cy = p.y - 8, [fx, fy] = FRENTE[p.dir] || [0, 1];
  let mejor = null, menos = Infinity;
  for (const c of cosas) {
    const qx = Math.max(c.x, Math.min(cx, c.x + c.w)), qy = Math.max(c.y, Math.min(cy, c.y + c.h)), dx = qx - cx, dy = qy - cy, d = Math.hypot(dx, dy);
    if (d > ALCANCE) continue;
    let v = d - (d > 1 ? 7 * (dx * fx + dy * fy) / d : 0) + (c.gente ? -10 : Math.min(24, c.w * c.h / 400));
    if (c.id === antes) v -= 5;
    if (v < menos) { menos = v; mejor = c; }
  }
  return mejor;
}

/* ---------- Qué cambió ----------
   Compara a los que trabajaban hace un momento con los de ahora. antes: Map id -> { nombre, hace }; ahora: igual. */
export function cambios(antes, ahora) {
  const sale = [];
  for (const [id, a] of ahora) {
    const v = antes.get(id);
    if (!v) sale.push({ id, tipo: 'empieza', nombre: a.nombre, texto: a.hace || 'Empezó a trabajar' });
    else if (a.hace && a.hace !== v.hace) sale.push({ id, tipo: 'cambia', nombre: a.nombre, texto: a.hace });
  }
  for (const [id, v] of antes) if (!ahora.has(id)) sale.push({ id, tipo: 'termina', nombre: v.nombre, texto: 'Terminó o quedó en espera' });
  return sale;
}

/* ---------- Los personajes ----------
   Se dibujan con el lápiz p: { R(x, y, ancho, alto, color), alfa(v), x, y (los pies), dir, paso (0 a 3), camina, t }.
   Todo se escribe viendo a la derecha y con y = 0 en los pies; a la izquierda se voltea solo. */
const K = '#1f1512', OJO = '#1b110c';
const deLado = (p) => p.dir === 'izq' || p.dir === 'der';
const trazo = (p, sube = 0) => (dx, dy, w, h, c) => p.R(p.dir === 'izq' ? p.x - dx - w : p.x + dx, p.y + dy - sube, w, h, c);
function sombra(p, m) { p.alfa(0.24); p.R(p.x - m, p.y - 1, m * 2, 2, '#000000'); p.alfa(1); }

function humano(p, o) {
  const lado = deLado(p), atras = p.dir === 'arriba', brinca = p.camina && p.paso % 2 ? 1 : 0, S = trazo(p, brinca), P = trazo(p), q = { S, lado, atras, p };
  const vaiven = !p.camina ? 0 : p.paso === 1 ? 1 : p.paso === 3 ? -1 : 0;
  sombra(p, 7);
  if (o.detras && !atras) o.detras(q);
  // piernas
  if (lado) for (const [s, c] of [[-1, o.pantalonSombra || o.pantalon], [1, o.pantalon]]) {
    const dx = -2 + s * vaiven * 3; P(dx, -7, 4, 7, K); P(dx + 1, -7, 2, 4, c); P(dx + 1, -3, 3, 2, o.bota); P(dx + 4, -3, 1, 3, K);
  } else for (const [dx, s] of [[-5, 1], [1, -1]]) {
    const alza = vaiven === s ? 2 : 0; P(dx, -7, 4, 7 - alza, K); P(dx + 1, -7, 2, 4 - alza, o.pantalon); P(dx + 1, -3 - alza, 2, 2, o.bota);
  }
  // cuerpo
  if (lado) { S(-4, -16, 8, 10, K); S(-3, -15, 6, 8, o.ropa); S(1, -15, 2, 8, o.ropaLuz); S(-3, -9, 6, 1, o.cinto); }
  else { S(-6, -16, 12, 10, K); S(-5, -15, 10, 8, o.ropa); S(-5, -15, 2, 8, atras ? o.ropa : o.ropaLuz); S(-5, -9, 10, 1, o.cinto); }
  if (o.pecho) o.pecho(q);
  // brazos
  if (lado) { const b = vaiven * 2; S(-2 + b, -15, 4, 8, K); S(-1 + b, -14, 2, 4, o.manga); S(-1 + b, -10, 2, 2, o.mano || o.piel); }
  else for (const [dx, s] of [[-8, 1], [5, -1]]) { const b = vaiven * s; S(dx, -15 + b, 3, 8, K); S(dx + (dx < 0 ? 1 : 0), -14 + b, 2, 4, o.manga); S(dx + (dx < 0 ? 1 : 0), -10 + b, 2, 2, o.mano || o.piel); }
  if (o.detras && atras) o.detras(q);
  // cabeza
  S(-5, -27, 10, 12, K); S(-6, -26, 12, 10, K); S(-5, -26, 10, 9, o.piel); S(-4, -17, 8, 1, o.piel);
  if (atras) { S(-5, -26, 10, 9, o.pelo); S(-4, -17, 8, 1, o.pelo); }
  else {
    S(-5, -26, 10, 3, o.pelo);
    if (lado) S(-5, -26, 4, 7, o.pelo); else { S(-5, -23, 1, 3, o.pelo); S(4, -23, 1, 3, o.pelo); }
    const cierra = p.t % 3.7 < 0.13;
    for (const dx of lado ? [2] : [-3, 1]) if (cierra) S(dx, -20, 2, 1, OJO); else { S(dx, -21, 2, 3, OJO); S(dx, -21, 1, 1, '#ffffff'); }
  }
  if (o.cabeza) o.cabeza(q);
  if (o.frente) o.frente(q);
}
const capa = (c, luz) => ({ S, lado, atras, p }) => {
  const ola = Math.round(Math.sin(p.t * (p.camina ? 11 : 2.4))) * (p.camina ? 1 : 0);
  if (atras) { S(-7, -16, 14, 14, K); S(-6, -15, 12, 12, c); S(-6, -15, 2, 12, luz); S(1, -13, 1, 10, luz); S(-6, -4 + ola, 12, 1, luz); }
  else if (lado) { S(-8 - Math.max(0, ola), -15, 6, 13, K); S(-7 - Math.max(0, ola), -14, 5, 11, c); S(-7 - Math.max(0, ola), -14, 1, 11, luz); }
  else { S(-8, -15, 16, 13, K); S(-7, -14, 14, 11, c); S(-7, -14, 1, 11, luz); }
};

function droide(p, { a, b }) {
  const lado = deLado(p), atras = p.dir === 'arriba', flota = Math.round(Math.sin(p.t * 3)), S = trazo(p, p.camina ? 0 : Math.max(0, flota)), P = trazo(p);
  sombra(p, 8);
  // orugas
  for (const dx of lado ? [-7] : [-8, 3]) {
    const w = lado ? 14 : 5; P(dx, -6, w, 6, K); P(dx + 1, -5, w - 2, 4, '#4b5263');
    for (let i = 0; i < w - 2; i += 3) P(dx + 1 + (i + (p.camina ? p.paso : 0)) % (w - 2), -5, 1, 4, '#7c869b');
  }
  // cuerpo de barril
  S(-7, -17, 14, 12, K); S(-6, -16, 12, 10, '#dfe5ee'); S(-6, -16, 2, 10, '#ffffff'); S(4, -16, 2, 10, '#aab4c4'); S(-6, -8, 12, 2, a); S(-6, -8, 12, 1, b);
  if (!atras) { const x = lado ? 0 : -3; S(x, -15, 6, 5, K); S(x + 1, -14, 4, 3, '#1c2b3a'); for (let i = 0; i < 4; i++) S(x + 1 + i, -12 - Math.round(1 + Math.sin(p.t * 5 + i * 1.7)), 1, 1, '#7dffb0'); }
  else { S(-3, -15, 6, 5, K); S(-2, -14, 4, 1, '#8791a5'); S(-2, -12, 4, 1, '#8791a5'); }
  // cabeza de domo con un solo ojo
  S(-5, -26, 10, 9, K); S(-7, -24, 14, 7, K); S(-4, -25, 8, 1, b); S(-6, -23, 12, 5, a); S(-6, -23, 2, 5, b);
  if (!atras) { const x = lado ? 1 : -3, mira = lado ? 1 : 0; S(x, -24, 6, 6, K); S(x + 1, -23, 4, 4, '#ffffff'); if (p.t % 4.3 < 0.13) S(x + 1, -21, 4, 1, K); else { S(x + 2 + mira, -22, 2, 2, '#1f7fd0'); S(x + 2 + mira, -22, 1, 1, '#bfe9ff'); } }
  S(lado ? -3 : 3, -31, 1, 5, K); S(lado ? -4 : 2, -33, 3, 3, Math.floor(p.t * 2) % 2 ? '#ffe066' : '#ff8f4a');
}

function guardian(p, { a, b }) {
  humano(p, { piel: '#e2ab82', pelo: '#4a2f20', ropa: '#d9c7a0', ropaLuz: '#efe2c2', manga: '#7a5638', pantalon: '#5b4632', bota: '#3a2a1e', cinto: '#4a2f20',
    detras: capa('#6b4a30', '#8a6343'),
    pecho: ({ S, lado, atras }) => { if (!lado && !atras) { S(-1, -15, 2, 6, '#b9a57c'); S(-1, -9, 2, 1, '#e6c229'); } },
    cabeza: ({ S, lado, atras }) => {                                       // capucha
      const c = '#6b4a30', l = '#8a6343';
      if (atras) { S(-6, -28, 12, 13, K); S(-5, -27, 10, 11, c); S(-5, -27, 2, 11, l); return; }
      S(-6, -28, 12, 2, K); S(-5, -27, 10, 3, c); S(-5, -27, 10, 1, l); S(-6, -26, 2, 10, c); if (lado) S(-6, -26, 5, 10, c); else S(4, -26, 2, 10, c); S(-7, -26, 1, 10, K); if (!lado) S(6, -26, 1, 10, K);
    },
    frente: ({ S, lado, atras }) => {                                       // el sable, con su resplandor
      const x = lado ? 5 : atras ? -8 : 7, y = -11;
      p.alfa(0.28); S(x - 2, y - 15, 5, 15, a); p.alfa(1); S(x - 1, y - 14, 3, 13, a); S(x, y - 14, 1, 13, b); S(x - 1, y - 1, 3, 5, K); S(x, y - 1, 1, 4, '#c3cbd8');
    } });
}

function heroe(p, { a, b }) {
  humano(p, { piel: '#c98d62', pelo: '#33211a', ropa: '#c08a3e', ropaLuz: '#e8bd6a', manga: '#f1ead8', pantalon: '#c98d62', bota: '#7a4a28', cinto: '#6d431f',
    detras: capa(a, b),
    pecho: ({ S, lado, atras }) => {
      if (!atras) { S(lado ? -1 : -3, -13, lado ? 3 : 6, 1, '#8d602a'); if (!lado) S(-1, -13, 2, 4, '#8d602a'); }
      const m = lado ? 4 : 6; S(-m, -8, m * 2, 4, K); for (let x = -m + 1; x < m - 1; x += 2) { S(x, -8, 1, 3, '#f1ead8'); S(x + 1, -8, 1, 3, '#cfc3a6'); }   // faldón
    },
    cabeza: ({ S, lado, atras }) => {                                       // corona de laurel
      S(-6, -24, 12, 1, '#b9952a'); for (let x = -5; x < 6; x += 2) S(x, -25 + (x & 2 ? 0 : 1), 2, 1, '#f3d35c');
      if (!atras) S(-3, -28, 6, 2, '#33211a'); if (lado) S(-5, -28, 3, 1, '#33211a');
    },
    frente: ({ S, lado, atras }) => {                                       // escudo redondo
      if (lado) { S(2, -15, 5, 10, K); S(3, -14, 3, 8, '#d9a441'); S(3, -14, 1, 8, '#ffe08a'); S(4, -11, 1, 2, a); }
      else if (!atras) { S(-11, -15, 7, 9, K); S(-12, -14, 9, 7, K); S(-10, -14, 5, 7, '#d9a441'); S(-11, -13, 7, 5, '#d9a441'); S(-10, -13, 2, 2, '#ffe08a'); S(-8, -12, 2, 3, a); }
    } });
}

function cazadora(p, { a, b }) {
  const pelo = '#a5472a', luz = '#cf6a3f';
  humano(p, { piel: '#f0c39c', pelo, ropa: a, ropaLuz: b, manga: '#f0c39c', pantalon: '#59617a', bota: '#7a5638', cinto: '#c9d3e6',
    detras: ({ S, lado, atras }) => {                                       // arco y carcaj a la espalda
      if (lado) { S(-8, -19, 4, 11, K); S(-7, -18, 2, 9, '#7a4a28'); S(-7, -20, 1, 2, '#ffffff'); S(-5, -21, 1, 2, '#ffffff'); }
      else if (atras) { S(1, -20, 5, 13, K); S(2, -19, 3, 11, '#7a4a28'); S(2, -21, 1, 2, '#ffffff'); S(4, -22, 1, 3, '#ffffff'); S(-7, -20, 2, 3, '#e6d9b8'); S(-8, -17, 2, 8, '#e6d9b8'); S(-7, -9, 2, 3, '#e6d9b8'); S(-5, -20, 1, 14, '#ffffff'); }
      else { S(5, -22, 4, 6, K); S(6, -21, 2, 5, '#7a4a28'); S(6, -23, 1, 2, '#ffffff'); }
    },
    pecho: ({ S, lado, atras }) => { const m = lado ? 4 : 6; S(-m, -8, m * 2, 3, K); S(-m + 1, -8, m * 2 - 2, 2, a); if (!lado && !atras) for (let i = 0; i < 5; i++) S(3 - i, -15 + i, 2, 1, '#7a4a28'); },
    cabeza: ({ S, lado, atras }) => {                                       // trenza y diadema de luna
      if (atras) { S(-2, -17, 4, 9, K); S(-1, -17, 2, 8, luz); S(-1, -15, 2, 1, pelo); S(-1, -12, 2, 1, pelo); }
      else if (lado) { S(-8, -20, 4, 10, K); S(-7, -19, 2, 8, luz); S(-7, -16, 2, 1, pelo); S(-5, -19, 4, 3, pelo); }
      else { S(-7, -20, 3, 9, K); S(-6, -20, 1, 8, luz); S(-5, -20, 1, 3, pelo); }
      S(-5, -24, 10, 1, '#dfe8f7'); if (!atras) S(lado ? 3 : -1, -25, 2, 2, '#ffffff');
    } });
}

function explorador(p, { a, b }) {
  humano(p, { piel: '#8d5a3b', pelo: '#1f1512', ropa: '#c7b083', ropaLuz: '#e3d2aa', manga: '#c7b083', pantalon: '#6d6a45', bota: '#5a3820', cinto: '#5a3820',
    detras: ({ S, lado, atras }) => {                                       // mochila con su cobija
      if (atras) { S(-6, -17, 12, 11, K); S(-5, -16, 10, 9, '#5f7a45'); S(-5, -16, 2, 9, '#7f9d5f'); S(-3, -12, 6, 4, '#4a6135'); S(-7, -19, 14, 4, K); S(-6, -18, 12, 2, b); }
      else if (lado) { S(-10, -16, 7, 11, K); S(-9, -15, 5, 9, '#5f7a45'); S(-9, -18, 5, 3, K); S(-8, -17, 4, 2, b); }
      else { S(-8, -18, 16, 3, K); S(-7, -17, 14, 1, b); }
    },
    pecho: ({ S, lado, atras }) => { if (!atras) { S(lado ? -3 : -5, -15, lado ? 6 : 10, 2, a); S(lado ? 1 : 1, -13, 2, 3, a); } },   // paliacate
    cabeza: ({ S }) => { S(-9, -25, 18, 3, K); S(-8, -24, 16, 1, '#9a6b3f'); S(-6, -30, 12, 6, K); S(-5, -29, 10, 4, '#9a6b3f'); S(-5, -29, 3, 4, '#b98a5a'); S(-5, -26, 10, 1, a); },   // sombrero
    frente: null });
}

function piloto(p, { a, b }) {
  humano(p, { piel: '#f0c39c', pelo: '#2b3140', ropa: '#eef1f6', ropaLuz: '#ffffff', manga: a, mano: '#454e60', pantalon: '#dfe5ee', pantalonSombra: '#b4bdcc', bota: a, cinto: '#454e60',
    detras: ({ S, lado, atras }) => {                                       // mochila propulsora
      if (atras) { S(-5, -17, 10, 11, K); S(-4, -16, 3, 9, '#aab4c4'); S(1, -16, 3, 9, '#aab4c4'); S(-4, -16, 1, 9, '#ffffff'); S(1, -16, 1, 9, '#ffffff'); }
      else if (lado) { S(-8, -16, 5, 11, K); S(-7, -15, 3, 9, '#aab4c4'); S(-7, -15, 1, 9, '#ffffff'); }
      if (p.camina && !(!lado && !atras)) { const f = 2 + Math.floor(p.t * 14) % 3; for (const x of lado ? [-7] : [-4, 1]) { S(x, -6, 3, f, '#ff8f4a'); S(x + 1, -6, 1, f - 1, '#fff3b0'); } }
    },
    pecho: ({ S, lado, atras }) => { if (!lado && !atras) { S(-2, -13, 5, 3, '#454e60'); S(-1, -12, 1, 1, '#7dffb0'); S(1, -12, 1, 1, Math.floor(p.t * 2) % 2 ? '#ff6b5b' : '#7a2f2a'); } },
    cabeza: ({ S, lado, atras }) => {                                       // casco
      S(-6, -29, 12, 14, K); S(-7, -27, 14, 11, K); S(-6, -27, 12, 10, '#eef1f6'); S(-5, -28, 10, 12, '#eef1f6'); S(-1, -28, 2, 4, a); S(-6, -27, 1, 9, '#ffffff');
      if (atras) { S(-1, -28, 2, 12, a); return; }
      const x = lado ? -1 : -5, w = lado ? 7 : 10; S(x, -24, w, 7, K); S(x + (lado ? 1 : 1), -23, w - (lado ? 1 : 2), 5, '#25476b'); S(x + 1, -23, w - 2, 1, '#6fb6e8'); S(x + 2, -22, 2, 1, '#d8f1ff'); S(x + 2, -20, w - 4, 1, b);
    } });
}

const v = (nombre, a, b) => ({ nombre, a, b });
export const PERSONAJES = [
  { id: 'chispa', nombre: 'Chispa', es: 'Droide de un solo ojo', pinta: droide, colores: [v('Naranja', '#e8743b', '#ffab75'), v('Turquesa', '#17939c', '#5fd6d6'), v('Morado', '#7a4fd0', '#b090f5'), v('Amarillo', '#d9a520', '#ffdf70')] },
  { id: 'guardian', nombre: 'Guardián del sable', es: 'Caballero de capucha', pinta: guardian, colores: [v('Verde', '#4fe06a', '#eaffea'), v('Azul', '#4fa8ff', '#eef7ff'), v('Morado', '#b46bff', '#f7ecff'), v('Dorado', '#ffc93d', '#fffbe6')] },
  { id: 'heroe', nombre: 'Héroe del Olimpo', es: 'Laurel, escudo y capa', pinta: heroe, colores: [v('Rojo', '#b83232', '#e36a5c'), v('Azul mar', '#1f6fa8', '#5fb0e0'), v('Verde', '#2f7d4a', '#6cbf83'), v('Púrpura', '#6a3a9a', '#a273d0')] },
  { id: 'cazadora', nombre: 'Cazadora de la luna', es: 'Arco, carcaj y trenza', pinta: cazadora, colores: [v('Plata', '#9fb0cc', '#dbe6f7'), v('Verde bosque', '#3f7d58', '#79b88f'), v('Azul noche', '#3d4f94', '#7a8fd6'), v('Vino', '#8f3550', '#cf718a')] },
  { id: 'explorador', nombre: 'Explorador', es: 'Sombrero y mochila', pinta: explorador, colores: [v('Rojo', '#c23b3b', '#e8785f'), v('Azul', '#2f78b8', '#74b5e6'), v('Mostaza', '#d99a20', '#ffd071'), v('Menta', '#2f9d84', '#7fdcc5')] },
  { id: 'piloto', nombre: 'Piloto estelar', es: 'Casco y mochila propulsora', pinta: piloto, colores: [v('Naranja', '#e2692c', '#ffb27d'), v('Azul', '#2b6fd0', '#7fb4ff'), v('Rosa', '#d1487f', '#ff9cc2'), v('Verde', '#2f9d55', '#86e0a4')] },
];
/* Lo guardado puede venir de otra versión: si no existe ese personaje o ese color, sale el primero. */
export function personaje(id, color) {
  const q = PERSONAJES.find((x) => x.id === id) || PERSONAJES[0];
  return { q, c: q.colores[color] || q.colores[0] };
}
