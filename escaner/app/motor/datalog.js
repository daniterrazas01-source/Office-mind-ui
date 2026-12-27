// El datalog: decide cómo pedirle al carro cada canal para que salga lo más rápido posible, y lo va guardando en un Registro.
//
// Con el adaptador propio (carpeta adaptador/) el chip recorre la lista solo y pone la hora exacta. En los GM de 2007 en adelante, además,
// la computadora del motor arma paquetes con varios datos y los manda sin que nadie se los pida: es lo que usan los programas de tuning.
// Con cualquier otro escáner se pregunta de uno en uno, como en los datos en vivo: sirve igual, pero más lento.
import { hex, aHex } from './isotp.js';
import { PIDS, SENALES, largoDe } from './pids.js';
import { valorDe, destino, UNIDAD } from './senales.js';
import { Agenda, periodoDe } from './agenda.js';
import { Obd } from './obd.js';
import { Registro } from './registro.js';

// ── Sensores externos ─────────────────────────────────────────────────
// El adaptador mide de 0 a 5 V en cuatro entradas. Cada sensor dice qué vale en dos voltajes; lo demás es una recta.
// vMin, vMax: fuera de ahí el sensor está desconectado o en corto, y no se inventa un número.
export const SENSORES = {
  botella: { nombre: 'Presión de la botella de nitro', unidad: 'psi', v: [0.5, 4.5], x: [0, 1600], vMin: 0.25, vMax: 4.75, dec: 0, nota: 'Sensor de 0 a 1600 psi, salida de 0.5 a 4.5 V' },
  gasolina100: { nombre: 'Presión de gasolina', unidad: 'psi', v: [0.5, 4.5], x: [0, 100], vMin: 0.25, vMax: 4.75, dec: 1, nota: 'Sensor de 0 a 100 psi, salida de 0.5 a 4.5 V' },
  gasolina200: { nombre: 'Presión de gasolina', unidad: 'psi', v: [0.5, 4.5], x: [0, 200], vMin: 0.25, vMax: 4.75, dec: 1, nota: 'Sensor de 0 a 200 psi, salida de 0.5 a 4.5 V' },
  aem: { nombre: 'Mezcla real (AEM)', unidad: 'AFR', v: [0, 5], x: [7.3125, 19.1875], vMin: 0.45, vMax: 4.55, dec: 2, nota: 'AEM X-Series 30-0300: AFR = 2.375 × volts + 7.3125 (manual de AEM). Fuera de 0.5 a 4.5 V avisa que no está lista' },
  innovate: { nombre: 'Mezcla real (Innovate)', unidad: 'AFR', v: [0, 5], x: [7.35, 22.39], dec: 2, nota: 'Innovate LC-1, LC-2 y MTX-L como salen de fábrica: 0 V = 7.35, 5 V = 22.39. Compárala con su propia carátula' },
  plx: { nombre: 'Mezcla real (PLX)', unidad: 'AFR', v: [0, 5], x: [10, 20], dec: 2, nota: 'PLX SM-AFR: 0 V = 10, 5 V = 20' },
  volts: { nombre: 'Voltaje', unidad: 'V', v: [0, 5], x: [0, 5], dec: 2, nota: 'El voltaje tal cual, para sensores que no están en la lista' },
};
/** Volts en la entrada. El lector da pasos de 0.125 mV y las dos resistencias de cada entrada (10 k y 15 k) bajan los 5 V a 3. ajuste: corrección medida con multímetro. */
export const voltsDe = (crudo, ajuste = 1) => crudo * 0.000125 * (25 / 15) * ajuste;
export function valorSensor(s, volts) {
  if (volts < (s.vMin ?? -1) || volts > (s.vMax ?? 9)) return null;
  return s.x[0] + ((volts - s.v[0]) * (s.x[1] - s.x[0])) / (s.v[1] - s.v[0]);
}

