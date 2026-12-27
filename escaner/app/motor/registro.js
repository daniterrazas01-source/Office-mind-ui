// Un datalog: los datos de una corrida con su hora exacta, y lo que un tuner hace con ellos.
// Cada canal guarda sus propias lecturas con su propio momento: las RPM pueden venir 50 veces por segundo y la temperatura una.
import { VCM, deVcm } from './vcm.js';

const buscar = (t, x) => { let a = 0, b = t.length; while (a < b) { const m = (a + b) >> 1; if (t[m] <= x) a = m + 1; else b = m; } return a - 1; };
// Con reduce y no con Math.max(...l): una corrida larga trae cientos de miles de lecturas.
const media = (l) => l.reduce((a, b) => a + b, 0) / l.length, chico = (l) => l.reduce((a, b) => (b < a ? b : a)), grande = (l) => l.reduce((a, b) => (b > a ? b : a));

export class Registro {
  /** canales: [{ id, nombre, unidad, dec, escalon: true si no se debe interpolar (cambio puesto) · bordes: true si solo se anota cuando cambia (nitro) }] */
  constructor(canales, info = {}) {
    this.canales = canales.map((c) => ({ dec: 1, ...c })); this.info = { inicio: Date.now(), ...info };
    this.t = this.canales.map(() => []); this.v = this.canales.map(() => []); this.marcas = [];
    this.lugar = new Map(this.canales.map((c, i) => [c.id, i]));
  }
  /** t en segundos desde que empezó. */
  agrega(id, t, v) {
    const i = typeof id === 'number' ? id : this.lugar.get(id);
    if (i === undefined || v == null || !Number.isFinite(v)) return;
    const a = this.t[i];
    if (a.length && t < a.at(-1)) return; // nunca hacia atrás
    a.push(t); this.v[i].push(v);
  }
  marca(t, texto) { this.marcas.push({ t, texto }); }
  tiene(id) { const i = this.lugar.get(id); return i !== undefined && this.t[i].length > 0; }
  get dura() { return Math.max(0, ...this.t.map((a) => a.at(-1) ?? 0)); }
  get empieza() { return Math.min(...this.t.map((a) => a[0] ?? Infinity)); }
  /** Lecturas por segundo de un canal. */
  ritmo(id) { const a = this.t[this.lugar.get(id)]; return a?.length > 1 ? (a.length - 1) / (a.at(-1) - a[0] || 1) : 0; }

  /** Cuánto vale la pena confiar en la última lectura: cuatro veces lo que normalmente tarda en llegar la siguiente. Después es un hueco. */
  #confia(i) { const a = this.t[i]; return this.canales[i].bordes || a.length < 2 ? Infinity : Math.max(1, (4 * (a.at(-1) - a[0])) / (a.length - 1)); }
  /** Valor de un canal en un momento, o null si ahí no hay datos. Entre dos lecturas se traza una recta, salvo en los que van por escalones. */
  en(id, t, escalon = null) {
    const i = typeof id === 'number' ? id : this.lugar.get(id); if (i === undefined) return null;
    const a = this.t[i], v = this.v[i], k = buscar(a, t);
    if (k < 0) return null;
    if (t === a[k]) return v[k];
    const tope = this.#confia(i), d = k === a.length - 1 ? Infinity : a[k + 1] - a[k];
    if (d > tope || k === a.length - 1) return t - a[k] > tope ? null : v[k];
    return escalon ?? this.canales[i].escalon ? v[k] : v[k] + ((v[k + 1] - v[k]) * (t - a[k])) / d;
  }
  /** Renglones parejos: [segundos, ...valores]. paso en segundos. */
  *renglones(paso = 0.05, de = this.empieza, a = this.dura) {
    for (let k = 0, t = de; t <= a + 1e-9; k++, t = de + k * paso) yield [t, ...this.canales.map((_, i) => this.en(i, t))];
  }
  /** Agrega un canal calculado de otros, en los momentos en que se midió el primero. */
  calcula(canal, de, fn) {
    if (!de.every((id) => this.tiene(id))) return false;
    this.canales.push({ dec: 1, ...canal }); const t = [], v = [], i0 = this.lugar.get(de[0]);
    for (const x of this.t[i0]) { const y = fn(...de.map((id) => this.en(id, x))); if (y != null && Number.isFinite(y)) { t.push(x); v.push(y); } }
    this.t.push(t); this.v.push(v); this.lugar.set(canal.id, this.canales.length - 1);
    return true;
  }

