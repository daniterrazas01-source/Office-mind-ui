// Los letreros: a cualquier zoom, cada uno se queda en su tramo libre (sin tapar puertas, teles ni a otro letrero).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TRAMOS, acomodarLetrero } from '../src/letreros.js';

const html = readFileSync(new URL('../oficina.html', import.meta.url), 'utf8');
const TEXTOS = { ...Object.fromEntries([...html.matchAll(/^ {2}'?([\w ]+)'?:\s+\{ letrero: '([^']+)'(.*)$/gm)].filter((m) => !m[3].includes('oculto: true')).map((m) => [m[1], m[2]])),
  ...Object.fromEntries([...html.matchAll(/\['([a-z]+(?:-\w+)?)', '([A-ZÁÉÍÓÚÑ0-9 ·()]+)'\]/g)].filter((m) => TRAMOS[m[1]]).map((m) => [m[1], m[2]])),
  servidores: 'SERVIDORES · TRABAJANDO', computo: 'CÓMPUTO · RENDER DE VIDEO DE BB-8' };
for (const id of Object.keys(TRAMOS)) if (id.startsWith('espacio-')) TEXTOS[id] = /-[eo]\d/.test(id) ? (id[8] === 'o' ? 'OESTE ' : 'ESTE ') + id.slice(9) + ' · LIBRE' : 'ESPACIO LIBRE';
const ESCALAS = [0.6, 0.789, 1, 1.3, 1.6, 1.89, 2.4, 3.1, 5, 7.5];

test('todos los letreros de la oficina tienen su tramo y su texto', () => {
  assert.deepEqual(Object.keys(TRAMOS).filter((id) => !TEXTOS[id]), []);
  assert.deepEqual(Object.keys(TEXTOS).filter((id) => !TRAMOS[id]), []);
});
test('ninguno se sale de su tramo ni queda con letra ilegible', () => {
  for (const [id, t] of Object.entries(TEXTOS)) for (const s of ESCALAS) for (const em of [0.6, 0.65, 0.72]) {
    const q = acomodarLetrero(TRAMOS[id], t, s, em);
    assert.ok(q.izquierda >= TRAMOS[id].de * s - 0.01 && q.izquierda + q.ancho <= TRAMOS[id].a * s + 0.01, `${id} a ${s}`);
    if (s >= 0.78) assert.ok(q.letra >= 6.5, `${id} a ${s}: letra de ${q.letra.toFixed(1)}`);
  }
});
test('de cerca dicen su nombre completo', () => {
  for (const id of ['sala de juntas', 'calleros', 'terrazas', 'centro de pensado', 'diseno', 'periferico']) assert.equal(acomodarLetrero(TRAMOS[id], TEXTOS[id], 2.4).texto, TEXTOS[id]);
});
test('los tramos no se enciman entre sí, ni con las puertas, ni con las teles', () => {
  const v = Object.entries(TRAMOS);
  for (const [i, [a, p]] of v.entries()) for (const [b, q] of v.slice(i + 1)) if (Math.abs(p.y - q.y) < 17) assert.ok(p.a <= q.de || q.a <= p.de, `${a} y ${b}`);
  // las puertas junto a las que hay letrero: y del renglón (medidas de antes) y las columnas del mapa donde empieza cada una (2 de ancho)
  const PUERTAS = { 152: [5, 15, 26], 211: [7, 22], 402: [6, 23], 664: [4, 25], 1016: [4, 15, 25, -19, -5, 35, 49], 1176: [4, 25], 1448: [4, 15, 25, -19, -5, 35, 49, 58, 72] };
  for (const [id, p] of v) for (const [y, xs] of Object.entries(PUERTAS)) if (Math.abs(p.y - y) < 17) for (const x of xs) assert.ok(p.a <= x * 16 || p.de >= x * 16 + 32, `${id} tapa una puerta`);
  const TELES = [{ x: 1099, y: 959, w: 132, h: 68 }, { x: 17, y: 206, w: 94, h: 52 }];
  for (const [id, p] of v) for (const t of TELES) assert.ok(p.a <= t.x || p.de >= t.x + t.w || p.y + 8.5 <= t.y || p.y - 8.5 >= t.y + t.h, `${id} tapa una tele`);
});
