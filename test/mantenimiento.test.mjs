import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ZONAS, ZONA_DE, AL_ACABAR, AL_DESPERTAR, zonaDe, escogerTarea } from '../src/mantenimiento.js';
import { DROIDES } from '../src/droides.js';

const todas = Object.values(ZONAS).flatMap((z) => z.tareas);
test('cada droide del Taller 2 tiene su zona, y ninguna zona se queda sin quien la cuide', () => {
  const equipo = /const EQUIPO_DROIDES = \[([^\]]+)\]/.exec(readFileSync(new URL('../oficina.html', import.meta.url), 'utf8'))[1].match(/\w+/g);
  for (const k of equipo) { assert.ok(zonaDe(k), k); for (const l of [AL_ACABAR[k], AL_DESPERTAR[k]]) assert.ok(l.length >= 2 && l.every((x) => x.length <= 45), k); assert.ok(DROIDES[k], k); }
  assert.deepEqual([...new Set(Object.values(ZONA_DE))].sort(), Object.keys(ZONAS).sort());
  assert.equal(ZONA_DE.bb9e, 'maquinas'); assert.equal(ZONA_DE.k2so, 'maquinas'); assert.equal(ZONA_DE.c3po, 'arriba'); assert.equal(ZONA_DE.deo, 'terrazas');
});
test('las tareas están completas, caben en su globo y nadie se para donde otro', () => {
  const HACE = ['luz', 'soldar', 'escanear', 'limpiar', 'sacudir', 'enchufar', 'ajustar'];
  for (const t of todas) {
    assert.ok(HACE.includes(t.hace), t.que); assert.ok(['arriba', 'abajo', 'izq', 'der'].includes(t.mira), t.que);
    assert.equal(t.blanco.length, 4); assert.ok(t.dice.length <= 45 && t.que.length <= 45 && t.cuarto, t.que);
    const [x, y] = [t.en[0] * 16 + 8, t.en[1] * 16 + 13]; assert.ok(Math.hypot(t.blanco[0] - x, t.blanco[1] - y) < 90, t.que + ': queda muy lejos');
  }
  assert.equal(new Set(todas.map((t) => t.en.join())).size, todas.length);
});
test('escoge de su zona, sin repetir lo que acaba de hacer ni quitarle la tarea a otro', () => {
  const z = ZONAS.maquinas.tareas; let s = 7; const azar = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 200; i++) {
    const otro = z[i % z.length], antes = [z[(i + 1) % z.length], z[(i + 2) % z.length]], t = escogerTarea('k2so', { ocupadas: new Set([otro]), antes }, azar);
    assert.ok(z.includes(t) && t !== otro && !antes.includes(t));
  }
  assert.equal(escogerTarea('k2so', { libre: () => false }), null);
  assert.equal(escogerTarea('k2so', { antes: z, libre: (t) => t === z[3] }), z[3]);      // si no queda otra, repite
  assert.equal(escogerTarea('r2d2'), null);
});
