// Carros de mentira detrás de un ELM327 de mentira. Sirve para las pruebas y para el modo demostración.
// Imita el formato real: encabezados, ISO-TP con control de flujo, silencios, y los defectos de los clones.
import { hex, aBytes, aHex } from './isotp.js';

const txt = (s) => [...s].map((c) => c.charCodeAt(0));
const cod = (c) => { const n = parseInt(c.slice(1), 16); return [('PCBU'.indexOf(c[0]) << 6) | (n >> 8), n & 255]; };

// ── Vida del motor: un ciclo de manejo que se repite ──────────────────
function motor(t, falla) {
  const c = t % 90;
  const curva = [[0, 0], [8, 0], [18, 48], [30, 62], [40, 60], [48, 20], [54, 0], [60, 0], [70, 75], [80, 82], [88, 0], [90, 0]];
  let i = 0; while (curva[i + 1][0] <= c) i++;
  const [a, b] = [curva[i], curva[i + 1]];
  const v = a[1] + (b[1] - a[1]) * ((c - a[0]) / (b[0] - a[0]));
  const ac = (b[1] - a[1]) / (b[0] - a[0]);
  const marcha = v < 1 ? 0 : v < 18 ? 1 : v < 35 ? 2 : v < 52 ? 3 : v < 70 ? 4 : 5;
  const rpm = v < 1 ? 760 + 14 * Math.sin(t * 5) : Math.max(1100, v * [0, 125, 78, 54, 40, 32][marcha] + ac * 60);
  const tps = Math.max(12, Math.min(88, 14 + ac * 8 + v * 0.12));
  const map = Math.max(24, Math.min(98, 32 + (tps - 12) * 1.1));
  const maf = rpm * map * 0.0000325 * 1.9 + 0.8;
  return { v, rpm, tps, map, maf, ect: Math.min(91, 58 + t * 0.35) + Math.sin(t / 9), carga: Math.min(96, map * 0.9), avance: 10 + rpm / 260 - map / 14, volt: 14.1 + 0.08 * Math.sin(t), ltft: falla === 'pobre' ? 17.2 : 2.3, stft: (falla === 'pobre' ? 7 : 0) + 3 * Math.sin(t * 1.7), o2: 0.45 + 0.38 * Math.sin(t * 4), o2b: falla === 'cat' ? 0.45 + 0.33 * Math.sin(t * 4 - 0.6) : 0.68 + 0.02 * Math.sin(t / 3), nivel: 62 - t / 400 };
}
const b16 = (n) => { n = Math.max(0, Math.min(65535, Math.round(n))); return [n >> 8, n & 255]; };
const b8 = (n) => [Math.max(0, Math.min(255, Math.round(n)))];
function pid(p, m, car) {
  switch (p) {
    case 0x01: return [((car.mil ? 128 : 0) | car.codigos.length), 0x07, 0x65, car.borrado ? 0x65 : 0x04];
    case 0x03: return [2, 0]; case 0x04: return b8(m.carga * 2.55); case 0x05: return b8(m.ect + 40);
    case 0x06: return b8((m.stft + 100) * 1.28); case 0x07: return b8((m.ltft + 100) * 1.28); case 0x0b: return b8(m.map);
    case 0x0c: return b16(m.rpm * 4); case 0x0d: return b8(m.v); case 0x0e: return b8((m.avance + 64) * 2); case 0x0f: return b8(34 + 40);
    case 0x10: return b16(m.maf * 100); case 0x11: return b8(m.tps * 2.55); case 0x13: return [3];
    case 0x14: return [...b8(m.o2 * 200), ...b8((m.stft + 100) * 1.28)]; case 0x15: return [...b8(m.o2b * 200), 255];
    case 0x1c: return [1]; case 0x1f: return b16(m.t); case 0x21: return b16(car.mil ? 214 : 0); case 0x2c: return b8(0); case 0x2e: return b8(40 + 30 * Math.sin(m.t / 7)); case 0x2f: return b8(m.nivel * 2.55);
    case 0x30: return [38]; case 0x31: return b16(1820); case 0x33: return [84]; case 0x3c: return b16((540 + 60 * Math.sin(m.t / 20) + 40) * 10);
    case 0x42: return b16(m.volt * 1000); case 0x43: return b16(m.carga * 2.55 * 0.8); case 0x44: return b16(32768); case 0x45: return b8((m.tps - 10) * 2.55); case 0x46: return b8(27 + 40);
    case 0x49: return b8(m.tps * 1.4); case 0x4c: return b8(m.tps * 2.55); case 0x51: return [1]; case 0x5c: return b8(Math.min(96, m.ect + 3) + 40); case 0x5e: return b16((m.maf * 3600 / (14.7 * 745)) * 20);
    default: return null;
  }
}
const mascara = (lista, base) => { const b = [0, 0, 0, 0]; for (const p of lista) { const i = p - base - 1; if (i >= 0 && i < 32) b[i >> 3] |= 1 << (7 - (i & 7)); } if (lista.some((p) => p > base + 0x20)) b[3] |= 1; return b; };
const PIDS_CARRO = [0x01, 0x03, 0x04, 0x05, 0x06, 0x07, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f, 0x10, 0x11, 0x13, 0x14, 0x15, 0x1c, 0x1f, 0x21, 0x2c, 0x2e, 0x2f, 0x30, 0x31, 0x33, 0x3c, 0x42, 0x43, 0x44, 0x45, 0x46, 0x49, 0x4c, 0x51, 0x5c, 0x5e];

