// DragTree supervisa todo lo de arrancones: las sesiones de la aplicación Drag Tree y los agentes que usen, trabajen donde
// trabajen (la nube o una computadora). Lo hace como Calleros de noche: desde su oficina, al pendiente pero no encima.
// Aquí van las cuentas (funciones puras, con pruebas en test/); el monito se mueve en oficina.html.
const limpio = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const DE_ARRANCONES = /drag[ _-]?(tree|trim)|\bdrag ?\d|arrancon|rooster|cuarto de milla|\b1\/[48] de milla/;

// Por su nombre, su título o su carpeta; no por lo que hace en el momento, para que no ande cambiando de jefe.
export function esDeArrancones(r) {
  return !!r && DE_ARRANCONES.test(limpio([r.nombre, r.titulo, r.sesion_nombre, r.proyecto].filter(Boolean).join(' · ')));
}

export const CADA_OJEADA = 4 * 60000, DURA_OJEADA = 40000, DURA_NOVEDAD = 25000;
const corto = (t, n) => { const s = String(t || '').trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; };
const EN_LO_SUYO = ['Afinando la curva de potencia', 'Revisando tiempos', 'Ordenando mis pendientes'];

// Quién empezó y quién paró desde la última vez. `antes` y `van`: Map de id -> nombre.
export function novedades(antes, van) {
  const llegan = [...van].filter(([id]) => !antes.has(id)).map((x) => x[1]), paran = [...antes].filter(([id]) => !van.has(id)).map((x) => x[1]);
  if (llegan.length) return llegan.length === 1 ? `Ya empezó ${llegan[0]}` : `Ya empezaron ${llegan.length}, los voy viendo`;
  if (paran.length) return paran.length === 1 ? `Ya terminó ${paran[0]}` : `Ya terminaron ${paran.length}`;
  return '';
}

// Lo que dice. `suyas`: [{ nombre, actividad, agentes }]. Casi todo el rato anda en lo suyo; cada cuatro minutos le echa un ojo a una.
export function alPendiente(suyas, ahora, novedad = { cuando: 0, texto: '' }) {
  if (novedad.texto && ahora - novedad.cuando < DURA_NOVEDAD) return novedad.texto;
  if (!suyas.length) return '';
  const vuelta = Math.floor(ahora / CADA_OJEADA), en = ahora % CADA_OJEADA, r = suyas[vuelta % suyas.length];
  if (en < DURA_OJEADA) return corto(`${r.nombre}: ${r.actividad || 'trabajando'}`, 60);
  if (Math.floor(en / DURA_OJEADA) % 2) {
    const n = suyas.reduce((s, x) => s + (x.agentes || 0), 0), con = n ? (n === 1 ? ' y su agente' : ` y ${n} agentes`) : '';
    return 'Al pendiente: ' + (suyas.length === 1 ? r.nombre : suyas.length + ' sesiones') + con;
  }
  return EN_LO_SUYO[vuelta % EN_LO_SUYO.length];
}
