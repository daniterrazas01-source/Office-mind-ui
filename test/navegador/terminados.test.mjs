// Un hilo que ya terminó se va a sentar, aunque de su agente no haya llegado el aviso de que acabó.
import test from 'node:test';
import assert from 'node:assert/strict';
import { abrir, sesion, quieta, agente } from './_oficina.mjs';

test('la que terminó se sienta y su agente rezagado se va', async () => {
  const hace = (s) => new Date(Date.parse('2026-12-28T14:00:00-06:00') - s * 1000).toISOString(), t = (s) => ({ actualizado: hace(s), ultima_actividad: hace(s) });
  let gente = [sesion('sonda', { proyecto: 'DelTrack' }), agente('sonda', 'a')];
  const o = await abrir({ relevo: () => gente }); await o.pasar(10);
  try {
  const ayudan = async () => (await o.lista()).filter((a) => a.astro && !a.droide).length;   // los agentes de DelTrack son droides
  assert.equal(await ayudan(), 1);
  gente = [quieta('sonda', { proyecto: 'DelTrack', ...t(5) }), agente('sonda', 'a', t(40))]; await o.pasar(60);
  assert.equal((await o.quien('ses-sonda')).area, 'descanso'); assert.equal(await ayudan(), 0, 'el agente rezagado sigue ahí');
  assert.doesNotMatch((await o.quien('sup-deltrack')).texto, /Coordinando/);
  gente = [quieta('sonda', { proyecto: 'DelTrack', ...t(5) }), agente('sonda', 'b')]; await o.pasar(20);
  assert.equal(await ayudan(), 1, 'un agente que avisa después sí sigue trabajando');
  assert.deepEqual(await o.fallas(), []);
  } finally { await o.cierra(); }
});
