// Los droides se organizan alrededor de su batería: ir a cargar, no salir si no alcanza, enchufarse y ayudar a quien se quedó sin pila.
import test from 'node:test';
import assert from 'node:assert/strict';
import { abrir, sesion, agente } from './_oficina.mjs';

const pon = (o, id, n) => o.p.evaluate(([i, v]) => { window.oficinaDepurar.agentes.get(i).bateria = v; }, [id, n]);
const ve = (o, id) => o.p.evaluate((i) => { const a = window.oficinaDepurar.agentes.get(i); return { n: a.bateria, fase: a.fase, estado: a.d ? a.d.estado : '', caido: !!a.caido, cable: !!a.cable, droide: !!a.droide, turno: a.turno ? a.turno.estado : '', casa: !!a.casaDroide && a.lugar === a.casaDroide, texto: a.textoPendiente }; }, id);
const hasta = async (o, id, cumple, seg) => { for (let s = 0; s < seg; s += 4) { const a = await ve(o, id); if (cumple(a)) return a; await o.pasar(4); } return ve(o, id); };

test('BB-8 con poca pila se va a su base, carga y dice cuánto le falta', async () => {
  const o = await abrir({ hora: '11:15:00' }); await o.pasar(2); await pon(o, 'droide-bb8', 14);
  let b = await hasta(o, 'droide-bb8', (a) => a.estado === 'cargando' && a.fase === 'trabajando', 80); assert.equal(b.estado, 'cargando'); const n = b.n;
  await o.pasar(12); b = await ve(o, 'droide-bb8'); assert.ok(b.n > n, `no subió: ${n} → ${b.n}`); assert.match(b.texto, /^Cargando: lleno en/);
  await pon(o, 'droide-bb8', 98.9); b = await hasta(o, 'droide-bb8', (a) => a.estado === 'paseando', 60); assert.equal(b.estado, 'paseando', 'ya lleno, sale'); assert.deepEqual(await o.fallas(), []); await o.cierra();
});
test('de noche, el que se queda con poca pila deja su tarea, se carga en su alcoba y regresa a trabajar', async () => {
  const o = await abrir({ hora: '22:00:00' }), id = 'droide-k2so'; await o.pasar(40); assert.notEqual((await ve(o, id)).turno, ''); await pon(o, id, 15);
  let a = await hasta(o, id, (x) => x.casa && x.fase === 'trabajando', 100); assert.ok(a.casa, 'no se fue a cargar: ' + JSON.stringify(a)); await o.pasar(8); assert.ok((await ve(o, id)).n > a.n);
  await pon(o, id, 99.5); a = await hasta(o, id, (x) => !!x.turno, 60); assert.ok(a.turno, 'ya lleno, no volvió a su turno'); assert.deepEqual(await o.fallas(), []); await o.cierra();
});
test('a quien se queda sin pila a medio camino BB-8 le pasa corriente', async () => {
  const o = await abrir({ hora: '22:00:00' }), id = 'droide-chopper'; await o.pasar(12);
  await hasta(o, id, (x) => x.fase === 'trabajando' && x.turno === 'hace', 60); await pon(o, id, 0);
  let a = await hasta(o, id, (x) => x.caido, 12); assert.ok(a.caido, 'no se apagó: ' + JSON.stringify(a));
  a = await hasta(o, 'droide-bb8', (x) => x.estado === 'ayudando', 12); assert.equal(a.estado, 'ayudando');
  a = await hasta(o, id, (x) => !x.caido, 110); assert.ok(!a.caido && a.n >= 25, 'no lo levantó BB-8: ' + JSON.stringify(a)); assert.deepEqual(await o.fallas(), []); await o.cierra();
});
test('ayudando a una sesión no la deja: se enchufa ahí mismo', async () => {
  const o = await abrir({ hora: '11:15:00', relevo: [sesion('x'), agente('x', 'a'), agente('x', 'b')] }); await o.pasar(45);
  const id = await o.p.evaluate(() => { const a = window.oficinaDepurar.astros().find((q) => !q.droide); return a && a.id; }); assert.ok(id, 'ningún droide tomó el puesto');
  await pon(o, id, 18); await o.pasar(8); const a = await ve(o, id); assert.ok(a.cable && !a.droide && a.n > 18, JSON.stringify(a)); await o.recorrer(); assert.deepEqual(await o.fallas(), []); await o.cierra();
});
test('con la memoria dañada o de otra versión, la oficina abre igual', async () => {
  for (const v of ['{', '[]', '{"t":"x","q":{"bb8":null,"r2":{"n":"NaN"},"otro":{"n":5}}}']) {
    const o = await abrir({ hora: '11:15:00', sembrado: { 'oficina.baterias': v } }); await o.pasar(2); const b = await ve(o, 'droide-bb8'); assert.ok(b.n >= 0 && b.n <= 100); assert.deepEqual(await o.fallas(), []); await o.cierra();
  }
});
