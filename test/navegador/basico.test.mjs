// Que abra, que todos lleguen a su lugar y que cada quien esté donde debe.
import test from 'node:test';
import assert from 'node:assert/strict';
import { abrir, sesion, quieta, agente } from './_oficina.mjs';

test('a todos los lugares de la oficina se puede llegar caminando desde la puerta', async () => {
  const o = await abrir();
  const malos = await o.p.evaluate(async () => {
    const D = window.oficinaDepurar, { ZONAS } = await import('./src/mantenimiento.js'), visto = new Set(), k = (x, y) => x + ',' + y, cola = [[D.ENTRADA.tx, D.ENTRADA.ty]]; visto.add(k(...cola[0]));
    while (cola.length) { const [x, y] = cola.pop(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (D.caminable(x + a, y + b) && !visto.has(k(x + a, y + b))) { visto.add(k(x + a, y + b)); cola.push([x + a, y + b]); } }
    const m = []; for (const [area, l] of Object.entries(D.LUGARES)) l.forEach((q, i) => { if (area !== 'taller 2' && !visto.has(k(q.tx, q.ty))) m.push(`${area} lugar ${i}`); });
    for (const z of Object.values(ZONAS)) for (const t of z.tareas) if (!visto.has(k(D.ALA + t.en[0], D.FILA(t.en[1])))) m.push('droide: ' + t.que);
    for (const [area, e] of Object.entries(D.ESTACIONES)) if (area !== 'taller 2' && e.pie && !visto.has(k(e.pie.tx, e.pie.ty))) m.push('estación ' + area);
    return m;
  });
  assert.deepEqual(malos, []); assert.deepEqual(await o.fallas(), []); await o.cierra();
});

const DONDE = [['escribe', { actividad: 'Editando app.js' }, 'escritorio'], ['lee', { area: 'biblioteca', actividad: 'Leyendo el código' }, 'biblioteca'], ['busca', { area: 'internet', actividad: 'Buscando en internet' }, 'internet'],
  ['descansa', { area: 'descanso', actividad: 'Esperando instrucciones', estado: 'esperando' }, 'descanso'], ['render', { proyecto: 'EDICION DE VIDEO', actividad: 'Renderizando el video' }, 'diseno aux 3'], ['edita', { proyecto: 'EDICION DE VIDEO', actividad: 'Editando el video' }, 'diseno aux 1'],
  ['higgs', { actividad: 'Generando un video con Higgsfield' }, 'centro de diseno'], ['tresd', { actividad: 'Modelando una pieza en 3D' }, 'diseno 3d'], ['clipquieto', { proyecto: 'EDICION DE VIDEO', area: 'descanso', actividad: 'Esperando instrucciones', estado: 'esperando' }, 'lounge de diseno']];
test('al abrir ya están todos, cada quien en el cuarto de lo que hace', async () => {
  const o = await abrir({ relevo: DONDE.map(([id, d]) => sesion(id, d)) }); await o.pasar(4);
  for (const [id, , area] of DONDE) { const a = await o.quien('ses-' + id); assert.ok(a, id + ' no aparece'); assert.equal(a.area, area, id); assert.equal(a.fase, 'trabajando', id + ' todavía va en camino'); }
  for (const id of ['sup-calleros', 'sup-dragtree', 'monito-nitro', 'monito-pole', 'droide-bb8', 'droide-r2']) assert.ok(await o.quien(id), id + ' no aparece');
  assert.equal(await o.senal(), 'EN VIVO'); await o.recorrer(); assert.deepEqual(await o.fallas(), []); await o.cierra();
});

test('una sesión nueva entra, trabaja, pide agentes y todos se van cuando acaban', async () => {
  let que = 0; const o = await abrir({ relevo: () => [[], [sesion('nueva', { proyecto: 'EDICION DE VIDEO', actividad: 'Renderizando el video' })], [sesion('nueva', { actividad: 'Coordinando a sus agentes' }), agente('nueva', 'a'), agente('nueva', 'b')], []][que] });
  await o.pasar(4); que = 1; await o.pasar(18); assert.equal((await o.quien('ses-nueva')).fase, 'caminando', 'entra por la puerta'); await o.pasar(32);
  assert.equal((await o.quien('ses-nueva')).fase, 'trabajando'); que = 2; await o.pasar(45);
  assert.equal((await o.lista()).filter((a) => /biblioteca/.test(a.area) && a.fase === 'trabajando' && a.texto === 'Leyendo el código').length, 2, 'los dos agentes, uno de ellos droide');
  que = 3; await o.pasar(75); const l = await o.lista(); assert.ok(!l.some((a) => /^ses-/.test(a.id)), 'ya se fueron'); assert.ok(l.filter((a) => a.astro).every((a) => a.droide), 'los droides quedaron libres');
  assert.deepEqual(await o.fallas(), []); await o.cierra();
});

test('con el cuarto lleno todos caben y se ven', async () => {
  const o = await abrir({ relevo: Array.from({ length: 16 }, (_, i) => quieta('q' + i)).concat(Array.from({ length: 9 }, (_, i) => sesion('r' + i, { proyecto: 'EDICION DE VIDEO', actividad: 'Renderizando el video' }))) }); await o.pasar(4);
  const r = await o.p.evaluate(() => { const v = [...window.oficinaDepurar.agentes.values()].filter((a) => /^ses/.test(a.id)); return { n: v.length, sitios: new Set(v.map((a) => a.x + ',' + a.y)).size }; });
  assert.deepEqual(r, { n: 25, sitios: 25 }); await o.recorrer(); assert.deepEqual(await o.fallas(), []); await o.cierra();
});
