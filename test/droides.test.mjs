import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DROIDES, esDeTerrazas, soloDroides, relevos, repartir, alcobas, rieles, porRiel, paseoDelHolograma, vueltaDelHolograma, TERMINAL_DROIDES } from '../src/droides.js';

const CLAVES = ['r2d2', 'c3po', 'k2so', 'ig11', 'bd1', 'chopper'], ids = (n) => Array.from({ length: n }, (_, i) => 'a' + (i + 1));
const cuantos = (m) => [...m.values()].filter(Boolean).length;

test('la mitad de los agentes son droides: 1 → 0, 2 → 1, 3 → 1, 4 → 2, 8 → 4', () => {
  for (const [n, d] of [[0, 0], [1, 0], [2, 1], [3, 1], [4, 2], [5, 2], [8, 4]]) assert.equal(cuantos(repartir(ids(n), new Map(), CLAVES)), d, `${n} agentes`);
});
test('ningún droide hace dos encargos a la vez, y si se acaban los droides los demás salen normales', () => {
  const v = [...repartir(ids(20), new Map(), CLAVES).values()].filter(Boolean);
  assert.equal(v.length, 6); assert.equal(new Set(v).size, 6);
});
test('quien ya empezó se queda como empezó, aunque lleguen o se vayan otros', () => {
  const uno = repartir(ids(4), new Map(), CLAVES), dos = repartir(ids(6), uno, CLAVES);
  for (const id of ids(4)) assert.equal(dos.get(id), uno.get(id), id);
  assert.equal(cuantos(dos), 3);
  const quedan = ids(4).filter((id) => uno.get(id)), tres = repartir(quedan, dos, CLAVES);
  for (const id of quedan) assert.equal(tres.get(id), uno.get(id), 'no le cambian el droide a media chamba');
});
test('primero trabaja el que lleva más descansando', () => {
  assert.ok([...repartir(ids(2), new Map(), ['bd1', 'r2d2']).values()].includes('bd1'));
});
test('si un droide ya no es del equipo, su agente toma a otro del equipo', () => {
  const v = repartir(ids(4), new Map([['a1', 'r2d2'], ['a2', '']]), ['bb9f', 'c3po']);
  assert.ok(![...v.values()].includes('r2d2')); assert.equal(cuantos(v), 2);
});
test('los de un proyecto de puros droides siempre son droides y no cuentan para la mitad de los demás', () => {
  const todos = (id) => id.startsWith('d'), reparte = (l, antes = new Map(), libres = CLAVES) => repartir(l, antes, libres, todos);
  assert.ok(reparte(['d1']).get('d1'), 'con uno solo también');
  assert.equal(cuantos(reparte(['d1', 'd2', 'd3'])), 3);
  const v = reparte(['a1', 'd1', 'a2', 'd2']);
  assert.ok(v.get('d1') && v.get('d2')); assert.equal(cuantos(v), 3, 'de los otros dos, uno');
  assert.equal(reparte(['a1', 'd1']).get('a1'), '', 'el de DelTrack no le presta su droide a la cuenta de los demás');
  const pocos = reparte(['a1', 'a2', 'd1'], new Map(), ['bd1']);
  assert.equal(pocos.get('d1'), 'bd1', 'si hay un solo droide, es para él');
});
test('si no alcanzaron los droides, el primero que se libere es para el de puros droides', () => {
  const todos = (id) => id.startsWith('d'), antes = repartir(['d1', 'd2'], new Map(), ['bd1'], todos);
  assert.equal(antes.get('d2'), ''); assert.equal(repartir(['d2'], antes, ['bd1'], todos).get('d2'), 'bd1');
});
test('un encargo no cambia de droide cuando el hilo se lo pasa a su agente, ni al regreso', () => {
  assert.deepEqual(relevos(['h~a', 'h~b'], new Map([['h', 'bd1']])), [['h', 'h~a']]);
  assert.deepEqual(relevos(['h'], new Map([['h~a', 'bd1'], ['h~b', 'c3po']])), [['h~b', 'h']]);
  assert.deepEqual(relevos(['h'], new Map([['h', 'bd1'], ['h~a', 'c3po']])), [], 'ya tiene el suyo');
  assert.deepEqual(relevos(['h'], new Map([['otro~a', 'bd1']])), [], 'de otro hilo no');
  assert.deepEqual(relevos(['h', 'h~b'], new Map([['h~b', 'bd1'], ['h~a', 'bd1']])), [], 'no le quita a nadie el suyo');
});
test('puros droides: solo el proyecto DelTrack', () => {
  assert.equal(soloDroides({ proyecto: 'DelTrack' }), true); assert.equal(soloDroides({ proyecto: ' deltrack ' }), true);
  for (const r of [{ proyecto: 'Office-mind-ui' }, { nombre: 'DelTrack' }, {}, null]) assert.equal(soloDroides(r), false);
});
test('en la oficina nadie se repite: los agentes del Taller 2 y los de limpieza son distintos', () => {
  const pagina = readFileSync(new URL('../oficina.html', import.meta.url), 'utf8');
  const equipo = [...pagina.match(/const EQUIPO_DROIDES = \[([^\]]*)\]/)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]);
  const limpian = [...pagina.match(/const LIMPIA = \[([\s\S]*?)\n\];/)[1].matchAll(/nombre: '([^']+)'/g)].map((m) => m[1]);
  assert.equal(equipo.length, 7); assert.ok(limpian.includes('R2-D2'));
  const todos = equipo.map((k) => DROIDES[k].nombre).concat(limpian, 'BB-8');
  assert.equal(new Set(todos).size, todos.length);
});
test('solo para las sesiones de Terrazas', () => {
  assert.equal(esDeTerrazas({ equipo: 'Claude en la nube', dispositivo: 'nube' }), true);
  assert.equal(esDeTerrazas({ equipo: 'Laptop 2', dispositivo: 'laptop' }), true);
  assert.equal(esDeTerrazas({ dispositivo: 'tableta' }, true), true);
  assert.equal(esDeTerrazas({ equipo: 'Calleros — Laptop', dispositivo: 'laptop' }), false);
  assert.equal(esDeTerrazas({ equipo: 'Claude en la nube', persona: 'Calleros' }), false);
  assert.equal(esDeTerrazas({ dispositivo: 'laptop' }), false, 'una laptop sin nombre es la de Calleros');
  assert.equal(esDeTerrazas(null), false);
});
test('ningún nombre de droide se repite, ni con los de la limpieza', () => {
  const n = Object.values(DROIDES).map((d) => d.nombre).concat('BB-8', 'MSE-6');
  assert.equal(new Set(n).size, n.length);
});

