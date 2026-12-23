import test from 'node:test';
import assert from 'node:assert/strict';
import { armarArbol, cuantosAbajo } from '../src/organigrama.js';

const gente = [{ id: 'jefe', padre: '' }, { id: 'ayudante', padre: 'jefe' }, { id: 'vigia', padre: 'jefe' }, { id: 'video', padre: 'ayudante' }, { id: 'agente 1', padre: 'video' }, { id: 'suelta', padre: '' }];

test('cada quien cuelga de su jefe, hasta los ayudantes de sus ayudantes', () => {
  const a = armarArbol('jefe', gente);
  assert.deepEqual(a.hijos.map((h) => h.id), ['ayudante', 'vigia']);
  assert.equal(a.hijos[0].hijos[0].hijos[0].id, 'agente 1');
  assert.equal(cuantosAbajo(a), 4);
});

test('desde una sesión solo salen los suyos', () => {
  assert.deepEqual(armarArbol('video', gente), { id: 'video', hijos: [{ id: 'agente 1', hijos: [] }] });
  assert.equal(cuantosAbajo(armarArbol('suelta', gente)), 0);
});

test('si dos se apuntan uno al otro no se cicla', () => {
  assert.equal(cuantosAbajo(armarArbol('a', [{ id: 'a', padre: 'b' }, { id: 'b', padre: 'a' }])), 1);
});