const copiar = (x) => (Array.isArray(x) ? x.map(copiar) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, copiar(v)])) : x);

export class Carro {
  constructor(def) {
    Object.assign(this, { bits: 11, codigos: [], pendientes: [], permanentes: [], mil: false }, copiar(def));
    this.ahora = () => Date.now(); this.t0 = this.ahora() - 95000; this.velocidad = 1;
  }
  estado() { const t = ((this.ahora() - this.t0) / 1000) * this.velocidad; return { ...motor(t, this.falla), t }; }

  /** Computadora del motor: modos OBD2. */
  obd(b) {
    const m = this.estado();
    if (b[0] === 1) {
      const r = [];
      for (const p of b.slice(1)) {
        if (p % 0x20 === 0) { const x = mascara(PIDS_CARRO, p); if (p > 0x40 || !x.some(Boolean)) continue; r.push(p, ...x); } else if (PIDS_CARRO.includes(p)) { const x = pid(p, m, this); if (x) r.push(p, ...x); }
      }
      return r.length ? [0x41, ...r] : null;
    }
    if (b[0] === 2) {
      if (!this.codigos.length) return b[1] === 2 ? [0x42, 2, 0, 0, 0] : null;
      if (b[1] === 2) return [0x42, 2, 0, ...cod(this.codigos[0])];
      const f = { ...motor(26, this.falla), t: 900 }, x = PIDS_CARRO.includes(b[1]) && pid(b[1], f, this);
      return x ? [0x42, b[1], 0, ...x] : null;
    }
    const lista = { 3: this.codigos, 7: this.pendientes, 0x0a: this.permanentes }[b[0]];
    if (lista) return [b[0] + 0x40, ...(this.viejo ? [] : [lista.length]), ...lista.flatMap(cod)];
    if (b[0] === 4) { this.codigos = []; this.pendientes = []; this.mil = false; this.borrado = true; return [0x44]; }
    if (b[0] === 6 && !this.viejo) {
      const IDS = [0x01, 0x02, 0x21, 0x3b, 0x3c, 0xa1, 0xa2, 0xa3, 0xa4, 0xa5];
      if (b[1] % 0x20 === 0) { const x = mascara(IDS, b[1]); return x.some(Boolean) ? [0x46, b[1], ...x] : null; }
      const f = this.falla;
      const D = { 0x01: [[1, 5, 0x10, 62, 0, 150], [1, 6, 0x10, 58, 0, 150]], 0x02: [[2, 7, 0x0b, f === 'cat' ? 120 : 610, 0, 1275]], 0x21: [[0x21, 0x81, 0x20, f === 'cat' ? 231 : 38, 0, 160]], 0x3b: [[0x3b, 0x81, 0xfe, f === 'evap' ? 940 : 120, 0, 500]], 0x3c: [[0x3c, 0x81, 0xfe, 90, 0, 400]], 0xa1: [[0xa1, 0x0b, 0x24, f === 'bujia' ? 96 : 0, 0, 65535]] };
      const cil = b[1] - 0xa1, n = f === 'bujia' && cil === 3 ? 94 : 0;
      const d = D[b[1]] || (cil >= 1 && cil <= 4 ? [[b[1], 0x0b, 0x24, n, 0, 65535], [b[1], 0x0c, 0x24, Math.round(n / 3), 0, 65535]] : null);
      return d ? [0x46, ...d.flatMap(([a, t, u, v, i, x]) => [a, t, u, ...b16(v), ...b16(i), ...b16(x)])] : null;
    }
    if (b[0] === 9) {
      if (b[1] === 0) return [0x49, 0, 0x55, 0x40, 0, 0];
      if (b[1] === 2) return this.sinVin ? null : [0x49, 2, 1, ...txt(this.vin)];
      if (b[1] === 4) return [0x49, 4, 1, ...txt(this.cal.padEnd(16, '\0'))];
      if (b[1] === 6) return [0x49, 6, 1, 0x3f, 0xa1, 0x7c, 0x09];
      if (b[1] === 0x0a) return [0x49, 0x0a, 1, ...txt('ECM\0-EngineControl\0\0')];
      if (b[1] === 8) return [0x49, 8, 16, ...[812, 1640, 402, 610, 0, 0, 388, 610, 0, 0, 295, 610, 0, 0, 121, 390].flatMap(b16)];
    }
    return null;
  }

  /** La computadora de la transmisión también contesta OBD2 y repite algunos datos del motor. */
  caja(b) {
    const m = this.estado(), P = [0x01, 0x04, 0x05, 0x0c, 0x0d, 0x11, 0x1c, 0x1f, 0x21, 0x2f, 0x42], r = [];
    for (const p of b.slice(1)) { if (p % 0x20 === 0) { const x = mascara(P, p); if (p <= 0x40 && x.some(Boolean)) r.push(p, ...x); } else if (P.includes(p)) r.push(p, ...pid(p, m, this)); }
    return r.length ? [0x41, ...r] : null;
  }

