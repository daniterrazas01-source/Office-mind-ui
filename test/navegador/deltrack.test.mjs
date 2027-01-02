// DelTrack: el coordinador del proyecto. Nunca se va, frecuenta la Oficina Terrazas y es el jefe de los hilos de su proyecto.
import test from 'node:test';
import assert from 'node:assert/strict';
import { abrir, sesion, quieta } from './_oficina.mjs';

const hilo = (id, o) => sesion(id, { proyecto: 'DelTrack', ...o });
const abreFicha = (o, id) => o.p.evaluate((i) => { const D = window.oficinaDepurar; D.fichaAgente(D.agentes.get(i)); }, id);

test('coordina a sus hilos desde Terrazas y sale de jefe en su ficha; el de arrancones sigue con DragTree', async () => {
  let gente = [hilo('sonda', { nombre: 'Sonda por USB', titulo: 'Sonda por USB', actividad: 'Editando usb.js' }), hilo('tree', { nombre: 'App Drag Tree', titulo: 'App Drag Tree' }), sesion('otra')];
  const o = await abrir({ relevo: () => gente }); await o.pasar(30);
  const jefe = await o.quien('sup-deltrack');
  assert.equal(jefe.area, 'terrazas'); assert.match(jefe.texto, /Sonda por USB|Coordinando/); assert.doesNotMatch(jefe.texto, /Drag Tree/);
  const deQuien = await o.p.evaluate(() => [...window.oficinaDepurar.agentes.values()].filter((a) => a.id.startsWith('ses-')).map((a) => [a.id, a.aCargo]));
  assert.deepEqual(Object.fromEntries(deQuien), { 'ses-sonda': 'deltrack', 'ses-tree': 'terrazas', 'ses-otra': '' });
  await abreFicha(o, 'ses-sonda'); assert.equal(await o.p.locator('#fcEquipo .eqArriba [data-eq="sup-deltrack"]').count(), 1);
  await abreFicha(o, 'sup-deltrack'); assert.equal(await o.p.locator('#fcEquipo [data-eq="ses-sonda"]').count(), 1); assert.equal(await o.p.locator('#botonSacar').count(), 0);
  assert.equal(await o.p.textContent('#fcEstado'), 'Coordinando');
  gente = [quieta('sonda', { proyecto: 'DelTrack' })]; await o.pasar(20);
  await abreFicha(o, 'ses-sonda'); assert.equal(await o.p.locator('#fcEquipo .eqArriba [data-eq="sup-deltrack"]').count(), 1, 'esperando, sigue siendo su jefe');
  gente = []; await o.pasar(20); assert.notEqual((await o.quien('sup-deltrack')).fase, 'saliendo', 'DelTrack nunca se va');
  assert.deepEqual(await o.fallas(), []); await o.cierra();
});
