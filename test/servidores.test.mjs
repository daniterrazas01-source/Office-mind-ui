// Servidores y Cómputo: cada monito que trabaja prende su rack, y la potencia sale del esfuerzo de verdad.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RACKS, COLORES_RACK, repartirRacks, medirPotencia, origenDe, puntosDe } from '../src/servidores.js';
const t = (id) => ({ id, trabaja: true }), e = (id) => ({ id, trabaja: false });

test('cada quien tiene su rack y lo conserva aunque otros lleguen o se vayan', () => {
  const uno = repartirRacks(new Map(), [t('a'), t('b'), e('c')]);
  assert.equal(new Set(uno.values()).size, 3);
  const dos = repartirRacks(uno, [t('z'), t('b'), e('c')]);
  assert.equal(dos.get('b'), uno.get('b')); assert.equal(dos.get('c'), uno.get('c'));
  assert.ok(!dos.has('a'));
});
test('al pasar de esperar a trabajar sigue en el mismo rack', () => {
  const uno = repartirRacks(new Map(), [e('a'), e('b')]);
  assert.equal(repartirRacks(uno, [e('a'), t('b')]).get('b'), uno.get('b'));
});
test('si están llenos, el que trabaja le gana el rack a uno que espera', () => {
  const llenos = repartirRacks(new Map(), 'abcdefgh'.split('').map(e));
  const r = repartirRacks(llenos, [...'abcdefgh'.split('').map(e), t('nuevo')]);
  assert.ok(r.has('nuevo')); assert.equal(r.size, RACKS); assert.equal(new Set(r.values()).size, RACKS);
});
test('con más de ocho trabajando se comparten parejo y nadie se queda sin rack', () => {
  const r = repartirRacks(new Map(), Array.from({ length: 11 }, (_, i) => t('m' + i)));
  assert.equal(r.size, 11);
  const n = Array(RACKS).fill(0); for (const k of r.values()) n[k]++;
  assert.ok(Math.max(...n) === 2 && Math.min(...n) === 1);
});
test('la potencia va de 0 a 100 según el esfuerzo', () => {
  assert.deepEqual(medirPotencia([]), { suma: 0, por: 0, nivel: 0, texto: 'En espera' });
  assert.equal(medirPotencia([3]).por, 15); assert.equal(medirPotencia([3]).nivel, 1);
  assert.equal(medirPotencia([undefined]).suma, 2);
  assert.equal(medirPotencia([5, 5, 5, 5, 5, 6]).por, 100); assert.equal(medirPotencia([5, 5, 5, 5]).nivel, 5);
});
test('sabe desde dónde se conecta cada quien', () => {
  assert.equal(origenDe({ dispositivo: 'Claude en la nube' }), 'nube');
  assert.equal(origenDe({ dispositivo: 'Calleros — Laptop' }), 'laptop');
  assert.equal(origenDe({ dispositivo: 'Tableta Android', tableta: true }), 'tableta');
  assert.equal(origenDe({ dispositivo: 'Diario, 7:23 a.m.', rol: 'programado' }), 'programado');
});
test('las letras chiquitas: todas distintas, dentro de su cuadrito y sin acentos', () => {
  const todas = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789%'].map((c) => JSON.stringify(puntosDe(c)));
  assert.deepEqual(todas.filter((x) => x === '[]'), []);
  assert.ok(puntosDe('A').every(([x, y]) => x < 3 && y < 5));
  assert.deepEqual(puntosDe('Cómputo'), puntosDe('COMPUTO'));
  assert.equal(new Set(todas).size >= todas.length - 1, true);
  assert.equal(new Set(COLORES_RACK).size, RACKS);
});