  /** Un módulo de GM en la red vieja (Clase 2, J1850 VPW). Cada elemento es un mensaje. */
  clase2(mod, b) {
    const dtc = mod.dtc || [], no = (n) => [[0x7f, ...b, n]];
    if (mod.cab === '6C10F1' && b[0] <= 0x0a && b[0] !== 4) { const r = this.obd(b); return r ? [r] : []; }
    if (b[0] === 0x19 && b.length === 4) return mod.mudo19 ? no(0x11) : [...dtc.map(([c, , st = 0x12]) => [0x59, ...cod(c), st]), [0x59, 0, 0, 0xff]];
    if (b[0] === 0x14) { mod.dtc = []; return [[0x54]]; }
    if (b[0] === 0x3c && b[1] >= 1 && b[1] <= 3) { const v = '\0' + (mod.vin || this.vin); return [[0x7c, b[1], ...txt(v.slice((b[1] - 1) * 6, b[1] * 6))]]; }
    if (b[0] === 0x3c && b[1] === 0x0a && mod.cab === '6C10F1') return [[0x7c, 0x0a, 0x00, 0xc0, 0x8d, 0x8c]];
    if (b[0] === 0x22 && b.length === 4 && b[3] === 1) { const d = mod.dids?.[hex(b[1]) + hex(b[2])]; return d ? [[0x62, b[1], b[2], ...d(this.estado())]] : no(0x31); }
    return no(0x11);
  }

  /** Cualquier módulo: UDS o KWP. */
  uds(mod, b) {
    const no = (n) => [0x7f, b[0], n];
    const s = b[0];
    if (mod.obd === 'caja') return s === 1 ? this.caja(b) : s === 3 || s === 7 || s === 0x0a ? [s + 0x40, 0] : no(0x11);
    if (mod.obd && s <= 0x0a) return this.obd(b);
    if (s === 0x3e) return mod.kwp || (mod.gm && b.length > 1) ? no(0x12) : [0x7e, 0];
    if (s === 0x1a && mod.gm) { const x = { 0x90: txt(this.vin), 0xb0: mod.nodo ? [mod.nodo] : null, 0xcb: mod.parte ? [(mod.parte >> 24) & 255, (mod.parte >> 16) & 255, (mod.parte >> 8) & 255, mod.parte & 255] : null, 0x99: [0x20, 0x12, 0x03, 0x15] }[b[1]]; return x ? [0x5a, b[1], ...x] : no(0x31); }
    if (s === 0x10) return [0x50, b[1], 0, 0x32, 1, 0xf4];
    if (s === 0x22) {
      const d = hex(b[1]) + hex(b[2]);
      if (mod.dids?.[d]) return [0x62, b[1], b[2], ...(typeof mod.dids[d] === 'string' ? txt(mod.dids[d]) : mod.dids[d](this.estado()))];
      if (d === 'F190' && !mod.kwp) return [0x62, 0xf1, 0x90, ...txt(this.vin)];
      if (d === 'F187' && mod.parte) return [0x62, 0xf1, 0x87, ...txt(mod.parte)];
      return no(0x31);
    }
    if (s === 0x21 && mod.dids?.['21' + hex(b[1])]) return [0x61, b[1], ...mod.dids['21' + hex(b[1])](this.estado())];
    if (s === 0x19 && !mod.kwp && !mod.gm) return b[1] === 2 ? [0x59, 2, 0xff, ...(mod.dtc || []).flatMap(([c, f = 0, st = 0x2f]) => [...cod(c), f, st])] : no(0x12);
    if (s === 0x18 && mod.kwp) return [0x58, (mod.dtc || []).length, ...(mod.dtc || []).flatMap(([c, , st = 0x60]) => [...(typeof c === 'number' ? b16(c) : cod(c)), st])];
    if (s === 0x13 && mod.corto) return [0x53, (mod.dtc || []).length, ...(mod.dtc || []).flatMap(([c]) => cod(c))];
    if (s === 0x14) { if (mod.protegido) return no(0x33); if (b.length < 4 && !mod.kwp) return no(0x13); mod.dtc = []; return s === 0x14 && mod.kwp ? [0x54, 0xff, 0] : [0x54]; }
    if (s === 0x04 && mod.gm) { mod.dtc = []; return [0x44]; }
    return no(0x11);
  }
}

