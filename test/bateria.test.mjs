import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BATERIA, GASTA, BAJA, AHORRO, LLENA, SE_ENCHUFA, SE_DESENCHUFA, DICE_BATERIA, gastar, cargar, avanzar, faltaPara, leQueda, enPalabras, pasoConBateria, colorBateria, leAlcanza, tocaCargar, ordenParaTrabajar, mientrasNoSeVe, trasVueltas, aprende, leerGuardado } from '../src/bateria.js';

const MIN = 60000, cerca = (a, b, e, que) => assert.ok(Math.abs(a - b) <= e, `${que || ''} ${a} contra ${b}`), T0 = Date.parse('2026-12-28T06:00:00-06:00');
const abierta = (t) => { const m = ((t - T0) / MIN % 1440 + 1440) % 1440; return m < 810; };   // de 6:00 a 7:30 p.m.

test('los diez droides tienen su batería y qué decir de ella, y todo cabe en su globo', () => {
  const pagina = readFileSync(new URL('../oficina.html', import.meta.url), 'utf8'), equipo = /const EQUIPO_DROIDES = \[([^\]]+)\]/.exec(pagina)[1].match(/\w+/g);
  assert.deepEqual(Object.keys(BATERIA).sort(), ['bb8', 'r2', 'mse', ...equipo].sort());
  for (const k of Object.keys(BATERIA)) for (const que of ['baja', 'llena', 'falta', 'ahorro', 'ayuda', 'gracias']) for (const t of DICE_BATERIA[k][que]) assert.ok(t && t.length <= 45, `${k} ${que}: ${t}`);
  for (const [k, q] of Object.entries(BATERIA)) { assert.ok(q.es.length < 80); if (q.terco) assert.ok(DICE_BATERIA[k].terco); if (q.confiado) assert.ok(DICE_BATERIA[k].confiado); }
});
test('dura lo que dice y se carga en lo que dice', () => {
  for (const [k, q] of Object.entries(BATERIA)) {
    cerca(gastar(100, 'anda', q.dura * 60, q), BAJA, 0.01, k + ' dura'); cerca(cargar(BAJA, q.carga * 60, q), 100, 0.01, k + ' carga'); cerca(faltaPara(BAJA, 100, q), q.carga * 60, 0.5, k + ' falta');
  }
});
test('carga rápido hasta el 80 % y despacio al final, y da igual avanzar de golpe o de poquito en poquito', () => {
  const q = BATERIA.bb8; assert.ok(cargar(30, 60, q) - 30 > 2 * (cargar(95, 60, q) - 95));
  let n = 22; for (let i = 0; i < 900; i++) n = cargar(n, 0.5, q); cerca(n, cargar(22, 450, q), 1e-6); cerca(cargar(22, faltaPara(22, 90, q), q), 90, 1e-6);
  let g = 88; for (let i = 0; i < 600; i++) g = gastar(g, 'patrulla', 1, q); cerca(g, gastar(88, 'patrulla', 600, q), 1e-6);
  assert.equal(cargar(100, 1e6, q), 100); assert.equal(gastar(0.1, 'anda', 1e6, q), 0);
});
test('andar gasta más que estar quieto, soldar más que andar, y sentado con una sesión casi nada', () => {
  assert.ok(GASTA.trabaja > GASTA.anda && GASTA.anda > GASTA.tubo && GASTA.tubo > GASTA.quieto && GASTA.quieto > GASTA.agente);
  assert.ok(leQueda(100, BATERIA.k2so, 'agente') > 2 * 3600, 'ayudando a una sesión aguanta más de dos horas'); assert.equal(avanzar(50, 'nada', 99, BATERIA.bb8), 50);
  assert.ok(avanzar(30, 'enchufado', 60, BATERIA.c3po) > 30 && avanzar(30, 'enchufado', 60, BATERIA.c3po) < avanzar(30, 'carga', 60, BATERIA.c3po));
});
test('con poca pila va más despacio y su color avisa', () => {
  assert.deepEqual([80, 24, 9].map(pasoConBateria), [1, 0.8, 0.5]); assert.equal(new Set([80, 40, 20].map(colorBateria)).size, 3); assert.ok(AHORRO < SE_ENCHUFA && SE_ENCHUFA < BAJA && BAJA < SE_DESENCHUFA);
  assert.deepEqual([10, 60, 300, 3600, 5400].map(enPalabras), ['menos de un minuto', '1 min', '5 min', '1 h', '1 h 30 min']);
});
test('no sale si no le alcanza; al bajar se va a cargar, menos Chopper, que a veces no hace caso, y C-3PO, que se va antes', () => {
  assert.equal(leAlcanza(30, 18), true); assert.equal(leAlcanza(26, 18), false);
  const { k2so, chopper, c3po } = BATERIA; assert.deepEqual([30, 24].map((n) => tocaCargar(k2so, n, 0)), ['no', 'si']); assert.equal(tocaCargar(c3po, 39, 0), 'si');
  assert.deepEqual([tocaCargar(chopper, 20, 0.1), tocaCargar(chopper, 20, 0.9), tocaCargar(chopper, AHORRO, 0.1)], ['terco', 'si', 'si'], 'ya en modo ahorro hasta él obedece');
});
test('con una sesión va primero quien trae buena pila; si nadie, el más cargado', () => {
  const n = { a: 100, b: 30, c: 80, d: 55 }, t = { a: 9, b: 1, c: 3, d: 2 }; assert.deepEqual(ordenParaTrabajar(['a', 'b', 'c', 'd'], (k) => n[k], (k) => t[k]), ['c', 'a', 'd', 'b']);
});
test('BB-8 pasa el día saliendo y cargando; de noche se queda en su base y amanece lleno', () => {
  const q = BATERIA.bb8, a = (h) => mientrasNoSeVe(q, { n: 100, m: 'patrulla' }, T0, T0 + h * 60 * MIN, abierta), dia = Array.from({ length: 80 }, (_, i) => a(0.1 + i * 0.16));
  assert.ok(dia.every((x) => x.n >= BAJA - 4 && x.n <= 100)); const base = dia.filter((x) => x.m === 'base').length / dia.length; assert.ok(base > 0.12 && base < 0.4, 'carga una parte del día, no todo: ' + base);
  assert.ok(new Set(dia.map((x) => Math.round(x.n / 5))).size > 10, 'pasa por todos los niveles');
  assert.deepEqual([a(20).m, Math.round(a(20).n)], ['base', 100]); assert.deepEqual(a(5), a(5), 'dos aparatos a la misma hora sacan lo mismo');
  assert.notEqual(Math.round(a(5).n), Math.round(mientrasNoSeVe(q, { n: 100, m: 'patrulla' }, T0, T0 + 300 * MIN, abierta, 1.12).n), 'no todos los días son iguales');
});
test('ayudando a una sesión se enchufa cuando se le acaba y nunca se apaga', () => {
  let s = { n: 60, m: 'agente' }, menos = 100, enchufado = 0; for (let i = 0; i < 720; i++) { s = mientrasNoSeVe(BATERIA.chopper, s, i * MIN, (i + 1) * MIN); menos = Math.min(menos, s.n); enchufado += s.m === 'enchufado'; }
  assert.ok(menos > AHORRO, 'bajó hasta ' + menos); assert.ok(enchufado > 30 && enchufado < 500);
});
test('descansando se llena; tras varias vueltas queda más bajo y calcula mejor lo que gasta', () => {
  assert.ok(mientrasNoSeVe(BATERIA.k2so, { n: 12, m: 'carga' }, 0, 60 * MIN).n >= LLENA); assert.equal(mientrasNoSeVe(BATERIA.k2so, { n: 12, m: 'carga' }, 50, 50).n, 12);
  const una = trasVueltas(BATERIA.r2, 100, 1, 60), cuatro = trasVueltas(BATERIA.r2, 100, 4, 60); assert.ok(cuatro < una && una < 100 && cuatro >= BAJA); assert.equal(trasVueltas(BATERIA.r2, 80, 0, 60), 80);
  let g = 20; for (let i = 0; i < 12; i++) g = aprende(g, 34); cerca(g, 34, 0.5);
});
test('lo guardado en el aparato puede venir roto y no pasa nada', () => {
  for (const v of [null, undefined, 5, 'x', {}, { q: null }, { t: 'ayer', q: { bb8: null, r2: { n: 'mucho' }, otro: { n: 5 } } }]) assert.deepEqual(leerGuardado(v), { t: 0, q: {} });
  assert.deepEqual(leerGuardado({ t: 9, q: { bb8: { n: 140, m: 'base' }, mse: { n: 40, g: 999 } } }), { t: 9, q: { bb8: { n: 100, m: 'base', g: 0 }, mse: { n: 40, m: 'carga', g: 70 } } });
});