// ── Canales ───────────────────────────────────────────────────────────
/** cada: cada cuántos ms se quiere el dato; 0 = lo más seguido que se pueda. */
export const canalPid = (id, cada) => { const s = SENALES[id]; return s && { id, nombre: s.nombre, unidad: s.unidad, dec: s.dec, de: 'pid', pid: s.pid, fn: s.fn, cada: cada ?? ritmoDe(s.pid) }; };
/** Un dato de la marca. c: comando de app/datos/senales · s: cuál de sus señales · datos: el archivo de la marca */
export const canalMarca = (id, datos, c, s = c.s[0], cada = 0, extra = {}) => ({ id, nombre: datos.nombres[s.n][0], unidad: UNIDAD[s.u] || '', dec: 2, de: 'marca', cmd: c, senal: s, cada, escalon: !!s.t, ...extra });
export const canalSensor = (n, sensor, ajuste = 1) => ({ id: `entrada${n + 1}`, nombre: sensor.nombre, unidad: sensor.unidad, dec: sensor.dec ?? 2, de: 'sensor', n, sensor, ajuste });
export const canalNitro = () => ({ id: 'nitro', nombre: 'Nitro', unidad: '', dec: 0, de: 'nitro', escalon: true, bordes: true });
const ritmoDe = (pid) => { const p = periodoDe(pid); return p <= 220 ? 0 : p <= 320 ? 100 : p <= 1000 ? 500 : p <= 6000 ? 1000 : 5000; };
const clase = (ms) => (ms <= 50 ? 0 : ms <= 250 ? 100 : ms <= 600 ? 500 : ms <= 2000 ? 1000 : 5000);

/** Reparte lo que contestó el carro a una pregunta de la norma (41, dato, bytes, dato, bytes…). */
function parteObd(b, por, pone) {
  for (let i = 1; i < b.length;) { const n = largoDe(b[i]); if (!n || i + 1 + n > b.length) return; for (const c of por.get(b[i]) || []) pone(c, c.fn(b.slice(i + 1, i + 1 + n))); i += 1 + n; }
}

export class Datalog {
  /**
   * elm, obd: la conexión de Sonda · gm: el carro es General Motors (se intenta el modo rápido)
   * alAvisar(texto): lo que conviene que el usuario sepa · alDatos(): llegó algo nuevo
   */
  constructor(elm, obd, { gm = false, alAvisar = () => {}, alDatos = () => {}, alCerrar = () => {}, info = {} } = {}) {
    Object.assign(this, { elm, obd, gm, alAvisar, alDatos, alCerrar, info });
    this.corriendo = false; this.salud = { malas: 0, perdidas: 0, tramas: 0, preguntas: 0, volts: null, errores: 0 };
  }