// ── El adaptador ──────────────────────────────────────────────────────
export class ElmSimulado {
  /**
   * opciones: { clon: true → sin ATFCSH/ATCEA/ATCRA, retardo: ms, dice: 'ELM327 v1.5' }
   * Mañas de los clones reales:
   *   ahoga: ms que se queda mudo cuando dos computadoras le mandan mensajes largos a la vez
   *   aguante: comandos seguidos sin respiro (menos de 15 ms entre uno y otro) antes de tirar el Bluetooth
   *   reinicia: cada cuántas peticiones al carro se reinicia solo y olvida su configuración
   *   duerme: ms de silencio antes de tirar el Bluetooth
   *   sordo: contesta OK a ATCF/ATCM pero deja de oír al carro (visto en un ELM327 mini "v2.1")
   *   traba: además, cada tantos ATCM se cuelga y se cae el Bluetooth
   *   mudo4: 'digito' → se traga las preguntas de 4 bytes o más con número de respuestas (010D05041); 'siempre' → todas
   *   mudoPid: dato que lo deja mudo cada vez que se le pide
   *   craNulo: contesta OK a ATCRA pero no le hace caso
   *   craSuma: ATCRA agrega esa dirección a las que ya oye
   *   cfSolo: ATCF sí funciona si no se le manda ATCM después
   *   libre: de fábrica oye a todos los módulos
   *   trabaCon: comando que lo cuelga siempre
   *   sinCra: no conoce ATCRA
   *   ceaPegado: acepta ATCEAxx pero no ATCEA, así que se queda en subdirecciones
   */
  constructor(carro, op = {}) {
    this.carro = carro;
    this.op = { retardo: 0, clon: false, dice: 'ELM327 v1.5', ...op };
    this.reset();
    this.enviados = [];
  }
  reset() { this.s = { eco: true, esp: true, enc: false, caf: true, cfc: true, sh: null, cp: '18', cra: null, cf: null, cm: null, fcsh: null, fcsd: null, fcsm: 0, cea: null, proto: 0, st: 50 }; this.espera = null; }
  escribir(txt) {
    if (this.cerrado) return;
    // Un carácter suelto interrumpe lo que esté haciendo, como en el ELM327 de verdad.
    if (!/\r/.test(txt)) { if (this.mudo) { clearTimeout(this.mudo); this.mudo = null; setTimeout(() => !this.cerrado && this.alRecibir?.('STOPPED\r\r>'), 5); } return; }
    const cmd = txt.replace(/[\r\n\s]/g, '').toUpperCase();
    if (this.op.duerme) { clearTimeout(this.sueño); this.sueño = setTimeout(() => { if (this.cerrado) return; this.cerrado = true; this.alCerrar?.(); }, this.op.duerme); }
    if (this.op.aguante) {
      const t = performance.now();
      this.racha = t - (this.libre || 0) < 15 ? (this.racha || 0) + 1 : 0;
      if (this.racha > this.op.aguante) { this.cerrado = true; this.cortes = (this.cortes || 0) + 1; setTimeout(() => this.alCerrar?.(), 5); return; }
    }
    if (this.mudo) return;
    // Se la traga: ni contesta ni avisa. Lo siguiente que se le mande sale mal una vez.
    if (/^[0-9A-F]+$/.test(cmd) && ((this.op.mudo4 && cmd.length >= 8 && (this.op.mudo4 === 'siempre' || cmd.length % 2)) || (this.op.mudoPid && /^01/.test(cmd) && aBytes(cmd.length % 2 ? cmd.slice(0, -1) : cmd).slice(1).includes(this.op.mudoPid)))) { this.tragado = true; this.tragadas = (this.tragadas || 0) + 1; return; }
    if (this.tragado) { this.tragado = false; setTimeout(() => !this.cerrado && this.alRecibir?.('?\r\r>'), 5); return; }
    if ((this.op.trabaCon && cmd.startsWith(this.op.trabaCon)) || (this.op.traba && /^ATCM/.test(cmd) && (this.nCm = (this.nCm || 0) + 1) % this.op.traba === 0)) { this.cerrado = true; setTimeout(() => this.alCerrar?.('se trabó'), 300); return; }
    if (this.op.reinicia && !/^(AT|ST)/.test(cmd) && (this.cuenta = (this.cuenta || 0) + 1) % this.op.reinicia === 0) { this.reset(); setTimeout(() => this.alRecibir?.(`\r\r${this.op.dice}\r\r>`), 10); return; }
    const eco = this.s.eco ? cmd + '\r' : '';
    const r = this.responder(cmd);
    let pausa = this.op.retardo * (/^AT|^ST/.test(cmd) ? 0.5 : 1);
    // Si nadie contesta, el ELM327 espera todo su tiempo (ATST) antes de decir NO DATA.
    if (pausa && /NO DATA$/.test(r)) pausa += this.s.st * 4;
    const mandar = () => { this.mudo = null; if (this.cerrado) return; this.libre = performance.now(); this.alRecibir?.(`${eco}${r}\r\r>`); };
    if (this.op.ahoga && this.choque) { this.choque = false; this.mudo = setTimeout(mandar, this.op.ahoga); return; }
    if (pausa) setTimeout(mandar, pausa); else queueMicrotask(mandar);
  }
  cerrar() { this.cerrado = true; clearTimeout(this.sueño); }

