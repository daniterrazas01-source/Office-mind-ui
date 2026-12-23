// DragTree, el supervisor de la Oficina Terrazas, tiene su propia sesión en la computadora de Terrazas (toma
// el puesto con `oficina_aviso.py --monito DragTree` y avisa con el id fijo `ses-dragtree`). Aquí se le pone lo que lo hace de Terrazas, para que
// viva en su cuarto. En la página, "de Terrazas" se marca con el dispositivo `tableta-android`, que fue el primero que hubo.
// Las sesiones de la nube del repositorio `dragtrim` son visitantes normales; si una llega por el relevo y por su archivito
// viejo de GitHub, se queda la del relevo. Función pura, con pruebas en test/.
export const ID_DRAGTREE = 'ses-dragtree';
export const EQUIPO_DRAGTREE = 'Terrazas — Laptop';
const limpio = (t) => String(t ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

export function deLaTableta(agentes) {
  const lista = (Array.isArray(agentes) ? agentes : []).filter((r) => r && typeof r === 'object');
  const alMomento = lista.filter((r) => r.relevo && !String(r.id).includes('~')).map((r) => limpio(r.id).replace(/^ses/, '').slice(0, 8));
  return lista
    .filter((r) => r.relevo || !(String(r.id).startsWith('terrazas-') && alMomento.includes(limpio(r.id).replace(/^terrazas/, ''))))
    .map((r) => (r.relevo && r.id === ID_DRAGTREE
      ? { ...r, dispositivo: 'tableta-android', origen: 'tableta-android', persona: 'Alberto Terrazas', equipo: EQUIPO_DRAGTREE } : r));
}