  /** Arranca. Devuelve el Registro, que se va llenando solo hasta que se llame a alto(). */
  async correr(canales) {
    if (this.corriendo) throw new Error('El datalog ya está corriendo.');
    const cs = canales.filter(Boolean), quedan = [];
    for (const c of cs) {
      if ((c.de === 'sensor' || c.de === 'nitro') && !this.elm.propio) { this.alAvisar(`${c.nombre}: solo con el adaptador propio.`); continue; }
      if (c.de === 'pid' && this.obd.pids.size && !this.obd.pids.has(c.pid)) { this.alAvisar(`${c.nombre}: este carro no lo da.`); continue; }
      quedan.push(c);
    }
    if (!quedan.length) throw new Error('Ninguno de los datos elegidos se puede leer en este carro.');
    this.reg = new Registro(quedan.map(({ id, nombre, unidad, dec, escalon, bordes }) => ({ id, nombre, unidad, dec, escalon, bordes })), this.info);
    this.canales = quedan; this.mudos = new Set(); this.corriendo = true; this.ultimo = {};
    await new Promise((si, no) => {
      this.tarea = this.elm.tarea(async () => {
        const soltar = new Promise((r) => { this.soltar = r; });
        try { this.para = this.elm.propio ? await this.#rapido(quedan) : this.#normal(quedan); si(); } catch (e) { this.corriendo = false; no(e); return; }
        await soltar; await this.para?.();
        this.corriendo = false;
      }, 5).catch((e) => { this.corriendo = false; no(e); });
    });
    return this.reg;
  }
  async alto() { this.soltar?.(); await this.tarea; return this.reg; }
  #pone(c, v, t) { if (v == null || !Number.isFinite(v)) return; this.reg.agrega(c.id, t, v); this.ultimo[c.id] = v; }

  // ── Con el adaptador propio ───────────────────────────────────────────
  async #rapido(cs) {
    const plan = await this.#planear(cs);
    this.plan = plan;
    const di = async (c) => { const r = await this.elm.crudo(c); if (!/\bOK\b/.test(r)) throw new Error(`El adaptador no aceptó ${c}: ${r}`); };
    await di('SDX');
    for (const [tx, b] of plan.arranque) await di(`SDM${tx},${aHex(b)}`);
    for (const [tx, b] of plan.final) await di(`SDF${tx},${aHex(b)}`);
    for (const p of plan.plazas) await di(p.oye ? `SDO${hex(p.n)},${p.oye}` : `SDP${hex(p.n)},${p.tx},${p.rx || ''},${hex(p.cada, 4)},${aHex(p.q)}`);
    const en = cs.filter((c) => c.de === 'sensor'), mascara = en.reduce((m, c) => m | (1 << c.n), 0);
    await di(`SDA${hex(mascara, 1)},${hex(mascara ? 100 : 0)}`); await di(`SDN${cs.some((c) => c.de === 'nitro') ? 1 : 0}`);
    const por = new Map(plan.plazas.map((p) => [p.n, p]));
    let resto = '', t0 = null, vuelta = 0, antes = 0;
    return this.elm.fluir('SDR', (s) => {
      if (s === null) { this.corriendo = false; this.soltar?.(); this.alCerrar(); return; }
      resto += s; const l = resto.split(/[\r\n]+/); resto = l.pop(); let hubo = false;
      for (const x of l) {
        if (x[0] !== ':') continue;
        const b = []; for (let i = 1; i + 1 < x.length; i += 2) b.push(parseInt(x.substr(i, 2), 16));
        const suma = b.pop();
        if (b.length < 4 || b.some(Number.isNaN) || (b.reduce((a, y) => a + y, 0) & 255) !== suma) { this.salud.malas++; continue; }
        // El reloj del chip va en décimas de milisegundo y da la vuelta cada 28 minutos.
        const r = (b[1] << 16) | (b[2] << 8) | b[3]; if (t0 !== null && r < antes - 0x800000) vuelta += 0x1000000; antes = r; t0 ??= r;
        const t = (r + vuelta - t0) / 10000, d = b.slice(4), n = b[0];
        hubo = true;
        if (n >= 0xe0 && n <= 0xe3) { const c = en.find((y) => y.n === n - 0xe0); if (c) { let k = (d[0] << 8) | d[1]; if (k > 32767) k -= 65536; this.#pone(c, valorSensor(c.sensor, voltsDe(k, c.ajuste)), t); } continue; }
        if (n === 0xe8) { const c = cs.find((y) => y.de === 'nitro'); if (c) this.#pone(c, d[0], t); continue; }
        if (n === 0xf0) { Object.assign(this.salud, { tramas: (d[0] << 8) | d[1], preguntas: (d[2] << 8) | d[3], perdidas: (d[4] << 8) | d[5], volts: ((d[6] << 8) | d[7]) / 1000, errores: d[8] }); continue; }
        const p = por.get(n); if (!p) continue;
        if (p.oye) { p.abre(d, t); continue; }
        if (!d.length || d[0] === 0x7f) { // no contestó, o dijo que no
          p.fallas = (p.fallas || 0) + 1;
          if (p.fallas === 5 && !p.bien) for (const c of p.canales) if (!this.mudos.has(c.id)) { this.mudos.add(c.id); this.alAvisar(`${c.nombre}: el carro no lo contesta.`); }
          continue;
        }
        p.bien = true; p.fallas = 0; p.abre(d, t);
      }
      if (hubo) this.alDatos();
    });
  }

  /** Cómo se le va a pedir cada canal. */
  async #planear(cs) {
    const plan = { plazas: [], arranque: [], final: [], paquetes: 0 }, pone = (c, v, t) => this.#pone(c, v, t);
    let n = 1; const plaza = (p) => { plan.plazas.push({ n: n++, ...p }); };
    const deCarro = cs.filter((c) => c.de === 'pid' || c.de === 'marca').map((c) => {
      if (c.de === 'pid') { const rx = this.obd.pids.get(c.pid) || (this.elm.bits === 29 ? '18DAF110' : '7E8'); return { c, rx, tx: rx.length === 3 ? hex(parseInt(rx, 16) - 8, 3) : `18DA${rx.slice(6)}F1`, corto: c.pid, bytes: largoDe(c.pid) }; }
      const d = destino(c.cmd); return { c, rx: d.rx, tx: d.cab, sub: d.sub, corto: c.cmd.c.startsWith('22') ? parseInt(c.cmd.c.slice(2), 16) : null };
    });
    for (const x of deCarro.filter((y) => y.sub != null)) this.alAvisar(`${x.c.nombre}: vive en una subdirección, todavía no se puede en datalog.`);
    let faltan = deCarro.filter((x) => x.sub == null);
    // Cuántos bytes trae cada dato de la marca se le pregunta al carro: la lista pública solo dice dónde están los que conoce. En un paquete,
    // un byte de más recorrería a todos los que van detrás sin que se note.
    const medidos = new Map();
    for (const x of faltan.filter((y) => y.c.de === 'marca' && y.corto != null)) { const k = `${x.tx}/${x.corto}`; if (!medidos.has(k)) medidos.set(k, await this.#mide(x)); x.bytes = medidos.get(k); }

    if (this.gm) for (const tx of ['7E0', '7E2']) {
      const mios = faltan.filter((x) => x.tx === tx && x.corto != null && x.bytes > 0 && x.bytes <= 7);
      if (!mios.length) continue;
      const { paquetes, fuera } = await this.#paquetes(tx, mios);
      if (!paquetes.length) continue;
      const suelto = tx === '7E0' ? '5E8' : '5EA';
      for (const p of paquetes) plan.arranque.push([tx, p.define]);
      // Velocidad de cada paquete según lo que trae: 04 rápido, 03 medio, 02 lento.
      for (const [que, ps] of Object.entries(paquetes.reduce((m, p) => { (m[p.ritmo] ||= []).push(p.num); return m; }, {}))) plan.arranque.push([tx, [0xaa, +que, ...ps]]);
      plan.final.push([tx, [0xaa, 0x00]]);
      plaza({ oye: suelto, canales: mios.map((x) => x.c), abre: (d, t) => { const p = paquetes.find((y) => y.num === d[0]); if (p) for (const x of p.partes) for (const y of x.quien) pone(y.c, y.c.de === 'pid' ? y.c.fn(d.slice(x.en, x.en + x.bytes)) : valorDe(y.c.senal, d.slice(x.en, x.en + x.bytes)), t); } });
      plaza({ tx, rx: hex(parseInt(tx, 16) + 8, 3), cada: 2000, q: [0x3e], canales: [], abre: () => {} }); // para que no se canse de mandar
      plan.paquetes += paquetes.length;
      faltan = faltan.filter((x) => !mios.includes(x) || fuera.includes(x));
    }

    // Lo demás se pregunta. Los de la norma van de seis en seis; los de la marca, uno por pregunta.
    const grupos = new Map();
    for (const x of faltan.filter((y) => y.c.de === 'pid')) { const k = `${x.tx}/${x.rx}/${clase(x.c.cada)}`; (grupos.get(k) || grupos.set(k, []).get(k)).push(x); }
    for (const [k, xs] of grupos) {
      const [tx, rx, cada] = k.split('/'), pids = [...new Set(xs.map((x) => x.c.pid))], por = new Map(pids.map((p) => [p, xs.filter((x) => x.c.pid === p).map((x) => x.c)]));
      const juntos = pids.filter((p) => largoDe(p)), solos = pids.filter((p) => !largoDe(p));
      for (let i = 0; i < juntos.length; i += 6) { const t = juntos.slice(i, i + 6); plaza({ tx, rx, cada: +cada, q: [1, ...t], canales: t.flatMap((p) => por.get(p)), abre: (d, h) => parteObd(d, por, (c, v) => pone(c, v, h)) }); }
      for (const p of solos) plaza({ tx, rx, cada: +cada, q: [1, p], canales: por.get(p), abre: (d, h) => { for (const c of por.get(p)) pone(c, c.fn(d.slice(2)), h); } });
    }
    const marca = new Map();
    for (const x of faltan.filter((y) => y.c.de === 'marca')) { const k = `${x.tx}/${x.c.cmd.c}`; (marca.get(k) || marca.set(k, []).get(k)).push(x); }
    // Muchas computadoras aceptan dos o tres datos en la misma pregunta. Se comprueba con el carro antes de confiar en eso.
    for (const l of await this.#juntar([...marca.values()])) {
      marca.delete(`${l[0][0].tx}/${l[0][0].c.cmd.c}`); for (const xs of l) marca.delete(`${xs[0].tx}/${xs[0].c.cmd.c}`);
      const xs = l.flat(); plaza({ tx: xs[0].tx, rx: xs[0].rx, cada: Math.min(...xs.map((x) => clase(x.c.cada))), q: [0x22, ...l.flatMap((y) => [y[0].corto >> 8, y[0].corto & 255])], canales: xs.map((x) => x.c), abre: (d, h) => { for (const [en, y] of Datalog.partes(d, l)) for (const x of y) pone(x.c, valorDe(x.c.senal, d.slice(en, en + x.bytes)), h); } });
    }
    for (const xs of marca.values()) { const q = [...xs[0].c.cmd.c.matchAll(/../g)].map((m) => parseInt(m[0], 16)); plaza({ tx: xs[0].tx, rx: xs[0].rx, cada: Math.min(...xs.map((x) => clase(x.c.cada))), q, canales: xs.map((x) => x.c), abre: (d, h) => { for (const x of xs) pone(x.c, valorDe(x.c.senal, d.slice(q.length)), h); } }); }
    if (plan.plazas.length > 72) throw new Error('Son demasiados datos para una sola corrida. Quita algunos.');
    return plan;
  }

  /** Bytes que trae un dato de la marca, medidos en el carro. 0: no lo contesta. */
  async #mide(x) {
    const r = await this.elm.pedir([0x22, x.corto >> 8, x.corto & 255], { cab: x.tx, rx: x.rx || undefined, ms: 150 }).catch((e) => { if (e.id === 'cerrado') throw e; return []; });
    const m = r.find((y) => y.bytes[0] === 0x62 && y.bytes[1] === x.corto >> 8 && y.bytes[2] === (x.corto & 255));
    return m ? m.bytes.length - 3 : 0;
  }
  /** Dónde empieza cada dato en una respuesta con varios (62, dato, bytes, dato, bytes…). Si algo no cuadra, nada. */
  static partes(d, l) {
    const r = []; let i = 1;
    for (const xs of l) { const x = xs[0]; if (d[i] !== x.corto >> 8 || d[i + 1] !== (x.corto & 255)) return []; r.push([i + 2, xs]); i += 2 + x.bytes; }
    return i === d.length ? r : [];
  }
  /** Grupos de hasta tres datos que el carro sí contesta juntos. */
  async #juntar(todos) {
    const sal = [], por = new Map();
    for (const xs of todos) if (xs[0].corto != null && xs[0].bytes > 0) { const k = `${xs[0].tx}/${clase(Math.min(...xs.map((x) => x.c.cada)))}`; (por.get(k) || por.set(k, []).get(k)).push(xs); }
    for (const l of por.values()) for (let tam = 3; tam > 1 && l.length > 1;) {
      const g = l.slice(0, tam); if (g.length < 2) break;
      const r = await this.elm.pedir([0x22, ...g.flatMap((y) => [y[0].corto >> 8, y[0].corto & 255])], { cab: g[0][0].tx, rx: g[0][0].rx || undefined, ms: 200 }).catch((e) => { if (e.id === 'cerrado') throw e; return []; });
      if (r.some((m) => m.completa && m.bytes[0] === 0x62 && Datalog.partes(m.bytes, g).length === g.length)) { sal.push(g); l.splice(0, g.length); continue; }
      if (!sal.some((y) => y[0][0].tx === g[0][0].tx)) { tam--; continue; } // esta computadora no los acepta juntos, o no tantos
      l.shift();
    }
    return sal;
  }

  /**
   * Paquetes de GM (servicios 2C y AA). Caben 8 paquetes de 7 bytes. Se arman con lo más rápido primero y se comprueba con el carro que
   * acepte cada uno; el dato que no acepte se pide por separado, sin perder los demás.
   */
  async #paquetes(tx, xs) {
    const quienes = new Map(); // un mismo dato puede alimentar varios canales
    for (const x of xs) { const q = quienes.get(x.corto); if (q) { q.quien.push(x); q.bytes = Math.max(q.bytes, x.bytes); q.cada = Math.min(q.cada, x.c.cada); } else quienes.set(x.corto, { corto: x.corto, bytes: x.bytes, cada: x.c.cada, quien: [x] }); }
    const define = async (num, l) => { const q = [0x2c, num, ...l.flatMap((y) => [y.corto >> 8, y.corto & 255])]; const r = await this.elm.pedir(q, { cab: tx, rx: hex(parseInt(tx, 16) + 8, 3), ms: 200 }).catch((e) => { if (e.id === 'cerrado') throw e; return []; }); return { q, ok: r.some((m) => m.bytes[0] === 0x6c && m.bytes[1] === num), sinServicio: !r.length || r.some((m) => m.bytes[0] === 0x7f && m.bytes[2] === 0x11) }; };
    const ritmo = (ms) => (ms <= 50 ? 4 : ms <= 600 ? 3 : 2);
    let l = [...quienes.values()].sort((a, b) => ritmo(b.cada) - ritmo(a.cada) || b.bytes - a.bytes);
    const primera = await define(0xfe, [l[0]]);
    if (!primera.ok && primera.sinServicio) return { paquetes: [], fuera: xs }; // esta computadora no conoce el modo rápido
    for (let intento = 0; intento < 2; intento++) {
      const cajas = [];
      for (const y of l) { const c = cajas.find((k) => k.ritmo === ritmo(y.cada) && k.usa + y.bytes <= 7) || (cajas.length < 8 ? (cajas.push({ ritmo: ritmo(y.cada), usa: 0, l: [] }), cajas.at(-1)) : cajas.find((k) => k.usa + y.bytes <= 7)); if (c) { c.l.push(y); c.usa += y.bytes; } }
      const listos = []; let malos = [];
      for (const [i, c] of cajas.entries()) {
        const num = 0xfe - i, r = await define(num, c.l);
        if (r.ok) { let en = 1; listos.push({ num, ritmo: c.ritmo, define: r.q, partes: c.l.map((y) => { const p = { ...y, en }; en += y.bytes; return p; }) }); continue; }
        for (const y of c.l) if (!(await define(num, [y])).ok) malos.push(y);
      }
      if (!malos.length || intento) { const dentro = new Set(listos.flatMap((p) => p.partes.flatMap((y) => y.quien))); return { paquetes: listos, fuera: xs.filter((x) => !dentro.has(x)) }; }
      l = l.filter((y) => !malos.includes(y));
      if (!l.length) return { paquetes: [], fuera: xs };
    }
  }

  // ── Con cualquier otro escáner ────────────────────────────────────────
  #normal(cs) {
    const { elm, obd } = this, agenda = new Agenda(), t0 = performance.now(); let sigue = true;
    const pids = new Set(cs.filter((c) => c.de === 'pid').map((c) => c.pid)), por = new Map([...pids].map((p) => [p, cs.filter((c) => c.pid === p)]));
    const fuentes = new Map(), quien = new Map();
    for (const c of cs.filter((x) => x.de === 'marca')) { fuentes.set(c.cmd, Math.max(150, c.cada)); (quien.get(c.cmd) || quien.set(c.cmd, []).get(c.cmd)).push(c); }
    const fin = (async () => {
      while (sigue && !elm.cerrado) {
        const que = agenda.siguiente(pids, fuentes, { juntos: !elm.esCan || obd.multi === false ? 1 : elm.juntos, cuadro: !elm.fuerte, ecuDe: (p) => obd.pids.get(p), solo: (p) => obd.sueltos.has(p) }, performance.now());
        if (!que) break;
        try {
          if (que.fuente) {
            const c = que.fuente, d = destino(c), q = [...c.c.matchAll(/../g)].map((m) => parseInt(m[0], 16));
            const r = await elm.pedir(q, { cab: d.cab, rx: d.rx || undefined, sub: d.sub, ms: 120 }).catch((e) => { if (e.id === 'cerrado') throw e; return []; });
            const m = r.find((x) => x.bytes[0] === q[0] + 0x40), t = (performance.now() - t0) / 1000;
            if (m) for (const x of quien.get(c)) this.#pone(x, valorDe(x.senal, m.bytes.slice(q.length)), t); else fuentes.set(c, Math.min(20000, fuentes.get(c) * 2));
          } else {
            const m = await obd.leer(que.pids), t = (performance.now() - t0) / 1000;
            for (const [p, b] of m) for (const c of por.get(p) || []) this.#pone(c, b.length >= PIDS[p][0] ? c.fn(b) : null, t);
            if (!m.size) await new Promise((r) => setTimeout(r, 20));
          }
          this.alDatos();
        } catch (e) { if (e.id === 'cerrado' || elm.cerrado) { this.corriendo = false; this.soltar?.(); this.alCerrar(); return; } await new Promise((r) => setTimeout(r, 50)); }
      }
    })();
    return async () => { sigue = false; await fin; };
  }
}
export { Obd };
