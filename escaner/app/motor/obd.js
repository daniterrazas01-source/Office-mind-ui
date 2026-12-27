// Servicios OBD2 genéricos: lo que cualquier carro 1996+ entrega.
import { PIDS, largoDe, monitores, COMBUSTIBLE, NORMA, LAZO } from './pids.js';
import { aCodigo } from './dtc.js';
import { aTexto, aHex, hex } from './isotp.js';
import { ErrorElm } from './elm.js';

// En datos en vivo cualquier tropiezo del bus es un hueco, no un error.
const callar = (e) => { if (e.id === 'cerrado') throw e; };
// Un silencio en una lectura no debe tumbar a las demás: si el adaptador de veras murió, el conductor cierra el enlace.
const vacio = (e) => { if (['sin-datos', 'no-entiende', 'can', 'bus', 'buffer', 'tiempo', 'muy-largo'].includes(e.id)) return []; throw e; };

export class Obd {
  constructor(elm) {
    this.elm = elm; this.pids = new Map(); this.multi = undefined; this.directo = elm.directo === false ? false : undefined; this.contar = elm.perfil.contar === false ? false : undefined;
    // Preguntas que dejaron mudo al adaptador en esta conexión: no se repiten.
    this.sueltos = new Set();   // datos que se piden solos, sin juntarlos con otro
    this.sinDigito = new Set(); // datos que se piden sin decir cuántas respuestas esperar
    this.malos = new Set();     // datos que ni solos: ya no se piden
    this.paresMalos = 0;
    this.buenas = new Set(); this.fallas = new Map(); // preguntas que ya contestó, y cuántas veces seguidas ha fallado cada una
  }

  /** Qué PID responde cada computadora. */
  async soportados() {
    const total = new Map();
    for (let base = 0; base <= 0xc0; base += 0x20) {
      const r = await this.elm.pedir([1, base], { ms: 250 }).catch(vacio);
      let sigue = false;
      for (const m of r) {
        if (m.bytes[0] !== 0x41 || m.bytes[1] !== base) continue;
        const b = m.bytes.slice(2, 6);
        const de = total.get(m.ecu) || total.set(m.ecu, new Set()).get(m.ecu);
        for (let i = 0; i < 32; i++) if ((b[i >> 3] >> (7 - (i & 7))) & 1) { const p = base + i + 1; if (p % 0x20 === 0) sigue = true; de.add(p); }
      }
      if (!sigue) break;
    }
    this.porEcu = total;
    // Cada PID se le pide a la computadora principal que lo tenga (la del motor primero).
    this.pids = new Map();
    for (const ecu of [...total.keys()].sort()) for (const p of total.get(ecu)) if (!this.pids.has(p)) this.pids.set(p, ecu);
    return this.pids;
  }

