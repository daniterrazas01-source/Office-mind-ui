// Un hilo que ya terminó se va a sentar, aunque de su agente no haya llegado el aviso de que acabó.
import test from 'node:test';
import assert from 'node:assert/strict';
import { abrir, sesion, quieta, agente } from './_oficina.mjs';

const hace = (s) => new Date(Date.parse('2026-12-28T14:00:00-06:00') - s * 1000).toISOString(), t = (s) => ({ actualizado: hace(s), ultima_actividad: hace(s) });

test('la que terminó se sienta y su agente rezagado se va', async () => {
  let gente = [sesion('otra'), agente('otra', 'a')];
  const o = await abrir({ relevo: () => gente });
  try {
    await o.pasar(10); assert.ok(await o.quien('ses-otra~a'));
    gente = [quieta('otra', t(5)), agente('otra', 'a', t(40))]; await o.pasar(60);
    assert.equal((await o.quien('ses-otra')).area, 'descanso'); assert.equal(await o.quien('ses-otra~a'), undefined, 'el agente rezagado sigue ahí');
    gente = [quieta('otra', t(5)), agente('otra', 'b')]; await o.pasar(20);
    assert.ok(await o.quien('ses-otra~b'), 'un agente que avisa después sí sigue trabajando');
    assert.deepEqual(await o.fallas(), []);
  } finally { await o.cierra(); }
});

test('en DelTrack, el droide de un agente rezagado regresa al taller', async () => {
  const p = { proyecto: 'DelTrack' }; let gente = [sesion('sonda', p), agente('sonda', 'a')];
  const o = await abrir({ relevo: () => gente }), ayudan = async () => (await o.lista()).filter((a) => a.astro && !a.droide).length;
  try {
    await o.pasar(10); assert.equal(await ayudan(), 1);
    gente = [quieta('sonda', { ...p, ...t(5) }), agente('sonda', 'a', t(40))]; await o.pasar(60);
    assert.equal(await ayudan(), 0); assert.doesNotMatch((await o.quien('sup-deltrack')).texto, /Coordinando/);
    gente = [quieta('sonda', { ...p, ...t(5) }), agente('sonda', 'b')]; await o.pasar(20);
    assert.equal(await ayudan(), 1, 'un agente que avisa después sí sigue trabajando');
    assert.deepEqual(await o.fallas(), []);
  } finally { await o.cierra(); }
});
