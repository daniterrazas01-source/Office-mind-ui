// Lectura y explicación de códigos de falla.
import { hex } from './isotp.js';
import { codigoDeRed } from './gm.js';

export const aCodigo = (a, b) => 'PCBU'[a >> 6] + ((a >> 4) & 3) + hex(a & 15, 1) + hex(b);

// Tipo de falla (tercer byte de UDS, SAE J2012-DA).
const FTB = {
  0x01: 'falla eléctrica', 0x02: 'falla de señal', 0x04: 'falla interna del sistema', 0x05: 'falla de programación', 0x07: 'falla mecánica', 0x08: 'falla de mensajes', 0x09: 'falla de componente',
  0x11: 'corto a tierra', 0x12: 'corto a positivo', 0x13: 'circuito abierto', 0x14: 'corto a tierra o circuito abierto', 0x15: 'corto a positivo o circuito abierto', 0x16: 'voltaje por debajo del límite', 0x17: 'voltaje por encima del límite', 0x18: 'corriente por debajo del límite', 0x19: 'corriente por encima del límite', 0x1a: 'resistencia por debajo del límite', 0x1b: 'resistencia por encima del límite', 0x1c: 'voltaje fuera de rango', 0x1d: 'corriente fuera de rango', 0x1e: 'resistencia fuera de rango', 0x1f: 'señal intermitente',
  0x21: 'amplitud de señal baja', 0x22: 'amplitud de señal alta', 0x23: 'señal pegada en bajo', 0x24: 'señal pegada en alto', 0x26: 'señal cambia muy lento', 0x27: 'señal cambia muy rápido', 0x28: 'señal desfasada', 0x29: 'señal no válida', 0x2f: 'señal errática', 0x31: 'sin señal', 0x36: 'frecuencia baja', 0x37: 'frecuencia alta', 0x38: 'frecuencia incorrecta',
  0x41: 'error de memoria', 0x42: 'falla general de memoria', 0x44: 'falla de memoria de datos', 0x45: 'falla de memoria de programa', 0x46: 'falla de memoria de calibración', 0x47: 'falla del procesador', 0x49: 'falla electrónica interna', 0x4a: 'módulo incorrecto instalado', 0x4b: 'sobrecalentado',
  0x51: 'sin programar', 0x52: 'no activado', 0x54: 'falta calibración', 0x55: 'sin configurar', 0x56: 'configuración no válida', 0x57: 'software no válido',
  0x61: 'error de cálculo de señal', 0x62: 'señales no coinciden', 0x64: 'señal no creíble', 0x67: 'señal incorrecta después de un evento', 0x68: 'información de evento',
  0x71: 'actuador atorado', 0x72: 'actuador pegado abierto', 0x73: 'actuador pegado cerrado', 0x76: 'mala posición de montaje', 0x77: 'no llega a la posición pedida', 0x78: 'desalineado o mal ajustado', 0x7a: 'fuga de fluido', 0x7b: 'nivel de fluido bajo',
  0x81: 'datos no válidos recibidos', 0x82: 'contador de mensajes incorrecto', 0x83: 'verificación de mensaje incorrecta', 0x84: 'señal por debajo del rango', 0x85: 'señal por encima del rango', 0x86: 'señal no válida', 0x87: 'mensaje perdido', 0x88: 'red apagada',
  0x92: 'desempeño incorrecto', 0x93: 'no funciona', 0x94: 'operación inesperada', 0x95: 'ensamble incorrecto', 0x96: 'falla interna del componente', 0x97: 'operación obstruida', 0x98: 'sobrecalentado', 0x9a: 'condiciones de operación del sistema',
};
export const tipoDeFalla = (n) => FTB[n] || null;

const estadoUds = (s) => ({ activo: !!(s & 1), pendiente: !!(s & 4) && !(s & 8), confirmado: !!(s & 8), mil: !!(s & 0x80) });

