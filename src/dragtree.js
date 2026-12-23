// Las sesiones del proyecto de DragTree (el repositorio `dragtrim`, que se abre desde la tableta). Antes avisaban con un
// archivito en GitHub; ahora avisan al relevo, al momento, como todas las de la nube. Aquí se les pone lo que las hace de
// la tableta (así viven en la Oficina Terrazas) y, si la misma sesión llega por los dos lados, se queda la del relevo.
// Función pura, con pruebas en test/.
const limpio = (t) => String(t ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

export function deLaTableta(agentes) {
  const lista = (Array.isArray(agentes) ? agentes : []).filter((r) => r && typeof r === 'object');
  const suya = (r) => r.relevo && limpio(r.proyecto) === 'dragtrim' && !String(r.id).includes('~');
  const alMomento = lista.filter(suya).map((r) => limpio(r.id).replace(/^ses/, '').slice(0, 8));
  return lista
    .filter((r) => r.relevo || !(String(r.id).startsWith('terrazas-') && alMomento.includes(limpio(r.id).replace(/^terrazas/, ''))))
    .map((r) => (suya(r) ? { ...r, dispositivo: 'tableta-android', origen: 'tableta-android', persona: 'Alberto Terrazas', equipo: '' } : r));
}
