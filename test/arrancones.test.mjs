import test from 'node:test';
import assert from 'node:assert/strict';
import { esDeArrancones, alPendiente, novedades, CADA_OJEADA, DURA_OJEADA } from '../src/arrancones.js';

test('son de DragTree las sesiones de la aplicación y de arrancones, y ninguna otra', () => {
  for (const r of [{ nombre: 'Reglas Drag Tree', proyecto: 'dragtrim' }, { nombre: 'Sesión nueva', proyecto: 'dragtrim' }, { nombre: 'Diseño de drag tree (ui)' }, { titulo: 'Drag3' }, { nombre: 'Race 1 vs 1', titulo: 'Arrancón 1 vs 1' }, { titulo: 'Calculadora Rooster Racing' }]) assert.ok(esDeArrancones(r), JSON.stringify(r));
  for (const r of [{ nombre: 'Fondos de pantalla', proyecto: 'Office-mind-ui' }, { nombre: 'Videos DaVinci' }, { nombre: 'Drag and drop' }, { nombre: 'Red Infinitum' }, {}, null]) assert.ok(!esDeArrancones(r), JSON.stringify(r));
});

test('al pendiente, no encima: una ojeada corta cada cuatro minutos y lo demás en lo suyo', () => {
  const una = [{ nombre: 'Reglas Drag Tree', actividad: 'Corriendo las pruebas', agentes: 3 }], t = 1000 * CADA_OJEADA;
  assert.equal(alPendiente(una, t), 'Reglas Drag Tree: Corriendo las pruebas');
  assert.equal(alPendiente(una, t + DURA_OJEADA), 'Al pendiente: Reglas Drag Tree y 3 agentes');
  assert.doesNotMatch(alPendiente(una, t + 2 * DURA_OJEADA), /Reglas/);
  assert.equal(alPendiente([...una, { nombre: 'Drag3' }], t + DURA_OJEADA), 'Al pendiente: 2 sesiones y 3 agentes');
  assert.equal(alPendiente([{ nombre: 'Drag3' }], t + DURA_OJEADA), 'Al pendiente: Drag3');
  assert.ok(alPendiente([{ nombre: 'Drag3', actividad: 'x'.repeat(200) }], t).length <= 60);
});

test('se entera cuando alguien empieza o termina, aunque ya no quede nadie', () => {
  const a = new Map([['1', 'Drag3']]), nada = new Map();
  assert.match(novedades(nada, a), /Ya empezó Drag3/); assert.match(novedades(a, nada), /Ya terminó Drag3/); assert.equal(novedades(a, a), '');
  assert.match(alPendiente([], 5000, { cuando: 1000, texto: 'Ya terminó Drag3' }), /Ya terminó/);
  assert.equal(alPendiente([], 60000, { cuando: 1000, texto: 'Ya terminó Drag3' }), '');
});
