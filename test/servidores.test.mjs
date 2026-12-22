// Servidores y Cómputo: cada monito que trabaja prende su rack, y la potencia sale del esfuerzo de verdad.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RACKS, COLORES_RACK, repartirRacks, medirPotencia, origenDe, puntosDe, TIPOS, tipoDeTrabajo, capacidadDe, MUCHO } from '../src/servidores.js';

test('cada quien tiene su rack y lo conserva aunque otros lleguen o se vayan', () => {
  const uno = repartirRacks(new Map(), ['a', 'b', 'c']);
  assert.equal(new Set(uno.values()).size, 3);
  const dos = repartirRacks(uno, ['z', 'b', 'c']);
  assert.equal(dos.get('b'), uno.get('b')); assert.equal(dos.get('c'), uno.get('c'));
  assert.ok(!dos.has('a')); assert.equal(new Set(dos.values()).size, 3);
});
test('sin nadie trabajando no se prende ninguno', () => assert.equal(repartirRacks(new Map([['nitro', 2]]), []).size, 0));
test('quien vuelve a trabajar regresa a su rack, si nadie lo tomó', () => {
  const antes = new Map([['nitro', 5]]);
  assert.equal(repartirRacks(antes, ['x', 'nitro']).get('nitro'), 5);
  assert.notEqual(repartirRacks(new Map([['nitro', 5], ['x', 5]]), ['x', 'nitro']).get('nitro'), 5);
});
test('con más de ocho trabajando se comparten parejo y nadie se queda sin rack', () => {
  const r = repartirRacks(new Map(), Array.from({ length: 11 }, (_, i) => 'm' + i));
  assert.equal(r.size, 11);
  const n = Array(RACKS).fill(0); for (const k of r.values()) n[k]++;
  assert.ok(Math.max(...n) === 2 && Math.min(...n) === 1);
});
test('el color de la onda sale del tipo de trabajo', () => {
  const casos = { 'Editando login.js': 'codigo', 'Correr pruebas y armar el artefacto': 'codigo', 'Leyendo el mensaje': 'lectura', 'Buscando en internet precios': 'internet', 'Buscando noticias': 'internet',
    'Renderizando el video en Blender': 'video', 'Editando corte_01.mp4': 'video', 'Pidiendo ayuda a un ayudante': 'equipo', '': 'calma', 'Trabajando': 'calma', 'Probar los cambios y tomar fotos': 'codigo' };
  for (const [texto, tipo] of Object.entries(casos)) assert.equal(tipoDeTrabajo(texto), tipo, texto);
  assert.equal(new Set(Object.values(TIPOS).map((x) => x[1])).size, Object.keys(TIPOS).length);
});
test('el rack se llena según el esfuerzo, y el morado sale solo de extra alto para arriba', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, undefined].map((e) => capacidadDe(e)), [20, 40, 60, 80, 100, 100, 40]);
  assert.equal(capacidadDe(2, true), 100);
  assert.ok(capacidadDe(3) < MUCHO && capacidadDe(4) >= MUCHO);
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