  responder(c) {
    const s = this.s, clon = this.op.clon;
    if (c === '' ) return '';
    if (/^ST/.test(c)) { if (!this.op.stn) return '?'; if (c === 'STI') return 'STN2120 v5.6.19'; if (/^STP\d+$/.test(c)) { s.red = { STP53: 'ms', STP63: 'sw' }[c] || null; s.activo = s.proto = 6; } return 'OK'; }
    if (/^AT/.test(c)) {
      const a = c.slice(2); let m;
      if (a === 'Z') { this.reset(); return `\r\r${this.op.dice}`; }
      if (a === 'I') return this.op.dice;
      if (a === 'RV') return (this.carro ? this.carro.estado().volt.toFixed(1) : '12.4') + 'V';
      if ((m = /^E([01])$/.exec(a))) { s.eco = m[1] === '1'; return 'OK'; }
      if ((m = /^H([01])$/.exec(a))) { s.enc = m[1] === '1'; return 'OK'; }
      if ((m = /^S([01])$/.exec(a))) { s.esp = m[1] === '1'; return 'OK'; }
      if ((m = /^(SP|TP)A?([0-9A])$/.exec(a))) { s.proto = parseInt(m[2], 16); s.activo = s.proto; s.red = null; return 'OK'; }
      if (a === 'DPN') return (s.auto ? 'A' : '') + hex(s.activo || 0, 1);
      if ((m = /^SH([0-9A-F]{3}|[0-9A-F]{6}|[0-9A-F]{8})$/.exec(a))) { if (m[1].length === 8) return '?'; s.sh = m[1]; return 'OK'; }
      if ((m = /^CP([0-9A-F]{2})$/.exec(a))) { s.cp = m[1]; return 'OK'; }
      if ((m = /^CAF([01])$/.exec(a))) { s.caf = m[1] === '1'; return 'OK'; }
      if ((m = /^CFC([01])$/.exec(a))) { s.cfc = m[1] === '1'; return 'OK'; }
      if (this.op.cfSolo && (m = /^CF([0-9A-F]{3})$/.exec(a))) { s.cf = parseInt(m[1], 16); s.cm = 0x7f8; return 'OK'; }
      if (this.op.sordo && /^C[FM][0-9A-F]{3,8}$/.test(a)) { s.sordo = true; return 'OK'; }
      if (this.op.craNulo && /^CRA/.test(a)) return 'OK';
      if (this.op.craSuma && (m = /^CRA([0-9A-F]{3})?$/.exec(a))) { s.suma = m[1] ? parseInt(m[1], 16) : null; return 'OK'; }
      if ((m = /^CF([0-9A-F]{3}|[0-9A-F]{8})$/.exec(a))) { s.cf = parseInt(m[1], 16); return 'OK'; }
      if ((m = /^CM([0-9A-F]{3}|[0-9A-F]{8})$/.exec(a))) { s.cm = parseInt(m[1], 16); return 'OK'; }
      if ((m = /^CRA([0-9A-FX]{3}|[0-9A-FX]{8})?$/.exec(a))) { if (this.op.sinCra ?? clon) return '?'; s.cf = m[1] ? parseInt(m[1], 16) : null; s.cm = m[1] ? 0x1fffffff : null; return 'OK'; }
      if ((m = /^ST([0-9A-F]{2})$/.exec(a))) { s.st = parseInt(m[1], 16); return 'OK'; }
      if ((m = /^FCSH([0-9A-F]+)$/.exec(a))) { if (clon) return '?'; s.fcsh = m[1]; return 'OK'; }
      if ((m = /^FCSD([0-9A-F]+)$/.exec(a))) { if (clon) return '?'; s.fcsd = m[1]; return 'OK'; }
      if ((m = /^FCSM([012])$/.exec(a))) { if (clon) return '?'; if (m[1] === '1' && !(s.fcsh && s.fcsd)) return '?'; s.fcsm = +m[1]; return 'OK'; }
      if ((m = /^CEA([0-9A-F]{2})?$/.exec(a))) { if (clon) return '?'; if (this.op.ceaPegado && !m[1]) return '?'; s.cea = m[1] ? parseInt(m[1], 16) : null; return 'OK'; }
      if (/^(L[01]|AT[012]|AL|NL|AR|M[01]|D|WS|KW[01])$/.test(a)) { if (a === 'D') { const { proto, activo } = s; this.reset(); Object.assign(this.s, { proto, activo }); } if (a === 'AL' && clon) return '?'; if (a === 'AR') { s.cf = null; s.cm = null; } return 'OK'; }
      return '?';
    }
    if (!/^[0-9A-F]+$/.test(c)) return '?';
    this.enviados.push(c);
    return this.bus(c);
  }

  linea(ecu, b) { const e = this.s.enc ? ecu : ''; return this.s.esp ? (e ? e + ' ' : '') + b.map((x) => hex(x)).join(' ') : e + aHex(b); }