  // ── Lo que hace el tuner ──────────────────────────────────────────────
  /**
   * Tabla como las "graphs" del VCM Scanner: reparte las lecturas en casillas de dos ejes y saca promedio, mínimo, máximo o cuántas cayeron.
   * ejeX, ejeY: los números de los encabezados (cada lectura va a la casilla más cercana). z: canal que se analiza.
   * filtro(t): false para no tomar en cuenta ese momento. minimo: lecturas que necesita una casilla para valer.
   */
  tabla({ x, y, z, ejeX, ejeY, que = 'promedio', minimo = 1, filtro = null }) {
    const c = ejeY.map(() => ejeX.map(() => []));
    const cerca = (e, v) => { if (v == null) return -1; let m = 0; for (let i = 1; i < e.length; i++) if (Math.abs(e[i] - v) < Math.abs(e[m] - v)) m = i; const orilla = m === 0 ? (e[1] - e[0]) / 2 : m === e.length - 1 ? (e[m] - e[m - 1]) / 2 : Infinity; return (m === 0 && v < e[0] - orilla) || (m === e.length - 1 && v > e[m] + orilla) ? -1 : m; };
    const i = this.lugar.get(z); if (i === undefined) return null;
    for (const [k, t] of this.t[i].entries()) {
      if (filtro && !filtro(t)) continue;
      const a = cerca(ejeX, this.en(x, t)), b = cerca(ejeY, this.en(y, t));
      if (a >= 0 && b >= 0) c[b][a].push(this.v[i][k]);
    }
    const saca = { promedio: media, minimo: chico, maximo: grande, lecturas: (l) => l.length, ultimo: (l) => l.at(-1) }[que];
    return { ejeX, ejeY, valores: c.map((f) => f.map((l) => (l.length >= Math.max(1, minimo) ? saca(l) : null))), lecturas: c.map((f) => f.map((l) => l.length)) };
  }

  /** Cada vez que se abrió el nitro: cuánto duró, qué tan abierto (los progresivos pulsan la válvula) y qué hizo el motor. */
  nitro({ senal = 'nitro', junta = 0.25 } = {}) {
    const i = this.lugar.get(senal); if (i === undefined || !this.t[i].length) return [];
    const t = this.t[i], v = this.v[i], pulsos = [];
    for (let k = 0; k < t.length; k++) if (v[k] && (k === 0 || !v[k - 1])) { let f = k + 1; while (f < t.length && v[f]) f++; pulsos.push([t[k], t[f] ?? this.dura]); }
    const tiros = [];
    for (const p of pulsos) { const u = tiros.at(-1); if (u && p[0] - u.fin < junta) { u.fin = p[1]; u.abierto += p[1] - p[0]; u.pulsos++; } else tiros.push({ inicio: p[0], fin: p[1], abierto: p[1] - p[0], pulsos: 1 }); }
    const en = (id, a, b) => { const j = this.lugar.get(id); if (j === undefined) return []; const l = []; for (let k = Math.max(0, buscar(this.t[j], a)); k < this.t[j].length && this.t[j][k] <= b; k++) if (this.t[j][k] >= a) l.push(this.v[j][k]); return l; };
    return tiros.map((x) => {
      const r = { ...x, dura: x.fin - x.inicio, apertura: Math.min(100, (x.abierto / (x.fin - x.inicio || 1)) * 100) };
      for (const c of this.canales) { if (c.id === senal) continue; const l = en(c.id, x.inicio, x.fin); if (l.length) (r.canales ||= {})[c.id] = { antes: this.en(c.id, x.inicio - 0.05), min: chico(l), max: grande(l), fin: l.at(-1) }; }
      return r;
    });
  }

  /** Tramos con el acelerador a fondo. En los GM 2014 a 2019 el sensor no pasa de 85 %, por eso se cuenta desde 75. */
  aFondo({ acelerador = 'tps', desde = 75, minimo = 0.8 } = {}) {
    const i = this.lugar.get(acelerador); if (i === undefined) return [];
    const r = []; let ini = null;
    for (const [k, t] of this.t[i].entries()) { if (this.v[i][k] >= desde) ini ??= t; else if (ini !== null) { if (t - ini >= minimo) r.push([ini, t]); ini = null; } }
    const u = this.t[i].at(-1); if (ini !== null && u - ini >= minimo) r.push([ini, u]);
    return r;
  }

