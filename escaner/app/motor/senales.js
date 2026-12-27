// Señales profundas por marca (OBDb): aire, transmisión, batería híbrida, odómetro, llantas…
import { aBytes, aHex, hex } from './isotp.js';
import { ErrorElm } from './elm.js';

export const UNIDAD = { volts: 'V', millivolts: 'mV', celsius: '°C', fahrenheit: '°F', percent: '%', degrees: '°', rpm: 'rpm', kilometersPerHour: 'km/h', milesPerHour: 'mph', kilometers: 'km', miles: 'mi', meters: 'm', millimeters: 'mm', centimeters: 'cm', newtonMeters: 'Nm', milliseconds: 'ms', seconds: 's', minutes: 'min', hours: 'h', kilopascal: 'kPa', bars: 'bar', psi: 'psi', amps: 'A', milliamps: 'mA', liters: 'L', gallons: 'gal', ampereHours: 'Ah', kilowattHours: 'kWh', kilowatts: 'kW', watts: 'W', gramsPerSecond: 'g/s', kilogramsPerHour: 'kg/h', gravity: 'g', metersPerSecondSquared: 'm/s²', milliohms: 'mΩ', ohms: 'Ω', kiloohms: 'kΩ', megaohms: 'MΩ', hertz: 'Hz', milligramsPerStroke: 'mg/ciclo', litersPerHour: 'L/h', gramsPerLiter: 'g/L', metersPerSecond: 'm/s', radians: 'rad', kilowattHoursPer100Kilometers: 'kWh/100 km' };
const SINO = { offon: ['Apagado', 'Encendido'], onoff: ['Encendido', 'Apagado'], noyes: ['No', 'Sí'], yesno: ['Sí', 'No'] };

/** Saca el valor de una señal de los bytes de datos (bix y len van en bits; b = primer bit). */
export function valorDe(s, datos) {
  if (s.b + s.l > datos.length * 8) return null;
  let b = datos;
  if (s.e && s.l % 8 === 0) { const i = s.b >> 3, n = s.l >> 3; b = [...datos.slice(0, i), ...datos.slice(i, i + n).reverse(), ...datos.slice(i + n)]; }
  if (s.u === 'hex') return aHex(b.slice(s.b >> 3, (s.b + s.l) >> 3));
  let n = 0;
  for (let i = s.b; i < s.b + s.l; i++) n = n * 2 + ((b[i >> 3] >> (7 - (i & 7))) & 1);
  if (s.s && n >= 2 ** (s.l - 1)) n -= 2 ** s.l;
  if (s.t) return s.t[n] ?? s.t[String(n)] ?? n;
  if (SINO[s.u]) return SINO[s.u][n ? 1 : 0];
  const v = (n * (s.m ?? 1)) / (s.d ?? 1) + (s.a ?? 0);
  if ((s.ni != null && v <= s.ni) || (s.nx != null && v >= s.nx)) return null;
  return +v.toFixed(4);
}

/** Dirección completa de un comando de OBDb. */
export function destino(c) {
  if (c.h.length === 6) return { cab: c.h, rx: c.h.slice(2, 4), sub: null, bits: 0 }; // J1850: prioridad, a quién, quién pregunta
  // Las computadoras 7E0-7E7 contestan siempre en 7E8-7EF: así se les oye aunque el escáner no sepa filtrar.
  if (c.h.length === 3) return { cab: c.h, rx: c.r && c.r.length === 3 ? c.r : /^7E[0-7]$/.test(c.h) ? hex(parseInt(c.h, 16) + 8, 3) : null, sub: c.e ? parseInt(c.e, 16) : null, bits: 11 };
  const pri = c.p || '18';
  return { cab: pri + c.h.padStart(4, '0') + (c.t || 'F1'), rx: c.r ? (c.r.length === 8 ? c.r : c.r.length === 6 ? pri + c.r : `${pri}DAF1${c.r}`) : null, sub: null, bits: 29 };
}

