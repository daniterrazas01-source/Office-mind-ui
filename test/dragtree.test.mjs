import test from 'node:test';
import assert from 'node:assert/strict';
import { deLaTableta } from '../src/dragtree.js';
import { aplicarReglas, esDelSupervisor } from '../src/reglas.js';

const ahora = Date.parse('2026-12-23T16:00:00Z'), hace = (m) => new Date(ahora - m * 60000).toISOString();
const relevo = { id: 'ses-a65c5199085f', nombre: 'dragtrim', titulo: 'Drag tree', proyecto: 'dragtrim', relevo: true, area: 'biblioteca', estado: 'trabajando', actividad: 'Leyendo CLAUDE.md', dispositivo: 'nube', equipo: 'Claude en la nube', actualizado: hace(0) };
const vieja = { id: 'terrazas-5c92598c', nombre: 'DragTree 5c92', area: 'terrazas', estado: 'esperando', dispositivo: 'tableta-android', actualizado: hace(30000) };
const config = { supervisores: [{ nombre: 'DragTree', titulo: 'dragtree', proyecto: 'dragtrim' }] };

test('lo que avisa Drag Tree al relevo es de la tableta y mueve al monito DragTree', () => {
  const [d, ...otros] = aplicarReglas(config, { agentes: deLaTableta([vieja, relevo]) }, ahora).agentes;
  assert.equal(otros.length, 0);
  assert.equal(d.nombre, 'DragTree');
  assert.equal(d.estado, 'trabajando');
  assert.equal(d.dispositivo, 'tableta-android');
  assert.equal(d.sesion_id, 'ses-a65c5199085f');
});

test('si la misma sesión llega por los dos lados se queda la del relevo; lo demás no se toca', () => {
  const otra = { id: 'ses-1', proyecto: 'fondos', relevo: true, dispositivo: 'nube' };
  const r = deLaTableta([{ ...vieja, id: 'terrazas-a65c5199' }, relevo, otra, { id: 'ses-a65c5199085f~ag1', relevo: true, dispositivo: 'nube' }]);
  assert.deepEqual(r.map((x) => x.id), ['ses-a65c5199085f', 'ses-1', 'ses-a65c5199085f~ag1']);
  assert.equal(r[1], otra);
  assert.equal(r[2].dispositivo, 'nube');
});

test('«Drag tree» separado también es DragTree', () => {
  assert.ok(esDelSupervisor({ titulo: 'dragtree' }, { nombre: 'Diseño de drag tree (ui)' }));
  assert.ok(!esDelSupervisor({ titulo: 'dragtree' }, { nombre: 'Fondos de pantalla' }));
});
