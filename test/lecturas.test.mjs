import test from 'node:test';
import assert from 'node:assert/strict';
import { fuentes } from '../src/lecturas.js';

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

test('una dirección lenta no detiene a las demás, y avisa cuando llega', async () => {
  let aviso = 0; const L = fuentes(async (u) => { await dormir(u === 'lenta' ? 60 : 1); return u; });
  const t0 = Date.now(), [a, b] = await Promise.all([L.traer('a', 'rapida'), L.traer('b', 'lenta', { paciencia: 15, alLlegar: () => { aviso++; } })]);
  assert.deepEqual([a, b], ['rapida', null]); assert.ok(Date.now() - t0 < 50);
  await L.traer('b', 'lenta', { paciencia: 5, alLlegar: () => { aviso++; } });          // otra vuelta mientras sigue en camino: no la pide dos veces
  await dormir(80); assert.equal(aviso, 1);
  assert.equal(await L.traer('b', 'lenta', { cada: 10000 }), 'lenta');
});

test('si una dirección falla se usa lo último que se supo, por un rato', async () => {
  let hora = 1000, bien = true; const L = fuentes(async () => { if (!bien) throw new Error('caída'); return 'dato'; }, () => hora);
  assert.equal(await L.traer('x', 'u'), 'dato'); assert.equal(L.ultima('x', 'otra'), 1000);
  bien = false; hora = 60000; assert.equal(await L.traer('x', 'u'), 'dato'); assert.equal(L.ultima('x'), 1000);   // la señal no se hace pasar por nueva
  hora = 300000; assert.equal(await L.traer('x', 'u'), null);
  assert.equal(await L.traer('x', 'u', { vigente: Infinity }), 'dato');
});

test('a la que falla no se le insiste en cada vuelta', async () => {
  let hora = 1000, veces = 0; const L = fuentes(async () => { veces++; throw new Error('429'); }, () => hora);
  for (const h of [1000, 4000, 9000, 12000]) { hora = h; assert.equal(await L.traer('t', 'u', { cada: 60000 }), null); }
  assert.equal(veces, 2);
});

test('lo que cambia poco se pide de vez en cuando; sin dirección no se pide', async () => {
  let hora = 1000, veces = 0; const L = fuentes(async () => ++veces, () => hora);
  for (const h of [1000, 16000, 31000, 61500]) { hora = h; await L.traer('m', 'u', { cada: 60000 }); }
  assert.equal(veces, 2); assert.equal(await L.traer('n', undefined), null);
});