  bus(c) {
    const s = this.s, car = this.carro;
    if (!car || car.apagado) return s.proto ? 'UNABLE TO CONNECT' : 'SEARCHING...\rUNABLE TO CONNECT';
    let pre = '';
    if (car.viejo) {
      if (s.proto && s.proto !== car.viejo) return 'BUS INIT: ...ERROR';
      if (!s.proto) { s.activo = car.viejo; s.auto = true; pre = 'SEARCHING...\r'; }
      const b = aBytes(c.length % 2 ? c.slice(0, -1) : c), tope = c.length % 2 ? parseInt(c.slice(-1), 16) : 99;
      // Hablarle a un solo módulo (6C xx F1): la red vieja de GM.
      const uno = car.viejo === 2 && /^6C..F1$/.test(s.sh || '') ? s.sh : null, mod = uno && car.modulos.find((m) => m.cab === uno);
      if (uno) { const sale = mod ? car.clase2(mod, b).slice(0, tope).map((x) => { const l = [0x6c, 0xf1, parseInt(uno.slice(2, 4), 16), ...x]; return aHex([...l, l.reduce((a, y) => a + y, 0) & 255]); }) : []; return pre + (sale.join('\r') || 'NO DATA'); }
      const r = car.obd(b);
      if (!r) return pre + 'NO DATA';
      const cab = [0x48, 0x6b, 0x10], fin = (x) => { const l = [...cab, ...x]; return aHex([...l, l.reduce((a, y) => a + y, 0) & 255]); };
      if (b[0] === 9 && b[1] === 2) { const d = [0, 0, 0, ...r.slice(3)], l = []; for (let i = 0; i < 5; i++) l.push(fin([0x49, 2, i + 1, ...d.slice(i * 4, i * 4 + 4)])); return pre + l.join('\r'); }
      if (b[0] === 3 || b[0] === 7) { const d = r.slice(1); if (!d.length) return pre + fin([r[0], 0, 0, 0, 0, 0, 0]); const l = []; for (let i = 0; i < d.length; i += 6) l.push(fin([r[0], ...d.slice(i, i + 6), ...Array(Math.max(0, 6 - d.slice(i, i + 6).length)).fill(0)])); return pre + l.join('\r'); }
      return pre + fin(r);
    }
    const nativo = { 11: 6, 29: 7 }[car.bits];
    if (!s.proto) { s.activo = nativo; s.auto = true; pre = 'SEARCHING...\r'; }
    const bits = { 6: 11, 7: 29 }[s.activo];
    if (!bits) return s.activo <= 2 ? 'NO DATA' : 'CAN ERROR';
    const cab = bits === 11 ? (s.sh?.length === 3 ? s.sh : '7DF') : (s.sh?.length === 6 ? s.cp + s.sh : '18DB33F1');
    let datos;
    if (s.caf) { let h = c; if (h.length % 2) h = h.slice(0, -1); datos = aBytes(h); if (datos.length > 7) return '?'; } else {
      const f = aBytes(c);
      if (f[0] === 0x30) { const r = this.espera; this.espera = null; if (!r || r.cab !== cab) return 'NO DATA'; return r.resto.map((b) => this.linea(r.ecu, b)).join('\r') || 'NO DATA'; }
      datos = f.slice(1, 1 + (f[0] & 15));
    }
    const sal = [];
    let largos = 0;
    for (const m of car.modulos) {
      if ((m.red || null) !== (s.red || null)) continue;
      const func = cab === '7DF' || cab === '18DB33F1';
      if (!(m.cab === cab || (func && m.obd && (m.bits || 11) === bits))) continue;
      if (func && datos[0] > 0x0a) continue;
      if ((m.sub ?? null) !== (s.cea ?? null) && !func) continue;
      if (m.gm && datos[0] === 0xa9) { for (const [cc, ft, st] of [...(m.dtc || []), ['P0000', 0, 0]]) this.pasa(m.rx5) && sal.push(this.linea(m.rx5, [0x81, ...cod(cc), ft, st, 0, 0, 0])); continue; }
      const r = car.uds(m, datos);
      if (!r) continue;
      if (func && r[0] === 0x7f) continue;
      if (!this.pasa(m.rx)) continue;
      const ext = m.sub != null ? [m.subRx ?? m.sub] : [];
      const max = 7 - ext.length;
      if (r.length <= max) { sal.push(this.linea(m.rx, [...ext, r.length, ...r, ...Array(max - r.length).fill(m.relleno ?? 0)])); continue; }
      largos++;
      const cuadros = [[...ext, 0x10 | (r.length >> 8), r.length & 255, ...r.slice(0, max - 1)]];
      for (let i = max - 1, k = 1; i < r.length; i += max, k++) { const p = r.slice(i, i + max); cuadros.push([...ext, 0x20 | (k & 15), ...p, ...Array(max - p.length).fill(m.relleno ?? 0)]); }
      sal.push(this.linea(m.rx, cuadros[0]));
      // El ELM contesta solo el control de flujo de 7E8-7EF; lo demás necesita ATFCSH o hacerlo a mano.
      const solo = s.caf && s.cfc && (/^7E[89A-F]$/.test(m.rx) || /^18DAF1/.test(m.rx));
      const puesto = s.caf && s.cfc && s.fcsm === 1 && s.fcsh === (cab.length === 8 ? cab.slice(2) : cab).replace(/^$/, '') ;
      const puesto29 = s.caf && s.cfc && s.fcsm === 1 && s.fcsh === cab;
      const largoFc = ext.length ? s.fcsd === hex(ext.length ? m.sub : 0) + '300000' : s.fcsd === '300000';
      if ((s.fcsm === 0 && solo) || ((puesto || puesto29) && largoFc)) sal.push(...cuadros.slice(1).map((b) => this.linea(m.rx, b)));
      else this.espera = { cab, ecu: m.rx, resto: cuadros.slice(1) };
    }
    this.choque = largos > 1;
    return pre + (sal.length ? sal.join('\r') : 'NO DATA');
  }
  pasa(rx) {
    const s = this.s, n = parseInt(rx, 16);
    if (s.sordo) return false;
    if (this.op.libre || (s.suma && s.suma === n)) return true;
    if (s.cf == null || s.cm == null) return rx.length === 3 ? n >= 0x7e8 && n <= 0x7ef : /^18DAF1/.test(rx);
    return (n & s.cm) === (s.cf & s.cm);
  }
}

