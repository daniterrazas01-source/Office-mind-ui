// Sesiones y agentes que llegan, cambian y se van al azar, mientras la vista recorre toda la oficina. Lo que nunca debe pasar:
// alguien trabajando sin verse, una pantalla prendida sin nadie, un lugar apartado por quien ya no está, alguien atorado o un dibujo que falla.
import test from 'node:test';
import assert from 'node:assert/strict';
import { abrir, sesion, agente } from './_oficina.mjs';

const HACE = ['Renderizando el video', 'Exportando el video', 'Editando index.html', 'Leyendo el código', 'Buscando en internet', 'Coordinando a sus agentes', 'Editando el video en DaVinci', 'Generando imagen con Higgsfield', 'Modelando una pieza en 3D', 'Pensando el plan'];
const AREA = ['escritorio', 'biblioteca', 'internet', 'sala de juntas', 'centro de pensado', 'descanso', 'diseno aux 3', 'almacen', 'cerebro delta'];
const EQUIPO = [['Calleros — Laptop', 'laptop'], ['Laptop 2', 'laptop'], ['Claude en la nube', 'nube']];
function mundo(s) {
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647, de = (l) => l[Math.floor(r() * l.length)];
  const S = ['Estilos de animación', 'Editor de video', 'Drag Tree', 'Datalog', 'Fondos animados', 'App de capacitación', 'Clipping gta', 'Calleros', 'Rust', 'Escáner'].map((nombre, i) => ({ vivo: r() < 0.6, n: 0, q: sesion('s' + i, { nombre, titulo: nombre, equipo: EQUIPO[i % 3][0], dispositivo: EQUIPO[i % 3][1], proyecto: i % 4 ? 'x' : 'EDICION DE VIDEO', modelo: de(['opus', 'haiku', 'sonnet', 'fable', 'otro', null]), esfuerzo: de(['low', 'medium', 'high', 'xhigh', 'max', undefined]) }) }));
  return () => { const l = []; for (const x of S) {
    if (r() < 0.3) { const t = r() < 0.6; Object.assign(x.q, t ? { estado: 'trabajando', actividad: de(HACE), area: de(AREA) } : { estado: 'esperando', actividad: 'Esperando instrucciones', area: 'descanso' }); }
    if (r() < 0.08) x.vivo = !x.vivo; if (r() < 0.2) x.n = Math.floor(r() * 5);
    if (x.vivo) { l.push({ ...x.q }); for (let i = 0; i < x.n; i++) l.push(agente(x.q.id.slice(4), 'g' + i, { area: de(AREA), actividad: de(HACE), equipo: x.q.equipo, dispositivo: x.q.dispositivo })); }
  } return l; };
}
for (const [semilla, hora] of [[11, '10:00:00'], [12, '16:00:00'], [13, '22:00:00'], [14, '03:30:00']]) test(`revoltijo ${semilla} a las ${hora.slice(0, 5)}`, async () => {
  const o = await abrir({ hora, semilla, relevo: mundo(semilla), ancho: 1000, alto: 800 }), malos = new Map(), quieto = new Map(); let n = 0;
  await o.pasar(150, { paso: 0.5, cada: async (t) => {
    const v = await o.p.evaluate((n) => {
      const D = window.oficinaDepurar, m = [], A = [...D.agentes.values()], E = document.getElementById('escenario'); E.style.scrollBehavior = 'auto'; E.scrollTo((n % 3) * E.scrollWidth / 3, (Math.floor(n / 3) % 5) * E.scrollHeight / 5);
      for (const a of A) { if (a.droide) continue; const q = `${a.id} (${a.areaDestino}, ${a.fase})`;
        if (a.fase === 'trabajando' && a.bajo) m.push('trabaja escondido: ' + q); if (!isFinite(a.x) || !isFinite(a.y)) m.push('sin posición: ' + q);
        if (a.fase === 'trabajando' && (!a.lugar || Math.hypot(a.x - a.lugar.x, a.y - a.lugar.y) > 2)) m.push('fuera de su lugar: ' + q); }
      for (const [ar, l] of Object.entries(D.OCUPA)) l.forEach((id, i) => { if (!id) return; const a = D.agentes.get(id); if (!a) m.push(`lugar de nadie: ${ar}/${i} ${id}`); else if (a.lugar !== D.LUGARES[ar][i]) m.push(`lugar de otro: ${ar}/${i} ${id}`); });
      for (const [ar, i] of [['diseno aux 3', 0], ['diseno aux 3', 1], ['diseno aux 1', 0], ['diseno aux 1', 1], ['centro de diseno', 0], ['centro de diseno', 1]]) if (D.ocupadoLugar(ar, i) && !A.some((a) => !a.bajo && a.fase === 'trabajando' && a.lugar === D.LUGARES[ar][i])) m.push(`pantalla sin nadie: ${ar}/${i}`);
      if (D.enDiseno().some((a) => a.fase !== 'trabajando')) m.push('la pantalla grande se prendió por quien va en camino');
      return { m, p: A.filter((a) => !a.droide && a.fase !== 'trabajando').map((a) => [a.id, `${a.x},${a.y},${a.fase}`]) };
    }, n++);
    for (const x of v.m) if (!malos.has(x)) malos.set(x, t);
    const van = new Map(v.p); for (const id of [...quieto.keys()]) if (!van.has(id)) quieto.delete(id);
    for (const [id, k] of van) { const q = quieto.get(id); if (!q || q.k !== k) quieto.set(id, { k, t }); else if (t - q.t > 5) malos.set('atorado: ' + id, t); }
  } });
  assert.deepEqual([...malos].map(([k, t]) => `${k} a los ${t.toFixed(1)} s`), []); assert.deepEqual(await o.fallas(), []); await o.cierra();
});