  // ── Archivos ──────────────────────────────────────────────────────────
  csv(paso = 0.05) {
    const q = (s) => `"${String(s).replace(/"/g, '""')}"`, n = (v, d) => (v == null ? '' : String(+v.toFixed(d + 1)));
    const l = [['Segundos', ...this.canales.map((c) => c.nombre + (c.unidad ? ` (${c.unidad})` : ''))].map(q).join(',')];
    for (const [t, ...v] of this.renglones(paso)) l.push([t.toFixed(3), ...v.map((x, i) => n(x, this.canales[i].dec))].join(','));
    return '\ufeff' + l.join('\r\n') + '\r\n';
  }
  /**
   * El mismo acomodo que exporta el VCM Scanner (comparado con exportaciones reales de 2021 y 2023), con sus números, nombres y unidades,
   * para que el tuner lo abra en su propio programa. Los canales que el Scanner no tiene van como sensores del usuario.
   */
  csvVcm(paso = 0.05) {
    let ext = 31001;
    const cs = this.canales.map((c) => { const x = VCM[c.id]; return x ? { id: x[0], nombre: x[1], unidad: x[2], fn: x[3] || ((v) => v) } : { id: ext++, nombre: c.nombre.replace(/,/g, ' '), unidad: c.unidad === ':1' ? '' : c.unidad || '', fn: (v) => v }; });
    const d = new Date(this.info.inicio), h = d.getHours(), dd = (n) => String(n).padStart(2, '0');
    const l = ['HP Tuners CSV Log File', 'Version: 1.0', '', '[Log Information]', `Creation Time: ${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()} ${h % 12 || 12}:${dd(d.getMinutes())}:${dd(d.getSeconds())} ${h < 12 ? 'AM' : 'PM'}`, `Notes: ${this.info.notas || ''}`, '', '[Location Information]', '', '[Driver Information]', '', '[Vehicle Information]', '', '[Channel Information]',
      ['0', ...cs.map((c) => c.id)].join(','), ['Offset', ...cs.map((c) => c.nombre)].join(','), ['s', ...cs.map((c) => c.unidad)].join(','), '', '[Channel Data]'];
    for (const [t, ...v] of this.renglones(paso)) l.push([t.toFixed(3), ...v.map((x, i) => (x == null ? '' : String(+cs[i].fn(x).toFixed(6))))].join(','));
    return l.join('\r\n') + '\r\n';
  }
  /** Abre un CSV del VCM Scanner o uno de Sonda. */
  static deCsv(texto) {
    const L = texto.replace(/^\ufeff/, '').split(/\r?\n/), i = L.indexOf('[Channel Information]'), j = L.indexOf('[Channel Data]');
    const num = (s) => (s === undefined || s === '' ? null : Number(s));
    if (i < 0 || j < 0) {
      const cab = [...L[0].matchAll(/"((?:[^"]|"")*)"|([^,]+)/g)].map((m) => (m[1] ?? m[2]).replace(/""/g, '"'));
      if (cab.length < 2 || !/seg|time|offset|^s$/i.test(cab[0])) throw new Error('No reconozco este archivo: debe ser un CSV del VCM Scanner o de Sonda.');
      const r = new Registro(cab.slice(1).map((n, k) => { const m = /^(.*?) \(([^()]*)\)$/.exec(n); return { id: `c${k}`, nombre: m ? m[1] : n, unidad: m ? m[2] : '' }; }));
      for (const l of L.slice(1)) { const v = l.split(','); if (v.length < 2) continue; for (let k = 1; k < v.length; k++) r.agrega(k - 1, +v[0], num(v[k])); }
      return r;
    }
    const ids = L[i + 1].split(','), n = ids.length, uni = L[i + 3].split(',');
    let nom = L[i + 2].split(',');
    // Un canal del usuario puede traer comas en su nombre y recorrer las columnas; los números de canal nunca traen.
    if (nom.length > n) { const k = nom.findIndex((x) => x.includes('->')), sobra = nom.length - n, a = k > 0 ? k : Math.max(1, nom.length - 2 - sobra); nom = [...nom.slice(0, a), nom.slice(a, a + sobra + 1).join(','), ...nom.slice(a + sobra + 1)]; }
    const cs = ids.slice(1).map((id, k) => deVcm(+id, nom[k + 1], uni[k + 1]) || { id: `vcm${id}`, nombre: nom[k + 1], unidad: uni[k + 1] || '', fn: (v) => v });
    const vistos = new Set(); for (const c of cs) { while (vistos.has(c.id)) c.id += "'"; vistos.add(c.id); }
    const fecha = /Creation Time: (.+)/.exec(L.slice(0, i).join('\n'));
    const r = new Registro(cs.map(({ fn, ...c }) => c), { inicio: fecha ? Date.parse(fecha[1]) || Date.now() : Date.now(), origen: 'VCM Scanner' });
    let previo = null;
    for (const l of L.slice(j + 1)) {
      if (!l) continue;
      const v = l.split(','), t = +v[0]; if (!Number.isFinite(t)) continue;
      // El Scanner repite el último valor hasta que llega otro: se guarda cuando cambia, y al menos una vez por segundo.
      for (let k = 1; k < n; k++) { const x = v[k] === '∞' ? null : num(v[k]); if (x === null || !Number.isFinite(x)) continue; const a = r.t[k - 1]; if (previo && previo[k] === v[k] && t - a.at(-1) < 1) continue; r.agrega(k - 1, t, cs[k - 1].fn(x)); }
      previo = v;
    }
    return r;
  }
}

/** Texto para pegar una tabla en el VCM Editor o en Excel. factor 0.5: la mitad de la corrección, como se acostumbra para no pasarse. */
export const aTexto = (t, { dec = 2, factor = 1, encabezados = false } = {}) => [
  ...(encabezados ? [['', ...t.ejeX].join('\t')] : []),
  ...t.valores.map((f, i) => [...(encabezados ? [t.ejeY[i]] : []), ...f.map((v) => (v == null ? '' : (v * factor).toFixed(dec)))].join('\t')),
].join('\r\n');

const serie = (de, a, paso) => Array.from({ length: Math.round((a - de) / paso) + 1 }, (_, i) => +(de + i * paso).toFixed(4));
/** Encabezados de las tablas más usadas en los GM de esa época. El tuner los puede cambiar por los de su archivo. */
export const EJES = {
  rpm: serie(400, 8000, 400), map1: serie(15, 105, 5), map2: serie(20, 210, 10), aire: serie(0.08, 1.2, 0.04), maf: serie(1500, 12000, 250),
};