  /**
   * Lee varios PID. Devuelve Map pid → bytes.
   * Le habla directo a la computadora que tiene cada dato: si contestan dos a la vez, los clones se ahogan.
   * Junta los que el adaptador aguanta (Elm.juntos): 6 en un STN, 2 en un clon.
   */
  async leer(lista) {
    const sal = new Map();
    lista = lista.filter((p) => !this.malos.has(p));
    if (!this.elm.esCan) { for (const p of lista) await this.#uno(p, sal); return sal; }
    const por = new Map();
    for (const p of lista) { const e = (this.directo !== false && this.pids.get(p)) || ''; (por.get(e) || por.set(e, []).get(e)).push(p); }
    for (const [ecu, ps] of por) for (const t of this.#tandas(ps)) await this.#tanda(ecu, t, sal);
    return sal;
  }
  #tandas(ps) {
    const tope = this.multi === false ? 1 : this.elm.juntos;
    const r = [];
    let act = [], n = 0;
    for (const p of [...ps].sort((a, b) => (largoDe(a) ?? 9) - (largoDe(b) ?? 9))) {
      const l = largoDe(p);
      if (!l || tope === 1 || this.sueltos.has(p)) { r.push([p]); continue; }
      if (act.length && (act.length >= tope || (!this.elm.fuerte && n + 1 + l > 6))) { r.push(act); act = []; n = 0; }
      act.push(p); n += 1 + l;
    }
    if (act.length) r.push(act);
    return r;
  }
  async #tanda(ecu, tanda, sal) {
    const cab = ecu ? (ecu.length === 3 ? hex(parseInt(ecu, 16) - 8, 3) : `18DA${ecu.slice(6)}F1`) : null;
    if (!cab && tanda.length === 1) return this.#uno(tanda[0], sal);
    // Si la respuesta cabe en un cuadro se le dice que espere solo una: contesta al instante en vez de agotar el tiempo.
    const uno = 1 + tanda.reduce((a, p) => a + 1 + (largoDe(p) ?? 9), 0) <= 7;
    const digito = uno && !!cab && this.contar !== false && !tanda.some((p) => this.sinDigito.has(p));
    const antes = sal.size;
    try {
      for (const m of await this.elm.pedir([1, ...tanda], { ms: 120, tope: 1000, vivo: true, cab, cuantas: digito ? 1 : 0 })) if (m.bytes[0] === 0x41 && m.completa) this.#repartir(m.bytes.slice(1), sal, tanda);
    } catch (e) { if (e.id === 'tiempo') { this.#mudo(tanda, digito); return; } callar(e); }
    const n = sal.size - antes;
    if (n) { const k = tanda.join(); this.buenas.add(k); this.fallas.delete(k); }
    if (n && cab) this.directo = true;
    if (tanda.length > 1) {
      if (n === tanda.length) { this.multi = true; return; }
      if (n || this.multi === undefined) { if (this.multi === undefined) this.multi = false; for (const p of tanda) if (!sal.has(p)) await this.#tanda(ecu, [p], sal); }
      return;
    }
    // Algunos carros solo aceptan la pregunta general.
    if (!n && cab && this.directo === undefined) { await this.#uno(tanda[0], sal); if (sal.size > antes) this.directo = false; }
  }
  /** Se quedó mudo con esta pregunta. Se aprende y se sigue con lo demás: repetirla lo termina tirando. */
  #mudo(tanda, digito) {
    // Si a esta misma pregunta ya había contestado, fue un tropiezo del Bluetooth: solo cuenta si se repite.
    const k = tanda.join(), n = (this.fallas.get(k) || 0) + 1;
    this.fallas.set(k, n);
    if (this.buenas.has(k) && n < 3) return;
    if (tanda.length > 2) this.elm.descartar('trio');
    else if (tanda.length === 2) { tanda.forEach((p) => this.sueltos.add(p)); if (++this.paresMalos >= 3) this.elm.descartar('par'); } else if (digito) this.sinDigito.add(tanda[0]);
    else this.malos.add(tanda[0]);
  }
  #repartir(b, sal, pedidos) {
    let hay = false;
    for (let i = 0; i < b.length;) {
      const p = b[i], n = largoDe(p);
      if (!pedidos.includes(p) || !n || i + n >= b.length + 0 && i + 1 + n > b.length) break;
      if (!sal.has(p)) sal.set(p, b.slice(i + 1, i + 1 + n));
      hay = true; i += 1 + n;
    }
    return hay;
  }
  async #uno(p, sal) {
    const cabe = this.elm.esCan ? this.contar !== false && (largoDe(p) ?? 9) <= 5 : (largoDe(p) ?? 9) <= 4;
    const n = cabe && !this.sinDigito.has(p) && this.pids.size ? [...(this.porEcu?.values() || [])].filter((s) => s.has(p)).length || 1 : 0;
    try {
      for (const m of await this.elm.pedir([1, p], { ms: 100, tope: this.elm.esCan ? 1500 : undefined, cuantas: n }))
        if (m.bytes[0] === 0x41 && m.bytes[1] === p && !sal.has(p)) { sal.set(p, m.bytes.slice(2)); this.buenas.add(String(p)); this.fallas.delete(String(p)); }
    } catch (e) { if (e.id === 'tiempo' && this.elm.esCan) this.#mudo([p], n > 0); else callar(e); }
  }

  /** Señales listas para pantalla: { id: valor }. */
  static valores(mapa) {
    const r = {};
    for (const [p, b] of mapa) { const d = PIDS[p]; if (!d || b.length < d[0]) continue; for (const [id, , , , , fn] of d.slice(1)) { const v = fn(b); if (v != null && Number.isFinite(v)) r[id] = v; } }
    return r;
  }

  async codigos() {
    const pedir = async (s) => {
      const r = await this.elm.pedir([s], { ms: 400 }).catch(vacio);
      // En CAN toda computadora contesta aunque no tenga códigos. Silencio no es lo mismo que "sin fallas".
      if (s === 3 && this.elm.esCan && !r.some((m) => m.bytes[0] === 0x43)) throw new ErrorElm('sin-datos', 'La computadora del motor no contestó la lectura de códigos. Pon la llave en ON e intenta de nuevo.');
      const lista = [];
      for (const m of r) {
        if (m.bytes[0] !== s + 0x40) continue;
        const b = this.elm.esCan ? m.bytes.slice(2) : m.bytes.slice(1);
        for (let i = 0; i + 1 < b.length; i += 2) if (b[i] || b[i + 1]) { const c = aCodigo(b[i], b[i + 1]); if (!lista.some((x) => x.codigo === c && x.ecu === m.ecu)) lista.push({ codigo: c, ecu: m.ecu }); }
      }
      return lista;
    };
    const guardados = await pedir(0x03), pendientes = await pedir(0x07), permanentes = this.elm.esCan ? await pedir(0x0a) : [];
    return { guardados, pendientes, permanentes };
  }

  /** Borra códigos genéricos. Requiere confirmación previa del usuario. */
  async borrar() {
    const r = await this.elm.pedir([0x04], { ms: 1000, permisoBorrar: true });
    const no = r.find((m) => m.bytes[0] === 0x7f);
    if (no && !r.some((m) => m.bytes[0] === 0x44)) throw new ErrorElm('rechazo', no.bytes[2] === 0x22 ? 'La computadora no aceptó. Pon la llave en ON con el motor apagado e intenta de nuevo.' : 'La computadora no aceptó borrar los códigos.');
    return true;
  }

  async monitores() {
    for (const m of await this.elm.pedir([1, 1], { ms: 200 }).catch(vacio)) if (m.bytes[0] === 0x41 && m.bytes.length >= 6) return monitores(m.bytes.slice(2));
    return null;
  }

  /** Foto de los sensores en el momento de la falla. */
  async cuadroCongelado() {
    const b0 = (await this.elm.pedir([2, 2, 0], { ms: 250 }).catch(vacio)).find((m) => m.bytes[0] === 0x42);
    if (!b0 || (!b0.bytes[3] && !b0.bytes[4])) return null;
    const codigo = aCodigo(b0.bytes[3], b0.bytes[4]);
    const mapa = new Map();
    for (const p of [0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f, 0x10, 0x11, 0x1f, 0x2f, 0x33, 0x42]) {
      if (this.pids.size && !this.pids.has(p)) continue;
      for (const m of await this.elm.pedir([2, p, 0], { ms: 150 }).catch(vacio)) if (m.bytes[0] === 0x42 && m.bytes[1] === p) mapa.set(p, m.bytes.slice(3));
    }
    const lazo = mapa.get(3)?.[0];
    return { codigo, valores: Obd.valores(mapa), lazo: LAZO[lazo] || null };
  }

  async #nueve(pid) {
    const r = await this.elm.pedir([9, pid], { ms: 500 }).catch(vacio);
    if (this.elm.esCan) return r.filter((m) => m.bytes[0] === 0x49 && m.bytes[1] === pid).map((m) => ({ ecu: m.ecu, n: m.bytes[2], b: m.bytes.slice(3) }));
    // Protocolos viejos: vienen en pedazos numerados.
    const por = new Map();
    for (const m of r) if (m.bytes[0] === 0x49 && m.bytes[1] === pid) (por.get(m.ecu) || por.set(m.ecu, []).get(m.ecu)).push([m.bytes[2], m.bytes.slice(3)]);
    return [...por].map(([ecu, l]) => ({ ecu, n: 1, b: l.sort((a, b) => a[0] - b[0]).flatMap((x) => x[1]) }));
  }
  async vin() {
    for (const x of await this.#nueve(2)) { const t = aTexto(x.b).replace(/[^A-Z0-9]/gi, ''); if (t.length >= 17) return t.slice(-17).toUpperCase(); }
    if (this.elm.esClase2) return this.vinClase2();
    // Varios carros no lo dan por modo 09 pero sí por UDS.
    if (this.elm.esCan) for (const cab of this.elm.bits === 11 ? ['7E0'] : ['18DA10F1']) {
      const r = await this.elm.pedir('22F190', { cab, ms: 400 }).catch(vacio);
      for (const m of r) if (m.bytes[0] === 0x62) { const t = aTexto(m.bytes.slice(3)); if (t.length >= 17) return t.slice(-17).toUpperCase(); }
    }
    return null;
  }
  /** GM antes de CAN: cada módulo guarda el VIN en tres bloques; el primero empieza con un cero de relleno. */
  async vinClase2(dir = '10') {
    let t = '';
    for (const n of [1, 2, 3]) {
      const m = (await this.elm.pedir([0x3c, n], { cab: `6C${dir}F1`, rx: dir, ms: 200 }).catch(vacio)).find((x) => x.bytes[0] === 0x7c && x.bytes[1] === n);
      if (!m) return null;
      t += aTexto(m.bytes.slice(2));
    }
    return /^[A-HJ-NPR-Z0-9]{17}$/.test(t) ? t : null;
  }
  async informacion() {
    const cal = (await this.#nueve(4)).map((x) => { const l = []; for (let i = 0; i < x.b.length; i += 16) { const t = aTexto(x.b.slice(i, i + 16)); if (t) l.push(t); } return { ecu: x.ecu, ids: l }; });
    const cvn = (await this.#nueve(6)).map((x) => { const l = []; for (let i = 0; i + 3 < x.b.length; i += 4) l.push(aHex(x.b.slice(i, i + 4))); return { ecu: x.ecu, ids: l }; });
    const nombre = (await this.#nueve(0x0a)).map((x) => ({ ecu: x.ecu, nombre: aTexto(x.b) }));
    const m = await this.leer([0x1c, 0x51].filter((p) => this.pids.has(p)));
    const uso = await this.#nueve(8);
    return { cal, cvn, nombre, norma: NORMA[m.get(0x1c)?.[0]] || null, combustible: COMBUSTIBLE[m.get(0x51)?.[0]] || null, uso: uso[0] ? this.#uso(uso[0].b) : [] };
  }
  #uso(b) {
    const NOM = ['Ciclos de manejo con condiciones OBD', 'Encendidos', 'Catalizador, banco 1', null, 'Catalizador, banco 2', null, 'Sensor de oxígeno, banco 1', null, 'Sensor de oxígeno, banco 2', null, 'EGR o VVT', null, 'Aire secundario', null, 'EVAP', null, 'Sensor de oxígeno trasero, banco 1', null, 'Sensor de oxígeno trasero, banco 2', null];
    const v = []; for (let i = 0; i + 1 < b.length; i += 2) v.push(b[i] * 256 + b[i + 1]);
    const r = [];
    for (let i = 0; i < Math.min(v.length, NOM.length); i++) { if (i < 2) r.push({ nombre: NOM[i], veces: v[i] }); else if (i % 2 === 0 && (v[i] || v[i + 1])) r.push({ nombre: NOM[i], veces: v[i], posibles: v[i + 1] }); }
    return r;
  }

  /** Modo 06: resultados de las pruebas internas, con sus límites. Incluye fallas de encendido por cilindro. */
  async pruebas() {
    if (!this.elm.esCan) return [];
    const ids = [];
    for (let base = 0; base <= 0xe0; base += 0x20) {
      const r = (await this.elm.pedir([6, base], { ms: 300 }).catch(vacio)).find((m) => m.bytes[0] === 0x46);
      if (!r) break;
      let sigue = false;
      for (let i = 0; i < 32; i++) if ((r.bytes[2 + (i >> 3)] >> (7 - (i & 7))) & 1) { const id = base + i + 1; if (id % 0x20 === 0) sigue = true; else ids.push(id); }
      if (!sigue) break;
    }
    const sal = [];
    for (const id of ids) for (const m of await this.elm.pedir([6, id], { ms: 300 }).catch(vacio)) if (m.bytes[0] === 0x46) sal.push(...leerPruebas(m.bytes.slice(1)));
    return sal;
  }
}

// Unidades y escalas del modo 06 (SAE J1979, apéndice E): las más usadas.
const ESC = {
  0x01: [1, 0, ''], 0x02: [0.1, 0, ''], 0x03: [0.01, 0, ''], 0x04: [0.001, 0, ''], 0x05: [0.0000305, 0, 'λ'], 0x06: [0.000305, 0, ''], 0x07: [0.25, 0, 'rpm'], 0x08: [0.01, 0, 'km/h'], 0x09: [1, 0, 'km/h'], 0x0a: [0.122, 0, 'mV'], 0x0b: [0.001, 0, 'V'], 0x0c: [0.01, 0, 'V'], 0x0d: [0.00390625, 0, 'mA'], 0x0e: [0.001, 0, 'A'], 0x0f: [0.01, 0, 'A'], 0x10: [1, 0, 'ms'], 0x11: [100, 0, 'ms'], 0x12: [1, 0, 's'], 0x13: [1, 0, 'mΩ'], 0x14: [1, 0, 'Ω'], 0x15: [1, 0, 'kΩ'], 0x16: [0.1, -40, '°C'], 0x17: [0.01, 0, 'kPa'], 0x18: [0.0117, 0, 'kPa'], 0x19: [0.079, 0, 'kPa'], 0x1a: [1, 0, 'kPa'], 0x1b: [10, 0, 'kPa'], 0x1c: [0.01, 0, '°'], 0x1d: [0.5, 0, '°'], 0x1e: [0.0000305, 0, 'λ'], 0x1f: [0.05, 0, ''], 0x20: [0.0039062, 0, ''], 0x21: [1, 0, 'mHz'], 0x22: [1, 0, 'Hz'], 0x23: [1, 0, 'kHz'], 0x24: [1, 0, ''], 0x25: [1, 0, 'km'], 0x26: [0.1, 0, 'mV/ms'], 0x27: [0.01, 0, 'g/s'], 0x28: [1, 0, 'g/s'], 0x29: [0.25, 0, 'Pa/s'], 0x2a: [0.001, 0, 'kg/h'], 0x2b: [1, 0, ''], 0x2c: [0.01, 0, 'g/cil'], 0x2d: [0.01, 0, 'mg/ciclo'], 0x2e: [1, 0, ''], 0x2f: [0.01, 0, '%'], 0x30: [0.001526, 0, '%'], 0x31: [0.001, 0, 'L'], 0x39: [0.01, -327.68, '%'],
  0x81: [1, 0, ''], 0x82: [0.1, 0, ''], 0x83: [0.01, 0, ''], 0x84: [0.001, 0, ''], 0x85: [0.0000305, 0, ''], 0x86: [0.000305, 0, ''], 0x8a: [0.122, 0, 'mV'], 0x8b: [0.001, 0, 'V'], 0x8c: [0.01, 0, 'V'], 0x8d: [0.00390625, 0, 'mA'], 0x8e: [0.001, 0, 'A'], 0x90: [1, 0, 'ms'], 0x96: [0.1, 0, '°C'], 0x9c: [0.01, 0, '°'], 0x9d: [0.5, 0, '°'], 0xa8: [1, 0, 'g/s'], 0xa9: [0.25, 0, 'Pa/s'], 0xaf: [0.01, 0, '%'], 0xb0: [0.003052, 0, '%'], 0xb1: [2, 0, 'mV/s'], 0xfd: [0.001, 0, 'kPa'], 0xfe: [0.25, 0, 'Pa'],
};
export function nombreMonitor(id) {
  const bs = (base, txt) => `${txt}, banco ${((id - base) >> 2) + 1} sensor ${((id - base) & 3) + 1}`;
  if (id >= 0x01 && id <= 0x10) return bs(1, 'Sensor de oxígeno');
  if (id >= 0x21 && id <= 0x24) return `Catalizador, banco ${id - 0x20}`;
  if (id >= 0x31 && id <= 0x34) return `EGR, banco ${id - 0x30}`;
  if (id >= 0x35 && id <= 0x38) return `Levas variables (VVT), banco ${id - 0x34}`;
  if (id === 0x39) return 'EVAP: tapón de gasolina'; if (id === 0x3a) return 'EVAP: fuga de 0.090"'; if (id === 0x3b) return 'EVAP: fuga de 0.040"'; if (id === 0x3c) return 'EVAP: fuga de 0.020"'; if (id === 0x3d) return 'EVAP: flujo de purga';
  if (id >= 0x41 && id <= 0x50) return bs(0x41, 'Calefactor del sensor de oxígeno');
  if (id >= 0x61 && id <= 0x64) return `Catalizador calentado, banco ${id - 0x60}`;
  if (id >= 0x71 && id <= 0x74) return `Aire secundario ${id - 0x70}`;
  if (id >= 0x81 && id <= 0x84) return `Sistema de combustible, banco ${id - 0x80}`;
  if (id === 0x85 || id === 0x86) return `Control de turbo, banco ${id - 0x84}`;
  if (id >= 0x90 && id <= 0x91) return `Trampa de NOx, banco ${id - 0x8f}`;
  if (id === 0xa1) return 'Fallas de encendido, total';
  if (id >= 0xa2 && id <= 0xad) return `Fallas de encendido, cilindro ${id - 0xa1}`;
  if (id >= 0xb2 && id <= 0xb3) return `Filtro de partículas, banco ${id - 0xb1}`;
  return `Prueba propia de la marca ${hex(id)}`;
}
const NOMBRE_TID = { 1: 'Voltaje de rica a pobre', 2: 'Voltaje de pobre a rica', 3: 'Voltaje bajo de cambio', 4: 'Voltaje alto de cambio', 5: 'Tiempo de rica a pobre', 6: 'Tiempo de pobre a rica', 7: 'Voltaje mínimo', 8: 'Voltaje máximo', 9: 'Tiempo entre cambios', 0x0a: 'Periodo del sensor', 0x0b: 'Promedio de los últimos 10 viajes', 0x0c: 'Conteo del viaje actual o último' };
export function leerPruebas(b) {
  const r = [];
  for (let i = 0; i + 8 < b.length; i += 9) {
    const [id, tid, u] = [b[i], b[i + 1], b[i + 2]];
    const [k, a, un] = ESC[u] || [1, 0, ''];
    const n = (j) => { let v = b[j] * 256 + b[j + 1]; if (u >= 0x80 && v > 32767) v -= 65536; return +(v * k + a).toFixed(4); };
    const x = { id, tid, monitor: nombreMonitor(id), prueba: NOMBRE_TID[tid] || `Prueba ${hex(tid)}`, valor: n(i + 3), min: n(i + 5), max: n(i + 7), unidad: un, cilindro: id >= 0xa2 && id <= 0xad ? id - 0xa1 : null };
    x.paso = x.valor >= x.min && x.valor <= x.max;
    r.push(x);
  }
  return r;
}
