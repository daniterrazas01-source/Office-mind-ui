import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { hilosDe, planDelTrack, ID_DELTRACK, RATO_DELTRACK, TURNO_HILO, esDeDelTrack } from '../src/deltrack.js';
import { aplicarReglas } from '../src/reglas.js';
import { esDeArrancones } from '../src/arrancones.js';

const config = JSON.parse(fs.readFileSync(new URL('../config/oficina.json', import.meta.url), 'utf8'));

test('DelTrack es un supervisor: está aunque no haya ninguna sesión', () => {
  const a = aplicarReglas(config, { agentes: [] }).agentes.find((x) => x.id === ID_DELTRACK);
  assert.deepEqual([a.nombre, a.rol, a.hilos], ['DelTrack', 'supervisor', 'DelTrack']);
});

test('sus hilos son los visitantes de su proyecto, menos los de arrancones', () => {
  const v = (id, o) => ({ id, rol: 'visitante', nombre: id, proyecto: 'DelTrack', ...o });
  const lista = [v('a', { nombre: 'Sonda por USB' }), v('b', { nombre: 'App Drag Tree' }), v('c', { proyecto: 'Office-mind-ui' }), v('d', { rol: 'supervisor' }), null];
  assert.deepEqual(hilosDe(lista, 'DelTrack', esDeArrancones).map((r) => r.id), ['a']);
  assert.deepEqual(hilosDe(lista, '', esDeArrancones), []);
});

test('coordina desde Terrazas y va diciendo cada hilo', () => {
  const hilos = [{ nombre: 'Sonda por USB', actividad: 'Editando usb.js' }, { nombre: 'Adaptador', actividad: 'Buscando piezas' }];
  const dice = [0, 1, 2, 3].map((k) => planDelTrack(hilos, k * TURNO_HILO));
  assert.deepEqual(dice.map((p) => p.area), Array(4).fill('terrazas'));
  assert.deepEqual(dice.map((p) => p.actividad), ['Coordinando 2 hilos', 'Sonda por USB: Editando usb.js', 'Coordinando 2 hilos', 'Adaptador: Buscando piezas']);
  assert.equal(planDelTrack(hilos.slice(0, 1), 0).actividad, 'Coordinando: Sonda por USB');
});

test('sin hilos frecuenta la Oficina Terrazas, pero no vive ahí', () => {
  const dia = Array.from({ length: 10 }, (_, k) => planDelTrack([], k * RATO_DELTRACK).area);
  assert.equal(dia.filter((a) => a === 'terrazas').length, 6);
  assert.ok(new Set(dia).size >= 4);
  const noche = Array.from({ length: 3 }, (_, k) => planDelTrack([], k * RATO_DELTRACK, false).area);
  assert.equal(noche.filter((a) => a === 'descanso').length, 2);
});

test('es de DelTrack si el aviso la marcó o si su nombre empieza con DelTrack', () => {
  for (const r of [{ proyecto: 'DelTrack' }, { titulo: 'DelTrack: tablero de pista en vivo', proyecto: 'dragtrim' }, { nombre: 'Del Track sonda' }, { titulo: '★ deltrack' }]) assert.equal(esDeDelTrack(r), true, JSON.stringify(r));
  for (const r of [{ titulo: 'App Drag Tree', proyecto: 'dragtrim' }, { titulo: 'Droides para DelTrack', proyecto: 'Office-mind-ui' }, { titulo: 'Deltracker' }, {}, null]) assert.equal(esDeDelTrack(r), false, JSON.stringify(r));
});
