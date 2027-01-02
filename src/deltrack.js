// DelTrack: el monito del coordinador del proyecto DelTrack. Es un supervisor (nunca se va) y el jefe de los hilos del proyecto.
// No tiene sesión propia que avise: lo que hace sale de sus hilos y del reloj, así que no gasta tokens. No vive en la Oficina
// Terrazas (ahí vive DragTree), pero va seguido y desde ahí coordina. El aviso marca cada hilo con `proyecto: "DelTrack"`
// (relevo/oficina_aviso.py). Aquí van las cuentas (funciones puras, con pruebas en test/); el monito se mueve en oficina.html.

export const ID_DELTRACK = 'sup-deltrack';
const limpio = (t) => String(t ?? '').trim().toLowerCase();

// ¿Es del proyecto? Porque el aviso la marcó (un hilo) o porque su nombre empieza con «DelTrack» (una sesión suelta, como las de la
// laptop, que corren en la carpeta de Drag Tree). Solo al principio: una que nada más lo mencione no es suya.
export const PROYECTO_DELTRACK = 'DelTrack';
export const esDeDelTrack = (r) => !!r && (limpio(r.proyecto) === 'deltrack' || /^\W*del[\s_-]*track\b/i.test(String(r.titulo || r.nombre || '')));

// Sus hilos: las sesiones visitantes de su proyecto. `ajeno` quita las que ya tienen otro jefe (las de arrancones son de DragTree).
export function hilosDe(lista, proyecto, ajeno = () => false) {
  const p = limpio(proyecto);
  return p ? (Array.isArray(lista) ? lista : []).filter((r) => r && r.rol === 'visitante' && limpio(r.proyecto) === p && !ajeno(r)) : [];
}

export const RATO_DELTRACK = 5 * 60000, TURNO_HILO = 30000;
// De cada diez ratos sin hilos, seis en la Oficina Terrazas.
const LIBRE = [['terrazas', 'Revisando el avance del proyecto'], ['terrazas', 'Platicando con DragTree'], ['centro de pensado', 'Repasando las notas del proyecto'],
  ['terrazas', 'Viendo el carro'], ['escritorio', 'Ordenando los pendientes'], ['terrazas', 'Planeando lo que sigue'], ['descanso', 'Tomando un café'],
  ['terrazas', 'Revisando tiempos'], ['sala de juntas', 'Preparando la junta'], ['terrazas', 'Esperando tu siguiente encargo']];
const NOCHE = [['descanso', 'Descansando'], ['descanso', 'Descansando'], ['terrazas', 'Cerrando los pendientes']];
const corto = (t, n) => { const s = String(t || '').trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; };

// Qué hace ahorita. `hilos`: los que están trabajando, [{ nombre, actividad }]. `abierta`: la oficina está en horario.
export function planDelTrack(hilos, ahora, abierta = true) {
  if (hilos.length) {
    const n = hilos.length, vuelta = Math.floor(ahora / TURNO_HILO), r = hilos[Math.floor(vuelta / 2) % n];
    const actividad = vuelta % 2 ? `${r.nombre}: ${r.actividad || 'trabajando'}` : n === 1 ? 'Coordinando: ' + r.nombre : `Coordinando ${n} hilos`;
    return { area: 'terrazas', actividad: corto(actividad, 60), coordina: true };
  }
  const tabla = abierta ? LIBRE : NOCHE;
  const [area, actividad] = tabla[Math.floor(ahora / RATO_DELTRACK) % tabla.length];
  return { area, actividad, coordina: false };
}