const tramos = (l) => l.slice(1).map((q, i) => [l[i], q]).filter(([p, q]) => p[0] !== q[0] || p[1] !== q[1]);
const chocan = ([a, b], [c, d]) => Math.min(a[0], b[0]) <= Math.max(c[0], d[0]) && Math.max(a[0], b[0]) >= Math.min(c[0], d[0]) && Math.min(a[1], b[1]) <= Math.max(c[1], d[1]) && Math.max(a[1], b[1]) >= Math.min(c[1], d[1]);
test('cada droide tiene su riel y no se cruzan antes de llegar a la plataforma', () => {
  for (const n of [5, 6, 7]) {
    const r = rieles(n); assert.equal(r.length, n);
    r.forEach((l, i) => { assert.deepEqual(l[0], alcobas(n)[i]); assert.equal(l[l.length - 1][0], TERMINAL_DROIDES.x); });
    const cortos = r.map((l) => tramos([l[0], l[1], [l[2][0] + Math.sign(l[1][0] - l[2][0]) * 8, l[2][1]]]));
    cortos.forEach((p, i) => cortos.slice(i + 1).forEach((q, k) => p.forEach((u) => q.forEach((v) => assert.ok(!chocan(u, v), `${n} droides: el ${i} con el ${i + k + 1}`)))));
  }
});
test('de cualquier lado a cualquier lado se va siempre sobre los rieles', () => {
  for (const n of [6, 7]) {
    const via = rieles(n).concat([[[TERMINAL_DROIDES.x, TERMINAL_DROIDES.y], [TERMINAL_DROIDES.x, 1513]], vueltaDelHolograma()]).flatMap(tramos);
    const enVia = (p) => via.some((s) => chocan([p, p], s)), sitios = alcobas(n).concat([[TERMINAL_DROIDES.x, TERMINAL_DROIDES.y]], paseoDelHolograma(), [[-90, rieles(n)[0][1][1]]]);   // y uno a medio riel
    for (const de of sitios) for (const a of sitios) {
      const camino = porRiel(de, a, n); let p = de;
      if (de !== a) assert.deepEqual(camino[camino.length - 1].map(Math.round), a, `${de} → ${a}`);
      for (const q of camino) {
        assert.ok(p[0] === q[0] || p[1] === q[1], `${de} → ${a}: derecho`);
        for (let k = 0; k <= 8; k++) assert.ok(enVia([p[0] + (q[0] - p[0]) * k / 8, p[1] + (q[1] - p[1]) * k / 8]), `${de} → ${a} se sale en ${p} → ${q}`);
        p = q;
      }
    }
  }
});
