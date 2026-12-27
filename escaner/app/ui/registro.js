// Bitácora que sobrevive a cerrar la app: qué pasó con la conexión y los últimos comandos antes de cada corte.
import { leer, guardar, Emisor } from './base.js';
import { eventos, porQueAbrio } from './nativo.js';

export const VERSION = '1.4.1';
const l = leer('registro', []);
export function registrar(que, detalle = '') {
  l.push(`${new Date().toISOString().slice(0, 19).replace('T', ' ')} ${que}${detalle ? ': ' + detalle : ''}`);
  if (l.length > 900) l.splice(0, l.length - 700);
  guardar('registro', l);
}
/** Pega los últimos comandos. El VIN se queda fuera. */
export function anexar(elm, n = 40) {
  const base = elm.bitacora.at(-1)?.t || 0;
  for (const b of elm.bitacora.slice(-n)) l.push(`    ${((b.t - base) / 1000).toFixed(2)}s ${b.cmd} -> ${/^(0902|22F190)/.test(b.cmd) && /\d{6}/.test(b.r) ? `(VIN, ${b.r.split('\n').length} renglones)` : b.r.replace(/\n/g, ' | ').slice(0, 120)} (${b.ms} ms)`);
  guardar('registro', l);
}
export const registro = () => [...l];
export const textoRegistro = () => [`Sonda ${VERSION}`, navigator.userAgent, '', ...l].join('\n');

// Si la app se cerró de golpe a media sesión, queda escrito.
const latido = leer('latido', null);
/** La app se reinició a media sesión: hay que volver a conectar sin que el usuario haga nada. */
export const seReinicio = !!latido && Date.now() - latido < 30000;
registrar('Abre la app', `${VERSION}, ${porQueAbrio()}${seReinicio ? '. SE REINICIÓ A MEDIA SESIÓN' : ''}`);
eventos.al('sistema', (t) => registrar('Android', t));
const vistos = new Set();
const error = (de, e) => vistos.has(de + e) || vistos.add(de + e) && registrar(`Error en ${de}`, String(e?.stack || e).split('\n').slice(0, 3).join(' < ').slice(0, 300));
Emisor.alFallar = (ev, e) => { console.error(ev, e); error(`pantalla (${ev})`, e); };
addEventListener('error', (e) => error('la app', e.error || e.message));
addEventListener('unhandledrejection', (e) => { if (!e.reason?.id) error('la app', e.reason); });
export const latir = (si) => guardar('latido', si ? Date.now() : null);
