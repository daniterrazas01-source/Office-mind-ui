import test from 'node:test';
import assert from 'node:assert/strict';
import { repartirSupervision, puestoParaVer, MAX_JEFE } from '../src/supervision.js';

test('hasta cuatro sesiones las ve el jefe solo; de ahí en adelante, su ayudante', () => {
  assert.equal(MAX_JEFE, 4);
  assert.deepEqual(repartirSupervision([]), { jefe: [], ayudante: [] });
  assert.deepEqual(repartirSupervision(['a', 'b', 'c', 'd']), { jefe: ['a', 'b', 'c', 'd'], ayudante: [] });
  assert.deepEqual(repartirSupervision(['a', 'b', 'c', 'd', 'e', 'f']), { jefe: ['a', 'b', 'c', 'd'], ayudante: ['e', 'f'] });
});

test('el jefe se queda con las que ya traía y, si se desocupa, toma la siguiente', () => {
  assert.deepEqual(repartirSupervision(['e', 'a', 'b', 'c', 'd'], ['a', 'b', 'c', 'd']), { jefe: ['a', 'b', 'c', 'd'], ayudante: ['e'] });
  assert.deepEqual(repartirSupervision(['e', 'f', 'a', 'c', 'd'], ['a', 'b', 'c', 'd']), { jefe: ['a', 'c', 'd', 'e'], ayudante: ['f'] });
});

test('de noche el jefe descansa: todas son del ayudante, y en la mañana vuelve a tomar hasta cuatro', () => {
  const n = repartirSupervision(['a', 'b'], ['a', 'b'], 0);
  assert.deepEqual(n, { jefe: [], ayudante: ['a', 'b'] });
  assert.deepEqual(repartirSupervision(['a', 'b'], n.jefe), { jefe: ['a', 'b'], ayudante: [] });
});

test('el ayudante se para cerca, viendo a la persona, sin tapar ni cruzar paredes', () => {
  const abierto = () => true, de = { tx: 10, ty: 10 };
  const p = puestoParaVer(de, abierto, abierto);
  assert.equal(Math.abs(p.tx - 10) + Math.abs(p.ty - 10), 2);
  assert.ok(p.ty >= 10);
  const der = puestoParaVer(de, abierto, (x, y) => x === 12 && y === 10), abajo = puestoParaVer(de, abierto, (x, y) => x === 10 && y === 12);
  assert.deepEqual([der.dir, abajo.dir], ['izq', 'arriba']);
  assert.equal(puestoParaVer(de, (x) => x <= 10, (x) => x === 12), null);   // hay una pared en medio
  assert.equal(puestoParaVer(de, abierto, () => false), null);
});
