// Convierte los renglones crudos del ELM327 en mensajes completos por módulo.
// Trabaja siempre con encabezados encendidos (ATH1) y sin espacios (ATS0).

export const hex = (n, largo = 2) => n.toString(16).toUpperCase().padStart(largo, '0');
export const aBytes = (s) => {
  const limpio = s.replace(/[^0-9a-fA-F]/g, '');
  const r = [];
  for (let i = 0; i + 1 < limpio.length; i += 2) r.push(parseInt(limpio.substr(i, 2), 16));
  return r;
};
export const aHex = (bytes) => bytes.map((b) => hex(b)).join('');
export const aTexto = (bytes) => bytes.filter((b) => b >= 32 && b < 127).map((b) => String.fromCharCode(b)).join('').trim();

// Errores que el ELM327 escribe en vez de datos.
const ERRORES = [
  [/UNABLE ?TO ?CONNECT/, 'sin-conexion'],
  [/BUS ?INIT.*ERR|BUS ?ERROR/, 'bus'],
  [/BUS ?BUSY/, 'bus-ocupado'],
  [/CAN ?ERROR/, 'can'],
  [/BUFFER ?FULL/, 'buffer'],
  [/FB ?ERROR/, 'fb'],
  [/LV ?RESET|LP ?ALERT|ACT ?ALERT/, 'voltaje'],
  [/STOPPED/, 'interrumpido'],
  [/NO ?DATA/, 'sin-datos'],
  [/^\?$/, 'no-entiende'],
];

export function errorDe(texto) {
  const lineas = texto.toUpperCase().split(/[\r\n]+/).map((l) => l.trim());
  for (const [re, id] of ERRORES) if (lineas.some((l) => re.test(l))) return id;
  return null;
}

/** Separa cada renglón en encabezado y datos. bits: 11 | 29 | 0 (protocolos viejos, 3 bytes + checksum). */
export function tramas(texto, bits) {
  const salida = [];
  for (let l of texto.split(/[\r\n]+/)) {
    l = l.replace(/SEARCHING\.*/i, '').replace(/BUS ?INIT:? ?\.*(OK)?/i, '').replace(/[\s>]/g, '');
    const dañada = /<(RX|DATA)ERROR/i.test(l);
    l = l.replace(/<.*$/, '');
    if (!/^[0-9A-Fa-f]+$/.test(l)) continue;
    if (bits === 11) {
      if (l.length < 5 || l.length % 2 === 0) continue;
      salida.push({ ecu: l.slice(0, 3).toUpperCase(), bytes: aBytes(l.slice(3)), dañada });
    } else if (bits === 29) {
      if (l.length < 10 || l.length % 2) continue;
      salida.push({ ecu: l.slice(0, 8).toUpperCase(), bytes: aBytes(l.slice(8)), dañada });
    } else {
      if (l.length < 10 || l.length % 2) continue;
      const b = aBytes(l);
      salida.push({ ecu: hex(b[2]), bytes: b.slice(3, -1), dañada, viejo: true });
    }
  }
  return salida;
}

/**
 * Arma ISO-TP. ext: true si el primer byte de datos es una subdirección (Toyota 750, BMW 6F1).
 * Devuelve [{ecu, sub, bytes, completa, total}]; si faltan partes, completa=false con lo que sí llegó.
 */
export function armar(lista, ext = false) {
  const abiertos = new Map();
  const listos = [];
  for (const t of lista) {
    if (t.dañada) continue;
    if (t.viejo) { listos.push({ ecu: t.ecu, sub: null, bytes: t.bytes, completa: true, total: t.bytes.length }); continue; }
    const sub = ext ? t.bytes[0] : null;
    const b = ext ? t.bytes.slice(1) : t.bytes;
    if (!b.length) continue;
    const llave = `${t.ecu}/${sub ?? ''}`;
    const tipo = b[0] >> 4;
    if (tipo === 0) {
      const n = b[0] & 0x0f;
      if (n === 0 || n > b.length - 1) continue;
      listos.push({ ecu: t.ecu, sub, bytes: b.slice(1, 1 + n), completa: true, total: n });
    } else if (tipo === 1 && b.length > 2) {
      const total = ((b[0] & 0x0f) << 8) | b[1];
      const m = { ecu: t.ecu, sub, bytes: b.slice(2), completa: false, total, sig: 1 };
      abiertos.set(llave, m);
      listos.push(m);
    } else if (tipo === 2) {
      const m = abiertos.get(llave);
      if (!m || m.rota || m.completa) continue;
      const n = b[0] & 0x0f;
      if (n !== m.sig) { if (n === ((m.sig + 15) & 15)) continue; m.rota = true; continue; }
      m.sig = (m.sig + 1) & 0x0f;
      m.bytes.push(...b.slice(1));
      if (m.bytes.length >= m.total) { m.bytes.length = m.total; m.completa = true; }
    }
  }
  return listos.map(({ sig, rota, ...m }) => m);
}

export const NRC = {
  0x10: 'rechazo general', 0x11: 'servicio no disponible', 0x12: 'función no disponible',
  0x13: 'formato incorrecto', 0x21: 'ocupado, reintentar', 0x22: 'condiciones no correctas',
  0x31: 'dato fuera de rango', 0x33: 'acceso protegido', 0x35: 'llave incorrecta',
  0x78: 'procesando', 0x7e: 'no disponible en esta sesión', 0x7f: 'servicio no disponible en esta sesión',
};