const aplica = (m, i, año) => { const de = Array.isArray(m) ? m : [m, 0, 0]; return de[0] === i && (!año || ((!de[1] || año >= de[1]) && (!de[2] || año <= de[2]))); };

export class Senales {
  constructor(elm, datos) { this.elm = elm; this.d = datos; this.vivos = new Set(); this.muertos = new Set(); }

  /** Comandos para probar, del más al menos seguro. nivel: 'modelo' | 'marca' | 'todo' */
  lista(iModelo, año, nivel = 'marca') {
    const c = this.d.cmds;
    const mod = iModelo >= 0 ? c.filter((x) => x.m?.some((m) => aplica(m, iModelo, año))) : [];
    if (nivel === 'modelo') return mod;
    const ya = new Set(mod);
    const marca = c.filter((x) => x.ok && !ya.has(x));
    if (nivel === 'marca') return [...mod, ...marca];
    marca.forEach((x) => ya.add(x));
    return [...mod, ...marca, ...c.filter((x) => !ya.has(x))];
  }

  async leer(c) {
    const t = destino(c);
    if (t.sub != null && this.elm.cap.cea === false) throw new ErrorElm('no-entiende');
    const pet = aBytes(c.c);
    const op = { cab: t.cab, sub: t.sub, ms: 120 };
    if (t.rx) op.rx = t.rx; else { op.filtro = t.bits === 11 ? ['700', '700'] : (t.cab.startsWith('14') ? ['1400F100', '1F00FF00'] : ['18DAF100', '1FFFFF00']); if (t.bits === 29) op.rxProbable = `${t.cab.slice(0, 4)}F1${t.cab.slice(4, 6)}`; if (t.bits === 11) op.rxProbable = hex(parseInt(t.cab, 16) + 8, 3); }
    // En la red vieja de GM hay que decir cuántas veces se quiere el dato.
    const r = await this.elm.pedir(t.bits ? pet : [...pet, 1], op);
    const m = r.find((x) => x.bytes[0] === pet[0] + 0x40);
    if (!m) throw new ErrorElm('rechazo');
    const datos = m.bytes.slice(pet.length);
    return { crudo: datos, valores: c.s.map((s) => ({ s, nombre: this.d.nombres[s.n][0], original: this.d.nombres[s.n][1], unidad: UNIDAD[s.u] || '', valor: valorDe(s, datos) })) };
  }

  /** Pregunta por cada dato una vez y se queda con los que el carro sí contesta. */
  async descubrir(lista, { avance = () => {}, hallado = () => {}, seguir = () => true, esperarElm = null }) {
    const sinRespuesta = new Map();
    let cortes = 0;
    try {
      for (let i = 0; i < lista.length; i++) {
        const c = lista[i];
        if (!seguir()) break;
        avance({ hechos: i, total: lista.length });
        const dir = `${c.p || ''}${c.h}/${c.e || ''}`;
        // Tres silencios seguidos: ese módulo no existe en este carro.
        if ((sinRespuesta.get(dir) || 0) >= 3) continue;
        try {
          const r = await this.elm.tarea(() => this.leer(c), 2);
          sinRespuesta.set(dir, 0);
          hallado(c, r);
        } catch (e) {
          if (e.id === 'cerrado') {
            // Se cortó a la mitad: se sigue en la misma consulta cuando vuelva. Si la misma lo tira dos veces, se salta.
            const otro = esperarElm && ++cortes <= 5 ? await esperarElm() : null;
            if (!otro) throw e;
            this.elm = otro;
            if (this.tiro === c) continue;
            this.tiro = c; i--;
            continue;
          }
          if (e.id === 'rechazo') sinRespuesta.set(dir, 0); else sinRespuesta.set(dir, (sinRespuesta.get(dir) || 0) + 1);
        }
      }
    } finally { if (!this.elm.cerrado) await this.elm.tarea(() => this.elm.aCasa(), 2).catch(() => {}); }
    avance({ hechos: lista.length, total: lista.length });
  }
}

/**
 * Lista de PID personalizados en el formato CSV de Torque:
 * Name,ShortName,ModeAndPID,Equation,Min Value,Max Value,Units,Header
 */