// ── Cochera de demostración ───────────────────────────────────────────
export const CARROS = {
  silverado04: { nombre: 'Chevrolet Silverado 2004 (red J1850)', modelo: 'Chevrolet Silverado 1500', vin: '1GCEK19T44E123456', cal: '12587603', viejo: 2, falla: null, mil: true, codigos: ['P0327'], pendientes: [], modulos: [
    { cab: '6C10F1', rx: '10', dtc: [['P0327', 0, 0x92]], dids: { 1940: (m) => b8(m.ect - 8 + 40), '115C': (m) => b8((180 + m.rpm / 14 + 110.3) / 4.326), '119F': () => [107], '199A': (m) => b8(Math.max(1, Math.min(4, Math.ceil(m.v / 22)))), '11A6': (m) => b8(m.carga > 80 ? 24 : 0), 1205: () => [0, 0], 1206: () => [0, 3], 1103: () => [0x20], 1105: () => [0] } },
    { cab: '6C1AF1', rx: '1A', dtc: [['C0327', 0, 0x92]] }, { cab: '6C28F1', rx: '28', dtc: [['C0265', 0, 0x92], ['U1064', 0, 0x10]] }, { cab: '6C40F1', rx: '40', dtc: [] }, { cab: '6C58F1', rx: '58', dtc: [['B0022', 0, 0x10]] }, { cab: '6C60F1', rx: '60', dtc: [] }, { cab: '6C80F1', rx: '80', dtc: [], vin: '1GCEK14T04Z999999' }, { cab: '6CA0F1', rx: 'A0', dtc: [['U1161', 0, 0x12]] }, { cab: '6CC0F1', rx: 'C0', mudo19: true }] },
  camaro: { nombre: 'Chevrolet Camaro 2012', modelo: 'Chevrolet Camaro', vin: '2G1FB1E39C9123456', cal: '12653993', mil: false, falla: null, codigos: [], pendientes: ['P0171'], permanentes: [], modulos: [
    { cab: '7E0', rx: '7E8', obd: true, dtc: [], dids: { '115C': (m) => b8((30 + m.rpm / 90 + 21.6) * 5 / 3), '119F': () => [61], '11A6': () => [0], 1141: () => [142] } }, { cab: '7E2', rx: '7EA', dtc: [['P0741', 0, 0x08]], dids: { 1940: (m) => b8(m.ect - 6 + 40), 1941: (m) => b16(m.rpm * 4) } },
    { cab: '241', rx: '641', rx5: '541', gm: true, nodo: 0x40, parte: 22854052, dtc: [['B3055', 3, 0x10]], dids: { 5005: () => [58] } }, { cab: '242', rx: '642', rx5: '542', gm: true, nodo: 0x30, dtc: [] }, { cab: '243', rx: '643', rx5: '543', gm: true, nodo: 0x28, parte: 22951234, dtc: [['C0050', 0x0f, 0x92]] }, { cab: '244', rx: '644', rx5: '544', gm: true, nodo: 0x80, dtc: [] },
    { cab: '247', rx: '647', rx5: '547', gm: true, nodo: 0x58, dtc: [] }, { cab: '24C', rx: '64C', rx5: '54C', gm: true, nodo: 0x60, dtc: [] }, { cab: '25B', rx: '65B', rx5: '55B', gm: true, nodo: 0x99, dtc: [['B0193', 2, 0x12]] }] },
  tahoe: { nombre: 'Chevrolet Tahoe 2023', modelo: 'Chevrolet Tahoe', vin: '1GNSKNKD2PR123456', cal: '12705534', mil: false, falla: null, codigos: [], pendientes: [], modulos: [
    { cab: '7E0', rx: '7E8', obd: true, dtc: [] }, { cab: '14DA11F1', rx: '142AF111', bits: 29, dtc: [], dids: { 1940: () => [120] } }, { cab: '14DA18F1', rx: '142AF118', bits: 29, dtc: [] }, { cab: '14DA28F1', rx: '142AF128', bits: 29, dtc: [['C0561', 0x71, 0x08]] }, { cab: '14DA40F1', rx: '14DAF140', bits: 29, dtc: [['B1325', 3, 0x08]] }, { cab: '14DA58F1', rx: '14DAF158', bits: 29, dtc: [] }, { cab: '14DA60F1', rx: '14DAF160', bits: 29, dtc: [] }] },
  corolla: { nombre: 'Toyota Corolla 2015', modelo: 'Toyota Corolla', vin: '2T1BURHE0FC123456', cal: '30212000', mil: true, falla: 'cat', codigos: ['P0420'], pendientes: ['P0420'], permanentes: ['P0420'], modulos: [
    { cab: '7E0', rx: '7E8', obd: true, dtc: [['P0420', 0, 0xaf]], dids: { 2121: (m) => b16(m.rpm) } }, { cab: '7E1', rx: '7E9', dtc: [], dids: { 2182: (m) => [...b16((m.ect - 6 + 40) * 256), ...b16((m.ect - 4 + 40) * 256)] } },
    { cab: '7B0', rx: '7B8', corto: true, kwp: false, parte: '89541-02D60', dtc: [['C1201', 0, 0x08]], dids: { 1025: () => [30] } }, { cab: '780', rx: '788', dtc: [['B1650', 0x13, 0x2f]], parte: '89170-02B80' }, { cab: '7A1', rx: '7A9', dtc: [] }, { cab: '7C0', rx: '7C8', dtc: [] }, { cab: '7C4', rx: '7CC', dtc: [['B1412', 0x11, 0x2f]] },
    { cab: '750', rx: '758', sub: 0x40, dtc: [['U0142', 0x87, 0x08], ['B1244', 0, 0x2f]] }, { cab: '750', rx: '758', sub: 0x2a, dtc: [['C2121', 0, 0x2f], ['C2122', 0, 0x2f]] }] },
  f150: { nombre: 'Ford F-150 2016', modelo: 'Ford F 150', vin: '1FTEW1EP0GFA12345', cal: 'FL3A-14C204-AXC', mil: true, falla: 'bujia', codigos: ['P0303', 'P0316'], pendientes: ['P0300'], permanentes: ['P0303'], modulos: [
    { cab: '7E0', rx: '7E8', obd: true, dtc: [['P0303', 0, 0xaf], ['P0316', 0, 0x2f]] }, { cab: '7E1', rx: '7E9', dtc: [] }, { cab: '760', rx: '768', parte: 'GL34-2C219-AD', dtc: [['C0040', 0x13, 0x2f]] }, { cab: '737', rx: '73F', dtc: [] },
    { cab: '726', rx: '72E', parte: 'FU5T-14B476-FC', dtc: [['B1304', 0x15, 0x08], ['U0151', 0, 0x08], ['B10D7', 0x13, 0x2f]] }, { cab: '720', rx: '728', dtc: [], dids: { '404C': () => [0x0e, 0x5a, 0x32], '61A5': () => [0x20] } }, { cab: '730', rx: '738', dtc: [] }, { cab: '716', rx: '71E', dtc: [] }, { cab: '7D0', rx: '7D8', dtc: [['U3000', 0x49, 0x08]] }, { cab: '733', rx: '73B', dtc: [] },
    { cab: '740', rx: '748', red: 'ms', dtc: [['B1138', 0x11, 0x2f]] }, { cab: '727', rx: '72F', red: 'ms', dtc: [] }, { cab: '7A7', rx: '7AF', red: 'ms', dtc: [] }] },
  jetta: { nombre: 'Volkswagen Jetta 2017', modelo: 'Volkswagen Jetta', vin: '3VWDB7AJ7HM123456', cal: '04E906016DE', mil: true, falla: 'pobre', codigos: ['P0171'], pendientes: ['P2187'], permanentes: [], modulos: [
    { cab: '7E0', rx: '7E8', obd: true, dtc: [['P0171', 0, 0xaf]], parte: '04E906016DE' }, { cab: '7E1', rx: '7E9', dtc: [], parte: '0CW300048' }, { cab: '713', rx: '77D', dtc: [['C0045', 0x13, 0x2f]], parte: '5Q0614517BA' }, { cab: '715', rx: '77F', dtc: [['B1000', 0x13, 0x08]], parte: '5Q0959655AA' }, { cab: '714', rx: '77E', dtc: [], parte: '5C6920950' }, { cab: '710', rx: '77A', dtc: [], parte: '5Q0907530AB' }, { cab: '70E', rx: '778', dtc: [['B1320', 0x15, 0x08]], parte: '5K0937087' }, { cab: '712', rx: '77C', dtc: [], parte: '5Q0909144' }] },
  silverado: { nombre: 'Chevrolet Silverado 2014', modelo: 'Chevrolet Silverado 1500', vin: '3GCUKREC0EG123456', cal: '12653993', mil: true, falla: 'evap', codigos: ['P0442'], pendientes: [], permanentes: ['P0442'], modulos: [
    { cab: '7E0', rx: '7E8', obd: true, dtc: [['P0442', 0, 0xaf]] }, { cab: '7E2', rx: '7EA', dtc: [['P0741', 0, 0x08]] }, { cab: '241', rx: '641', rx5: '541', gm: true, dtc: [['B2575', 4, 0x90], ['U0184', 0, 0x10]] }, { cab: '243', rx: '643', rx5: '543', gm: true, dtc: [['C0050', 0x0f, 0x92]] }, { cab: '247', rx: '647', rx5: '547', gm: true, dtc: [] }, { cab: '24C', rx: '64C', rx5: '54C', gm: true, dtc: [] }, { cab: '244', rx: '644', rx5: '544', red: 'sw', gm: true, dtc: [['B1271', 0, 0x10]] }] },
  versa: { nombre: 'Nissan Versa 2018', modelo: 'Nissan Versa', vin: '3N1CN7AD0JK123456', cal: '9KK4A', falla: null, codigos: [], pendientes: [], modulos: [
    { cab: '7E0', rx: '7E8', obd: true, dtc: [] }, { cab: '7E1', rx: '7E9', dtc: [] }, { cab: '740', rx: '760', kwp: true, dtc: [['C1130', 0, 0x60]] }, { cab: '752', rx: '772', kwp: true, dtc: [] }, { cab: '743', rx: '763', kwp: true, dtc: [] }, { cab: '745', rx: '765', kwp: true, dtc: [['B2562', 0, 0x60]] }] },
  cherokee: { nombre: 'Jeep Grand Cherokee 2016', modelo: 'Jeep Grand Cherokee', vin: '1C4RJFAG0GC123456', cal: '68259000AB', bits: 29, mil: false, falla: null, codigos: [], pendientes: ['P0456'], modulos: [
    { cab: '18DA10F1', rx: '18DAF110', bits: 29, obd: true, dtc: [['P0456', 0, 0x04]] }, { cab: '18DA18F1', rx: '18DAF118', bits: 29, dtc: [] }, { cab: '18DA28F1', rx: '18DAF128', bits: 29, protegido: true, dtc: [['C1041', 0, 0x08]] }, { cab: '18DA40F1', rx: '18DAF140', bits: 29, dtc: [['B1638', 0x15, 0x2f]], parte: '68277380AG' }, { cab: '18DA60F1', rx: '18DAF160', bits: 29, dtc: [] }, { cab: '18DAC0F1', rx: '18DAF1C0', bits: 29, dtc: [] }] },
  forte: { nombre: 'Kia Forte 2018', modelo: 'Kia Forte', vin: '3KPFK4A78JE123456', cal: 'KM5BD16GS', falla: null, codigos: [], pendientes: [], modulos: [
    { cab: '7E0', rx: '7E8', obd: true, dtc: [] }, { cab: '7E1', rx: '7E9', obd: 'caja', dtc: [] }, { cab: '7D1', rx: '7D9', dtc: [['C1201', 0, 0x08]] }, { cab: '7D2', rx: '7DA', dtc: [] }, { cab: '7D4', rx: '7DC', dtc: [] }, { cab: '7A0', rx: '7A8', dtc: [['B1604', 0, 0x08]] }, { cab: '7C6', rx: '7CE', dtc: [] }, { cab: '7B3', rx: '7BB', dtc: [] }] },
  corsa: { nombre: 'Chevrolet Corsa 2004 (anterior a CAN)', modelo: '', vin: '3G1SF21X74S123456', cal: '', viejo: 5, falla: null, mil: true, codigos: ['P0134', 'P0110', 'P0500', 'P0342'], pendientes: [], modulos: [] },
};
