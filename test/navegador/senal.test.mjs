// Mala señal, regresar de otra app y abrir con lo último que se supo: nadie desaparece ni entra caminando si ya estaba.
import test from 'node:test';
import assert from 'node:assert/strict';
import { abrir, sesion, quieta } from './_oficina.mjs';

const RENDER = sesion('render', { proyecto: 'EDICION DE VIDEO', actividad: 'Renderizando el video' }), GENTE = [RENDER, sesion('codigo'), quieta('uno'), quieta('dos')];
const puestos = async (o) => (await o.lista()).filter((a) => /^ses-/.test(a.id) && a.fase === 'trabajando').length;
const siguen = async (o) => (await o.lista()).filter((a) => /^ses-/.test(a.id) && a.fase !== 'saliendo').length;   // aunque alguien ande dando un paseo
const pantalla = (o) => o.p.evaluate(() => window.oficinaDepurar.enDiseno().length > 0 || window.oficinaDepurar.trabajandoEn('diseno aux 3'));

test('si el primer aviso tarda, al llegar todos salen ya en su lugar', async () => {
  const o = await abrir({ relevo: GENTE, demora: 12 }); await o.pasar(10); assert.equal(await puestos(o), 0); assert.equal(await pantalla(o), false, 'ninguna pantalla prendida sin nadie');
  await o.pasar(6); assert.equal(await puestos(o), 4); assert.deepEqual(await o.fallas(), []); await o.cierra();
});
test('si el primer aviso falla se vuelve a pedir pronto', async () => {
  const o = await abrir({ relevo: (s, n) => (n === 1 ? null : GENTE) }); await o.pasar(9); assert.equal(await puestos(o), 4); await o.cierra();
});
test('al regresar de otra app nadie se borra, y quien empezó a trabajar ya está ahí con su pantalla', async () => {
  for (const [fuera, demora] of [[30, 0], [900, 8]]) {
    let trabaja = false; const o = await abrir({ relevo: () => (trabaja ? GENTE : [quieta('render', { proyecto: 'EDICION DE VIDEO' }), ...GENTE.slice(1)]) }); await o.pasar(4); assert.equal(await puestos(o), 4);
    trabaja = true; o.demora = demora; await o.irse(fuera); let menos = 9; await o.pasar(demora + 5, { cada: async () => { menos = Math.min(menos, await siguen(o)); } });
    assert.equal(menos, 4, 'siempre se vieron los cuatro'); const r = await o.quien('ses-render'); assert.equal(r.area + ' ' + r.fase, 'diseno aux 3 trabajando'); assert.equal(await pantalla(o), true); await o.cierra();
  }
});
test('sin señal se quedan las que ya había, y el letrero lo dice', async () => {
  const o = await abrir({ relevo: GENTE }); await o.pasar(4); assert.equal(await o.senal(), 'EN VIVO'); o.conSenal = false; await o.pasar(240, { paso: 2 });
  assert.equal(await puestos(o), 4); assert.equal(await o.senal(), 'SIN SEÑAL'); o.conSenal = true; await o.pasar(20); assert.equal(await o.senal(), 'EN VIVO'); await o.cierra();
});
test('abre de una vez con lo último que se supo, y luego se pone al corriente sin que nadie camine', async () => {
  const antes = await abrir({ relevo: GENTE }); await antes.pasar(4); const guardado = await antes.p.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([k]) => /^oficina\.ultimo/.test(k)))); await antes.cierra();
  assert.ok(Object.keys(guardado).length >= 3, 'guardó lo último');
  const o = await abrir({ hora: '14:10:00', relevo: [quieta('render', { proyecto: 'EDICION DE VIDEO' }), sesion('codigo'), quieta('uno'), sesion('nueva')], demora: 6, sembrado: guardado }); await o.pasar(0.8);
  assert.equal(await puestos(o), 4); assert.ok(await o.quien('ses-dos')); await o.pasar(9); const l = (await o.lista()).filter((a) => /^ses-/.test(a.id));
  assert.deepEqual(l.map((a) => a.id.slice(4)).sort(), ['codigo', 'nueva', 'render', 'uno']); assert.ok(l.every((a) => a.fase === 'trabajando')); assert.equal(l.find((a) => a.id === 'ses-render').area, 'lounge de diseno'); assert.deepEqual(await o.fallas(), []); await o.cierra();
});
