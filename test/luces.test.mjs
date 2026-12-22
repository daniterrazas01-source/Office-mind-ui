import test from 'node:test';
import assert from 'node:assert/strict';
import { TENUE, ESPERA, PARPADEO, metaDeLuz, avanzarLuz, recintosDe, rectasDe, bocasDe, acomodarLamparas } from '../src/luces.js';

const correr = (luz, meta, desde, ms) => { for (let t = desde; t <= desde + ms; t += 33) avanzarLuz(luz, meta, t, 0.033); return luz; };

test('con alguien despierto se prende; si todos duermen, a media luz; vacío, apagado', () => {
  assert.equal(metaDeLuz(1, 0), 1); assert.equal(metaDeLuz(2, 3), 1); assert.equal(metaDeLuz(0, 2), TENUE); assert.equal(metaDeLuz(0, 0), 0);
});
test('al abrir la oficina la luz ya está como debe, sin parpadear', () => {
  assert.equal(avanzarLuz({}, 1, 1000, 0.03).nivel, 1); assert.equal(avanzarLuz({}, 0, 1000, 0.03).nivel, 0);
});
test('prende al entrar, con su titubeo, y se queda prendida', () => {
  const l = avanzarLuz({}, 0, 0, 0.03);
  avanzarLuz(l, 1, 1000, 0.03); assert.ok(l.nivel > 0.5);
  avanzarLuz(l, 1, 1120, 0.03); assert.ok(l.nivel < 0.5);
  assert.equal(correr(l, 1, 1000 + PARPADEO, 900).nivel, 1);
});
test('sin animaciones no titubea', () => {
  const l = avanzarLuz({}, 0, 0, 0.03); let antes = 0;
  for (let t = 1000; t < 2000; t += 33) { avanzarLuz(l, 1, t, 0.033, true); assert.ok(l.nivel >= antes); antes = l.nivel; }
  assert.equal(l.nivel, 1);
});
test('al salir espera un momento y luego se apaga; si vuelven a entrar antes, ni se entera', () => {
  const l = avanzarLuz({}, 1, 0, 0.03);
  correr(l, 0, 1000, ESPERA - 200); assert.equal(l.nivel, 1);
  avanzarLuz(l, 1, 1000 + ESPERA, 0.03); correr(l, 0, 1100 + ESPERA, ESPERA - 200); assert.equal(l.nivel, 1);
  assert.equal(correr(l, 0, 1100 + ESPERA * 2, 2500).nivel, 0);
});

const MAPA = ['########', '#===#==#', '#bbb#cc#', '#bbb#cc#', '##D##DD#', '#=D==DD#', '#hhhhhh#', '########'].map((f) => [...f]);
const pasillo = (c) => 'hD'.includes(c), piso = (c) => 'bchD'.includes(c);
test('cada cuarto es un recinto, con su pared; los pasillos y las puertas van juntos', () => {
  const { recintos, de } = recintosDe(MAPA, pasillo, piso);
  assert.equal(recintos.length, 3);
  assert.deepEqual(recintos.map((r) => [r.letra, r.piso.length, r.pared.length]), [['h', 12, 3], ['b', 6, 3], ['c', 4, 2]]);
  assert.equal(de[2 * 8 + 1], 1); assert.equal(de[1 * 8 + 5], 2); assert.equal(de[4 * 8 + 2], 0); assert.equal(de[0], -1);
  assert.deepEqual(rectasDe([...recintos[1].piso, ...recintos[1].pared]), [[1, 1, 3, 3]]);
  assert.deepEqual(bocasDe(recintos[2], (x, y) => pasillo(MAPA[y][x])), [['arriba', 3, 5, 6]]);
});
test('la puerta entre dos cuartos no es pasillo: no trae luz de nadie', () => {
  const m = ['#######', '#bbDcc#', '#bb#cc#', '##D####', '#hhhhh#'].map((f) => [...f]), { recintos, de } = recintosDe(m, pasillo, piso);
  assert.deepEqual(recintos.map((r) => r.letra).sort(), ['D', 'b', 'c', 'h']);
  assert.equal(de[3 * 7 + 2], 0); assert.equal(recintos[de[1 * 7 + 3]].letra, 'D');
});
test('las lámparas se reparten parejo y nunca quedan encima de algo', () => {
  assert.deepEqual(acomodarLamparas(0, 240, 80, () => true), [40, 120, 200]);
  const librero = (p) => p < 100 || p > 150, l = acomodarLamparas(0, 240, 80, librero);
  assert.equal(l.length, 3); assert.ok(l.every(librero));
  assert.deepEqual(acomodarLamparas(0, 150, 80, () => false), []);
});
