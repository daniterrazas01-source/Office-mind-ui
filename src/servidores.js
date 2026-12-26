// Servidores y Cómputo: qué servidor le toca a cada monito, cuánta potencia se está usando y las letras chiquitas de sus pantallas.
// Hay dos tamaños: los grandes son de las sesiones (y de los monitos de la oficina) y los chicos, de los agentes que ellas piden.
export const RACKS = 5, MINIS = 7, CUPO = RACKS + MINIS;
export const COLORES_RACK = ['#ff4d6d', '#ffb03a', '#5dff7a', '#4fa3ff', '#ff6be0'];   // uno por servidor grande; sus agentes toman el mismo
export const COLOR_SUELTO = '#7fe0e8';                                               // un agente del que no se sabe quién lo pidió

// ids = los que están trabajando ahorita (nadie más prende rack) · antes = Map id -> el último rack que usó cada quien.
// Cada quien regresa a su rack de siempre si está libre; si no alcanzan se comparten (el de menos gente).
export function repartirRacks(antes, ids, cuantos = RACKS) {
  const cuantosHay = Array(cuantos).fill(0), sale = new Map();
  const poner = (id, n) => { cuantosHay[n]++; sale.set(id, n); };
  for (const id of ids) { const n = antes.get(id); if (n !== undefined && n < cuantos && !cuantosHay[n]) poner(id, n); }
  for (const id of ids) if (!sale.has(id)) poner(id, cuantosHay.indexOf(Math.min(...cuantosHay)));
  return sale;
}

// Reparte la sala completa. lista = los que trabajan: { id, agente (sí o no), jefe (el id de su sesión, o '') }
// antes = { grandes, chicos }, los dos Map id -> lugar de la vez pasada.
// esperan = sesiones que ya no trabajan pero sus agentes sí: conservan su servidor grande, porque de ahí sale el cable.
export function repartirSala(lista, antes = {}) {
  const sesiones = lista.filter((x) => !x.agente).map((x) => x.id), agentes = lista.filter((x) => x.agente);
  const esperan = [...new Set(agentes.map((x) => x.jefe).filter((j) => j && !sesiones.includes(j)))];
  return { grandes: repartirRacks(antes.grandes || new Map(), [...sesiones, ...esperan], RACKS),
    chicos: repartirRacks(antes.chicos || new Map(), agentes.map((x) => x.id), MINIS), esperan };
}

// Por dónde va el cable de un servidor grande a uno chico: puntos con vueltas en escuadra.
// Cada grande tiene su propio carril en el piso, así los cables de dos sesiones se cruzan, pero nunca van encimados
// (por eso el segundo sale un poco a la izquierda: justo abajo de su centro baja el cable del tercer chico).
export function rutaCable(grande, chico, sitios) {
  const [gx, gy] = sitios.grandes[grande], [mx, my] = sitios.chicos[chico], x = gx + (grande === 1 ? 4 : 9), m = mx + 6;
  if (gy > my) { const y = my + 3; return [[x, gy - 44], [x, y], [m, y], [m, my]]; }         // el que está adelante: el cable sube
  const y = gy + 5 + grande * 5; return [[x, gy], [x, y], [m, y], [m, my - 24]];             // los de la pared: baja
}
export const largoCable = (p) => p.slice(1).reduce((s, q, i) => s + Math.abs(q[0] - p[i][0]) + Math.abs(q[1] - p[i][1]), 0);

// El termostato: 18° en calma y hasta 30° a toda la potencia
export const temperatura = (por) => 18 + Math.round(Math.max(0, Math.min(100, por)) * 0.12);

// Qué tipo de trabajo es, según lo que dice que hace: de ahí sale el color de la onda de la pantalla
export const TIPOS = {
  calma: ['En calma u otro trabajo', '#7fd0ff'], codigo: ['Programar y probar', '#5dff9b'], lectura: ['Leer y revisar', '#ffc857'],
  internet: ['Buscar en internet', '#b39bff'], video: ['Video, render e imagen', '#ff8a4d'], equipo: ['Trabajar con ayudantes', '#ff8fc0'],
};
export function tipoDeTrabajo(texto) {
  const t = String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (/render|blender|ffmpeg|video|\bclips?\b|imagen|fotograf|miniatura|portada|animaci|dibuj|disen|\.(mp4|mov|png|jpe?g|webp|gif|blend)\b/.test(t)) return 'video';
  if (/ayudante|\b(sub)?agente|deleg|coordin|workflow/.test(t)) return 'equipo';
  if (/internet|\bweb\b|noticia|pagina|naveg|descarg|\burl\b|online|precios/.test(t)) return 'internet';
  if (/edit|escrib|program|codigo|corrig|correg|arregl|prueba|probar|\btests?\b|compil|instal|public|guard|commit|\.(js|mjs|ts|py|html|css|json|m)\b/.test(t)) return 'codigo';
  if (/ley|leer|revis|busca|analiz|explor|estudi|investig|\bver\b|mirando|pensa|plan/.test(t)) return 'lectura';
  return 'calma';
}

// Qué tanto de su capacidad usa un monito, según su esfuerzo: bajo 20, medio 40, alto 60, extra alto 80, máximo o ultracode 100.
// Desde MUCHO su rack se pone morado pixeleado, como el ultracode.
export const MUCHO = 70;
export function capacidadDe(esfuerzo, ultra) { return ultra ? 100 : Math.min(5, Math.max(1, esfuerzo || 2)) * 20; }   // sin dato, medio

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
