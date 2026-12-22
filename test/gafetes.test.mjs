import test from 'node:test';
import assert from 'node:assert/strict';
import { acomodarGafetes, acomodarBurbujas, cuerpoDe, numerar } from '../src/gafetes.js';

const monito = (id, x, y, letras, area = 'escritorio', L = 3) => ({ id, area, x, y, w: 14, cabeza: y - 14, completo: { w: 5 + L * Math.max(letras + 8, 20), h: 12 }, nombre: { w: 5 + L * letras, h: 6 } });
const cajas = (sale, gente) => gente.map(m => { const q = sale.get(m.id); return { x0: q.x - q.w / 2, x1: q.x + q.w / 2, y0: q.y, y1: q.y + q.h }; });
const encimadas = c => { let n = 0; for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) if (Math.min(c[i].x1, c[j].x1) - Math.max(c[i].x0, c[j].x0) > 0.1 && Math.min(c[i].y1, c[j].y1) - Math.max(c[i].y0, c[j].y0) > 0.1) n++; return n; };
const escritorio = L => [0, 1, 2, 3, 4, 5].map(i => monito('e' + i, 200 + 48 * (i % 3), 100 + 48 * Math.floor(i / 3), [17, 14, 14, 16, 14, 12][i], 'escritorio', L));
const sillon = L => [0, 1, 2, 3].map(i => monito('d' + i, 200 + 16 * i, 300, [13, 14, 14, 13][i], 'descanso', L));

test('si caben, los gafetes salen completos y bajo los pies', () => {
  const g = [monito('a', 100, 100, 10), monito('b', 300, 100, 10)], s = acomodarGafetes(g, { letra: 3 });
  for (const m of g) assert.deepEqual([s.get(m.id).nivel, s.get(m.id).x, s.get(m.id).y], ['completo', m.x, m.y + 1]);
});
test('con muchos en el cuarto todos salen iguales (solo nombre) y ninguno se encima, en compu y en teléfono', () => {
  for (const L of [3, 6.8]){
    const g = [...escritorio(L), ...sillon(L)], s = acomodarGafetes(g, { letra: L });
    assert.equal(s.size, g.length);
    assert.deepEqual([...new Set(g.map(m => s.get(m.id).nivel))], ['nombre']);
    assert.equal(encimadas(cajas(s, g)), 0, 'letra de ' + L);
  }
});
test('los del sillón salen en una tarjeta pareja, de izquierda a derecha', () => {
  const g = sillon(3), s = acomodarGafetes(g, { letra: 3 }), q = g.map(m => s.get(m.id));
  assert.ok(q.every(x => x.tarjeta && x.w === q[0].w && x.x === q[0].x));
  assert.ok(q.every((x, i) => !i || x.y > q[i - 1].y));
});
test('un cuarto lleno no le quita datos a otro cuarto que tiene lugar', () => {
  const s = acomodarGafetes([...sillon(3), monito('solo', 600, 300, 8, 'taller')], { letra: 3 });
  assert.equal(s.get('solo').nivel, 'completo'); assert.equal(s.get('d0').nivel, 'nombre');
});
test('con «solo nombres» nunca sale el gafete completo', () => {
  assert.equal(acomodarGafetes([monito('a', 100, 100, 10)], { soloNombres: true }).get('a').nivel, 'nombre');
});

const dice = (m, texto, w = 70, h = 9) => ({ id: m.id, area: m.area, texto, x: m.x, cabeza: m.cabeza, w, h });
test('las burbujas no tapan gafetes ni monitos, y siempre habla alguien', () => {
  const g = escritorio(3), s = acomodarGafetes(g, { letra: 3 }), ocupado = [...cajas(s, g), ...g.map(cuerpoDe)];
  const { puestas } = acomodarBurbujas(g.map((m, i) => dice(m, 'Texto ' + i)), { ocupado });
  assert.ok(puestas.size >= 1);
  const b = [...puestas].map(([, q]) => ({ x0: q.izq, x1: q.izq + 70, y0: q.arriba, y1: q.abajo }));
  assert.equal(encimadas(b), 0);
  for (const c of b) for (const o of ocupado) assert.equal(encimadas([c, o]), 0);
});
test('se turnan: con el tiempo hablan todos', () => {
  const g = escritorio(3), s = acomodarGafetes(g, { letra: 3 }), ocupado = [...cajas(s, g), ...g.map(cuerpoDe)], ya = new Set();
  for (let turno = 0; turno < g.length; turno++) for (const id of acomodarBurbujas(g.map((m, i) => dice(m, 'Texto ' + i)), { ocupado, turno }).puestas.keys()) ya.add(id);
  assert.equal(ya.size, g.length);
});
test('las que dicen lo mismo en un cuarto se juntan en una sola, con cuántas son', () => {
  const { puestas, faltan } = acomodarBurbujas(sillon(3).map(m => dice(m, 'Esperando instrucciones')), {});
  assert.equal(puestas.size, 1); assert.equal([...puestas.values()][0].veces, 4); assert.equal(faltan, 0);
});
test('al que sigues siempre se le ve la suya', () => {
  const g = escritorio(3);
  for (let turno = 0; turno < 6; turno++) assert.ok(acomodarBurbujas(g.map((m, i) => dice(m, 'Texto ' + i)), { ocupado: g.map(cuerpoDe), turno, primero: 'e4' }).puestas.has('e4'));
});
test('los números de la lista no cambian mientras el monito siga ahí', () => {
  const n = numerar(new Map(), ['a', 'b', 'c']); assert.deepEqual([...n.values()], [1, 2, 3]);
  numerar(n, ['c', 'a']); assert.equal(n.get('c'), 3); assert.equal(n.has('b'), false);
  numerar(n, ['c', 'a', 'z']); assert.equal(n.get('z'), 2);
});