/** 59 02 mm [hh mm ll st]… */
export function deUds(b) {
  const r = [];
  for (let i = 3; i + 3 < b.length + 1; i += 4) {
    if (b[i] === undefined || b[i + 2] === undefined) break;
    if (!b[i] && !b[i + 1] && !b[i + 2]) continue;
    const st = b[i + 3] ?? 0x08;
    if (!(st & 0x8f)) continue;
    r.push({ codigo: aCodigo(b[i], b[i + 1]), sub: b[i + 2], tipo: tipoDeFalla(b[i + 2]), ...estadoUds(st) });
  }
  return r;
}
/** 58 nn [hh ll st]… (KWP). En VAG los códigos propios se leen en decimal. */
export function deKwp(b, vag = false) {
  const r = [];
  for (let i = 2; i + 1 < b.length; i += 3) {
    if (!b[i] && !b[i + 1]) continue;
    const st = b[i + 2] ?? 0, n = b[i] * 256 + b[i + 1];
    let codigo = aCodigo(b[i], b[i + 1]), decimal = null;
    if (vag) {
      decimal = String(n).padStart(5, '0');
      if (n >= 16384 && n < 20480) { const k = n - 16384; codigo = 'P' + String(k).padStart(4, '0'); } else codigo = decimal;
    }
    r.push({ codigo, decimal, sub: null, tipo: null, activo: (st & 0x60) === 0x60, pendiente: false, confirmado: true, mil: !!(st & 0x80) });
  }
  return r;
}
/** 53/57 nn [hh ll]… (Toyota y otros) */
export function deCorto(b) {
  const r = [];
  const ini = b.length % 2 ? 1 : 2;
  for (let i = ini; i + 1 < b.length; i += 2) if (b[i] || b[i + 1]) r.push({ codigo: aCodigo(b[i], b[i + 1]), sub: null, tipo: null, activo: false, pendiente: false, confirmado: true, mil: false });
  return r;
}
/** Cuadros GM: 81 hh ll ft st */
export function deGm(tramas) {
  const r = [];
  for (const { bytes: b } of tramas) if (b[0] === 0x81 && (b[1] || b[2])) { const st = b[4]; r.push({ codigo: aCodigo(b[1], b[2]), sub: b[3], tipo: tipoDeFalla(b[3]), activo: !!(st & 2), pendiente: !!(st & 0x20) && !(st & 0x10), confirmado: !!(st & 0x10), mil: !!(st & 0x80) }); }
  return r;
}

/** GM hasta 2007 (Clase 2), un mensaje por código: 59 hh ll st. La lista termina en 00 00. */
export function deClase2(msgs) {
  const r = [];
  for (const { bytes: b } of msgs) {
    if (b[0] !== 0x59 || (!b[1] && !b[2])) continue;
    const codigo = aCodigo(b[1], b[2]), st = b[3] ?? 0x10;
    if (!r.some((x) => x.codigo === codigo)) r.push({ codigo, sub: null, tipo: null, activo: !!(st & 0x02), pendiente: !!(st & 0x40) && !(st & 0x12), confirmado: !!(st & 0x12), mil: !!(st & 0x80) });
  }
  return r;
}

// ── Textos ────────────────────────────────────────────────────────────
let base = null, marcas = null;
export async function cargar(leer) { [base, marcas] = await Promise.all([leer('dtc.json'), leer('dtc_marca.json')]); }

const SISTEMA = { P: 'Motor y transmisión', B: 'Carrocería', C: 'Chasis', U: 'Red de comunicación' };
const AREA = { 0: 'Control de aire y combustible', 1: 'Medición de aire y combustible', 2: 'Inyección de combustible', 3: 'Encendido', 4: 'Emisiones', 5: 'Velocidad, ralentí y entradas', 6: 'Computadora y salidas', 7: 'Transmisión', 8: 'Transmisión', 9: 'Transmisión', A: 'Sistema híbrido', B: 'Sistema híbrido', C: 'Sistema híbrido', D: 'Sistema híbrido', E: 'Sistema híbrido', F: 'Sistema híbrido' };

export function explicar(codigo, grupo) {
  const sistema = SISTEMA[codigo[0]] || 'Código propio de la marca';
  const area = codigo[0] === 'P' ? AREA[codigo[2]] : null;
  const propio = grupo && (marcas?.[grupo]?.[codigo] || (grupo === 'gm' && codigoDeRed(codigo)));
  if (propio) return { codigo, titulo: propio[0], original: propio[1], piezas: [], relacionados: [], sistema, area, generico: false };
  // En las bolsas de aire de GM el mismo número cambió de significado hacia 2007: mejor no afirmar cuál.
  if (grupo === 'gm' && /^B00/.test(codigo)) return { codigo, titulo: 'Circuito de bolsas de aire o cinturones', original: null, nota: 'En GM el circuito exacto de este código depende del año del carro. Búscalo con marca, modelo y año antes de tocar algo.', piezas: [], relacionados: [], sistema, area, generico: false };
  const g = base?.codigos[codigo];
  if (g) return { codigo, titulo: g[0], original: g[1], mil: !!(g[2] & 1), limp: !!(g[2] & 2), emisiones: !!(g[2] & 4), piezas: g[3].map((i) => base.comps[i]), relacionados: g[4], sistema, area, generico: true };
  // Sin marca: si solo una lo define, sirve de pista.
  const otras = marcas ? Object.entries(marcas).filter(([, t]) => t[codigo]) : [];
  return { codigo, titulo: 'Código propio de la marca', original: null, pistas: otras.map(([m, t]) => [m, t[codigo][0]]), piezas: [], relacionados: [], sistema, area, generico: false };
}

export function buscar(texto, grupo, max = 60) {
  const q = texto.trim().toUpperCase(), n = texto.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (q.length < 2) return [];
  const r = [];
  const prueba = (c, t) => c.startsWith(q) || t[0].toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(n) || t[1]?.toLowerCase().includes(n);
  for (const [c, t] of Object.entries(marcas?.[grupo] || {})) if (prueba(c, t)) r.push(c);
  for (const [c, t] of Object.entries(base?.codigos || {})) { if (r.length >= max) break; if (prueba(c, t)) r.push(c); }
  return r.slice(0, max);
}
