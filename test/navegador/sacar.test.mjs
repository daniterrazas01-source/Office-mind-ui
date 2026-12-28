// «Sacar de la oficina»: la sesión se va con sus agentes, sigue fuera al volver a abrir y regresa sola cuando se vuelve a usar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { abrir, sesion, quieta, agente } from './_oficina.mjs';

const VIEJO = '2026-12-28T19:00:00.000Z', viejo = { actualizado: VIEJO, ultima_actividad: VIEJO };
const abreFicha = (o, id) => o.p.evaluate((i) => { const D = window.oficinaDepurar; D.fichaAgente(D.agentes.get(i)); }, id);
const guardado = (o) => o.p.evaluate(() => localStorage.getItem('oficina.retiradas'));

test('la que se saca se va con sus agentes, sigue fuera al volver a abrir y regresa al usarla', async () => {
  let gente = [quieta('vieja', viejo), agente('vieja', 'a', viejo), sesion('otra')]; const o = await abrir({ relevo: () => gente }); await o.pasar(4);
  assert.ok(await o.quien('ses-vieja')); await abreFicha(o, 'ses-vieja'); await o.p.click('#botonSacar'); await o.pasar(60);
  assert.equal(await o.quien('ses-vieja'), undefined); assert.ok(await o.quien('ses-otra'), 'la otra se queda'); const g = await guardado(o); assert.match(g, /ses-vieja/); assert.deepEqual(await o.fallas(), []); await o.cierra();
  const q = await abrir({ relevo: () => gente, sembrado: { 'oficina.retiradas': g } }); await q.pasar(6); assert.equal(await q.quien('ses-vieja'), undefined, 'al volver a abrir sigue fuera');
  gente = [sesion('vieja'), sesion('otra')]; await q.pasar(10); assert.ok(await q.quien('ses-vieja'), 'se volvió a usar y no regresó'); assert.equal(await guardado(q), '[]'); assert.deepEqual(await q.fallas(), []); await q.cierra();
});
test('se puede regresar a mano; los que viven en la oficina no traen el botón', async () => {
  const o = await abrir({ relevo: [quieta('vieja', viejo)], ancho: 390, alto: 800, movil: true, sembrado: { 'oficina.retiradas': '{mal' } }); await o.pasar(4);
  for (const id of ['sup-calleros', 'monito-nitro', 'droide-bb8']) { await abreFicha(o, id); assert.equal(await o.p.locator('#botonSacar').count(), 0, id); }
  await abreFicha(o, 'ses-vieja'); await o.p.click('#botonSacar'); await o.pasar(4); await o.p.click('[data-regresa]'); await o.pasar(4);
  assert.notEqual((await o.quien('ses-vieja')).fase, 'saliendo'); assert.deepEqual(await o.fallas(), []); await o.cierra();
});
