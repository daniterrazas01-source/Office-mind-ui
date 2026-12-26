// Bitácora que sobrevive a cerrar la app: qué pasó con la conexión y los últimos comandos antes de cada corte.
import { leer, guardar } from './base.js';

export const VERSION = '1.1';
const l = leer('registro', []);
export function registrar(que, detalle = '') {
  l.push(`${new Date().toISOString().slice(0, 19).replace('T', ' ')} ${que}${detalle ? ': ' + detalle : ''}`);
  if (l.length > 500) l.splice(0, l.length - 400);
  guardar('registro', l);
}
/** Pega los últimos comandos. El VIN se queda fuera. */
export function anexar(elm, n = 40) {
  const base = elm.bitacora.at(-1)?.t || 0;
  for (const b of elm.bitacora.slice(-n)) l.push(`    ${((b.t - base) / 1000).toFixed(2)}s ${b.cmd} -> ${/^(0902|22F190)/.test(b.cmd) ? '(VIN)' : b.r.replace(/\n/g, ' | ').slice(0, 120)} (${b.ms} ms)`);
  guardar('registro', l);
}
export const registro = () => [...l];
export const textoRegistro = () => [`Sonda ${VERSION}`, navigator.userAgent, '', ...l].join('\n');

// Si la app se cerró de golpe a media sesión, queda escrito.
const latido = leer('latido', null);
registrar('Abre la app', VERSION);
if (latido && Date.now() - latido < 20000) registrar('La sesión anterior se cortó porque la app se reinició');
export const latir = (si) => guardar('latido', si ? Date.now() : null);
