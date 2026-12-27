// La noche: quién duerme, la alarma de los droides y su turno, y los cambios al cerrar y al abrir.
import test from 'node:test';
import assert from 'node:assert/strict';
import { abrir, sesion, agente } from './_oficina.mjs';
import { zonaDe } from '../../src/mantenimiento.js';

const droides = async (o) => (await o.lista()).filter((a) => a.astro);
test('a las 3 de la mañana los cuatro agentes duermen, cada quien en su cama', async () => {
  const o = await abrir({ hora: '03:00:00' }); await o.pasar(4); const l = await o.lista();
  for (const [id, cama] of [['monito-nitro', 'nitro'], ['monito-pole', 'pole'], ['ayudante-de-calleros', 'ayudante-de-calleros'], ['vigia-de-calleros', 'vigia-de-calleros']]) assert.equal(l.find((a) => a.id === id).cama, cama, id);
  assert.deepEqual(await o.fallas(), []); await o.cierra();
});
test('si alguien trabaja en diseño de madrugada, se levantan solo el Ayudante y el Vigía', async () => {
  const o = await abrir({ hora: '03:00:00', relevo: [sesion('video', { proyecto: 'EDICION DE VIDEO', actividad: 'Editando el video' })] }); await o.pasar(40); const l = await o.lista(), de = (id) => l.find((a) => a.id === id);
  assert.equal(de('ayudante-de-calleros').cama + de('vigia-de-calleros').cama, ''); assert.equal(de('vigia-de-calleros').area, 'sala de juntas'); assert.equal(de('monito-nitro').cama, 'nitro'); await o.cierra();
});
test('al entrar de noche los droides duermen, suena la alarma y cada quien se va a su zona', async () => {
  const o = await abrir({ hora: '22:00:00' }), alarma = () => o.p.evaluate(() => !!window.oficinaDepurar.suenaAlarma()); await o.pasar(1); assert.ok((await droides(o)).every((a) => !a.turno && a.fase === 'trabajando'));
  await o.pasar(2.4); assert.equal(await alarma(), true); await o.pasar(36); assert.equal(await alarma(), false); const d = await droides(o); assert.equal(d.length, 7);
  for (const a of d) assert.ok(zonaDe(a.astro).tareas.some((t) => t.cuarto === a.turno), `${a.nombre} anda en ${a.turno || 'su alcoba'}`);
  await o.recorrer();
  await o.irse(60); await o.pasar(2); assert.equal(await alarma(), false, 'un minuto fuera: siguen'); await o.irse(600); await o.pasar(3); assert.equal(await alarma(), true, 'diez minutos: otra vez'); assert.deepEqual(await o.fallas(), []); await o.cierra();
});
test('si una sesión pide agentes, el droide suelta su tarea y se va con ella; luego regresa', async () => {
  let pide = false; const o = await abrir({ hora: '22:00:00', relevo: () => (pide ? [sesion('x'), ...['a', 'b', 'c', 'd'].map((k) => agente('x', k))] : []) }); await o.pasar(35); pide = true; await o.pasar(50);
  let d = await droides(o); const van = d.filter((a) => !a.droide); assert.equal(van.length, 2); for (const a of van) { assert.equal(a.area, 'biblioteca'); assert.equal(a.turno, ''); }
  pide = false; await o.pasar(60); d = await droides(o); assert.ok(d.every((a) => a.droide)); assert.deepEqual(await o.fallas(), []); await o.cierra();
});
test('al cerrar salen a su turno y al abrir regresan todos al taller', async () => {
  const c = await abrir({ hora: '19:29:30' }); await c.pasar(25); assert.ok((await droides(c)).every((a) => !a.turno)); await c.pasar(50); assert.ok((await droides(c)).filter((a) => a.turno).length >= 6); await c.cierra();
  const a = await abrir({ hora: '05:59:00' }); await a.pasar(50); assert.ok((await droides(a)).some((q) => q.turno)); await a.pasar(50); assert.ok((await droides(a)).every((q) => !q.turno && q.area === 'taller 2')); assert.deepEqual(await a.fallas(), []); await a.cierra();
});
