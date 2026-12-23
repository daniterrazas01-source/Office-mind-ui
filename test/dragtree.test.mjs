import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { deLaTableta } from '../src/dragtree.js';
import { aplicarReglas, esDelSupervisor } from '../src/reglas.js';

const ahora = Date.parse('2026-12-23T16:00:00Z'), hace = (m) => new Date(ahora - m * 60000).toISOString();
const config = JSON.parse(fs.readFileSync('config/oficina.json', 'utf8'));
const nueva = { id: 'ses-dragtree', nombre: 'DragTree', titulo: 'DragTree', proyecto: 'DRAGTREE', relevo: true, area: 'biblioteca', estado: 'trabajando', actividad: 'Leyendo', dispositivo: 'laptop', equipo: 'Laptop 2', actualizado: hace(0) };
const nube = { id: 'ses-a65c5199085f', nombre: 'Reglas Drag Tree', titulo: 'Drag tree', proyecto: 'dragtrim', relevo: true, area: 'escritorio', estado: 'trabajando', dispositivo: 'nube', equipo: 'Claude en la nube', actualizado: hace(0) };
const vieja = { id: 'terrazas-a65c5199', nombre: 'DragTree a65c', area: 'terrazas', estado: 'esperando', dispositivo: 'tableta-android', actualizado: hace(3) };
const drag = (agentes) => aplicarReglas(config, { agentes: deLaTableta(agentes) }, ahora).agentes;

test('solo la sesión de la computadora de Terrazas mueve a DragTree', () => {
  const r = drag([nube, nueva]), d = r.find((a) => a.nombre === 'DragTree');
  assert.deepEqual([d.id, d.rol, d.sesion_id, d.estado, d.equipo, d.dispositivo], ['sup-dragtree', 'supervisor', 'ses-dragtree', 'trabajando', 'Terrazas — Laptop', 'tableta-android']);
  const v = r.find((a) => a.id === nube.id);                         // la de la nube es una visitante más
  assert.deepEqual([v.rol, v.dispositivo], ['visitante', 'nube']);
});

test('sin su sesión, DragTree espera en su cuarto aunque trabaje la de la nube', () => {
  const d = drag([nube]).find((a) => a.nombre === 'DragTree');
  assert.ok(d.ausente);
  assert.deepEqual([d.dispositivo, d.equipo], ['tableta-android', 'Terrazas — Laptop']);
});

test('si la misma sesión llega por los dos lados se queda la del relevo; lo demás no se toca', () => {
  const agente = { id: 'ses-dragtree~ag1', relevo: true, dispositivo: 'laptop' };
  const r = deLaTableta([vieja, nube, agente]);
  assert.deepEqual(r.map((x) => x.id), [nube.id, agente.id]);
  assert.equal(r[0], nube); assert.equal(r[1], agente);
});

test('un supervisor amarrado por título encuentra «Drag tree» separado', () => {
  assert.ok(esDelSupervisor({ titulo: 'dragtree' }, { nombre: 'Diseño de drag tree (ui)' }));
  assert.ok(!esDelSupervisor({ titulo: 'dragtree' }, { nombre: 'Fondos de pantalla' }));
});