export function deTorque(csv) {
  const filas = csv.split(/\r?\n/).filter((l) => l.trim()).map((l) => { const r = []; let c = '', q = false; for (const x of l) { if (x === '"') q = !q; else if (x === ',' && !q) { r.push(c); c = ''; } else c += x; } r.push(c); return r.map((x) => x.trim()); });
  const sal = [];
  for (const f of filas) {
    const pet = (f[2] || '').replace(/^0x/i, '').replace(/\s/g, '');
    if (!/^(01|21|22)[0-9A-Fa-f]{2,6}$/.test(pet)) continue;
    let fn; try { fn = formula(f[3]); } catch { continue; }
    sal.push({ nombre: f[0], corto: f[1] || f[0], pet: pet.toUpperCase(), ecuacion: f[3], min: +f[4] || 0, max: +f[5] || 100, unidad: f[6] || '', cab: (f[7] || '').replace(/^auto$/i, '').toUpperCase(), fn });
  }
  return sal;
}

/** Evalúa ecuaciones de Torque sin usar eval: A..Z, AA.., + - * / ^ &, |, <<, >>, SIGNED(), ABS(), {A:3} */
export function formula(txt) {
  const t = txt.toUpperCase().replace(/\s/g, '').match(/\{[A-Z]{1,2}:\d\}|\d+\.?\d*|\.\d+|[A-Z][A-Z0-9_]*|<<|>>|[-+*/^&|(),]/g);
  if (!t || t.join('') !== txt.toUpperCase().replace(/\s/g, '')) throw new Error('Ecuación no válida');
  let i = 0;
  const letra = (n) => (n.length === 1 ? n.charCodeAt(0) - 65 : (n.charCodeAt(0) - 64) * 26 + n.charCodeAt(1) - 65);
  const FN = { SIGNED: (x) => (x > 127 ? x - 256 : x), ABS: Math.abs, INT16: (a, b) => a * 256 + b, SIGNED16: (x) => (x > 32767 ? x - 65536 : x), FLOAT: (x) => x, MIN: Math.min, MAX: Math.max, SQRT: Math.sqrt };
  const PRE = { '|': 1, '&': 2, '<<': 3, '>>': 3, '+': 4, '-': 4, '*': 5, '/': 5, '^': 6 };
  const OP = { '|': (a, b) => a | b, '&': (a, b) => a & b, '<<': (a, b) => a * 2 ** b, '>>': (a, b) => Math.floor(a / 2 ** b), '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => a / b, '^': (a, b) => a ** b };
  const primario = () => {
    const x = t[i++];
    if (x === undefined) throw new Error('Ecuación incompleta');
    if (x === '(') { const e = expr(0); if (t[i++] !== ')') throw new Error('Falta )'); return e; }
    if (x === '-') { const e = primario(); return (b) => -e(b); }
    if (x[0] === '{') { const [, l, n] = /\{([A-Z]+):(\d)\}/.exec(x), k = letra(l); return (b) => (b[k] >> +n) & 1; }
    if (/^[\d.]/.test(x)) { const n = parseFloat(x); return () => n; }
    if (t[i] === '(') { const f = FN[x]; if (!f) throw new Error(`Función ${x} no disponible`); i++; const a = [expr(0)]; while (t[i] === ',') { i++; a.push(expr(0)); } if (t[i++] !== ')') throw new Error('Falta )'); return (b) => f(...a.map((e) => e(b))); }
    if (/^[A-Z]{1,2}$/.test(x)) { const k = letra(x); return (b) => (k < b.length ? b[k] : NaN); }
    throw new Error(`No entiendo ${x}`);
  };
  const expr = (min) => {
    let a = primario();
    while (t[i] && PRE[t[i]] > min) { const o = t[i++], f = OP[o], izq = a, der = expr(PRE[o]); a = (b) => f(izq(b), der(b)); }
    return a;
  };
  const e = expr(0);
  if (i < t.length) throw new Error('Ecuación no válida');
  return e;
}
