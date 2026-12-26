import test from 'node:test';
import assert from 'node:assert/strict';
import { PERSONAJES, personaje, rumboTeclas, rumboPalanca, mirada, cabe, avanzar, enfrente, cambios } from '../src/juego.js';

// Un cuartito: # pared, . piso
const plano = (...filas) => (x, y) => !!filas[y] && filas[y][x] === '.';
const cuarto = plano('#####', '#...#', '#...#', '##.##', '##.##');

test('en diagonal no va más rápido y las teclas contrarias se anulan', () => {
  const d = rumboTeclas(new Set(['ArrowUp', 'KeyD']));
  assert.ok(Math.abs(Math.hypot(d.x, d.y) - 1) < 1e-9 && d.x > 0 && d.y < 0);
  assert.equal(Math.hypot(rumboTeclas(['ArrowLeft', 'KeyD']).x, 0), 0);
});

test('la palanca: poquito no cuenta, a medias camina y hasta la orilla corre', () => {
  assert.deepEqual(rumboPalanca(4, 0, 50), { x: 0, y: 0, corre: false });
  const m = rumboPalanca(25, 0, 50); assert.ok(m.x > 0.5 && m.x < 1 && !m.corre);
  const o = rumboPalanca(0, 300, 50); assert.ok(o.corre && Math.abs(o.y - 1) < 1e-9);
});

test('voltea hacia donde más se mueve, sin parpadear en la diagonal', () => {
  assert.equal(mirada(-1, 0.2, 'abajo'), 'izq');
  assert.equal(mirada(0.7, 0.72, 'der'), 'der');
  assert.equal(mirada(0.72, 0.7, 'abajo'), 'abajo');
  assert.equal(mirada(0, 0, 'arriba'), 'arriba');
});

test('no atraviesa paredes, ni de un tirón, y se desliza por ellas', () => {
  const p = { x: 40, y: 30 };
  for (const [dx, dy] of [[500, 0], [-500, 0], [0, -500], [300, -300]]) { const q = avanzar(p, dx, dy, cuarto); assert.ok(cabe(q.x, q.y, cuarto), JSON.stringify([dx, dy, q])); }
  const q = avanzar({ x: 20, y: 22 }, 10, -10, cuarto);                  // arriba hay pared: sigue hacia la derecha
  assert.ok(q.x > 28);
});

test('si pega por poquito en el marco de la puerta, se hace a un lado y pasa', () => {
  let p = { x: 32, y: 44 };                                              // la puerta va de x = 32 a 48: le falta poquito
  for (let i = 0; i < 30; i++) p = avanzar(p, 0, 3, cuarto);
  assert.ok(p.y > 60 && cabe(p.x, p.y, cuarto));
});

test('enfrente: la gente antes que los muebles, lo chico antes que el cuarto entero y nada que esté lejos', () => {
  const p = { x: 100, y: 100, dir: 'arriba' };
  const sala = { id: 'sala', x: 0, y: 0, w: 200, h: 200 }, tele = { id: 'tele', x: 90, y: 60, w: 20, h: 16 }, monito = { id: 'm', gente: true, x: 112, y: 88, w: 14, h: 12 }, lejos = { id: 'l', gente: true, x: 180, y: 90, w: 14, h: 12 };
  assert.equal(enfrente(p, [sala, tele, monito, lejos]).id, 'm');
  assert.equal(enfrente(p, [sala, tele, lejos]).id, 'tele');
  assert.equal(enfrente(p, [sala]).id, 'sala');
  assert.equal(enfrente(p, [lejos]), null);
});

test('enfrente: entre dos iguales gana el que está viendo, y el elegido no brinca', () => {
  const a = { id: 'a', gente: true, x: 80, y: 86, w: 12, h: 12 }, b = { id: 'b', gente: true, x: 108, y: 86, w: 12, h: 12 };
  assert.equal(enfrente({ x: 100, y: 100, dir: 'izq' }, [a, b]).id, 'a');
  assert.equal(enfrente({ x: 100, y: 100, dir: 'der' }, [a, b]).id, 'b');
  assert.equal(enfrente({ x: 100, y: 100, dir: 'abajo' }, [a, b], 'b').id, 'b');
});

test('cambios: quién empezó, quién cambió de tarea y quién terminó; lo igual no avisa', () => {
  const m = (o) => new Map(Object.entries(o).map(([k, hace]) => [k, { nombre: k, hace }]));
  assert.deepEqual(cambios(m({ a: 'Leyendo', b: 'Editando', c: 'Probando' }), m({ a: 'Leyendo', b: 'Buscando', d: 'Pensando' })).map((x) => [x.id, x.tipo, x.texto]),
    [['b', 'cambia', 'Buscando'], ['d', 'empieza', 'Pensando'], ['c', 'termina', 'Terminó o quedó en espera']]);
});

test('los personajes se dibujan completos en todas sus poses y colores, sin salirse de su cuadro', () => {
  assert.equal(new Set(PERSONAJES.map((q) => q.id)).size, PERSONAJES.length);
  for (const q of PERSONAJES) for (const c of q.colores) for (const dir of ['arriba', 'abajo', 'izq', 'der']) for (const paso of [0, 1, 2, 3]) {
    let n = 0;
    q.pinta({ R: (x, y, w, h, col) => { n++; assert.ok([x, y, w, h].every(Number.isInteger) && w > 0 && h > 0 && /^#[0-9a-f]{6}$/.test(col), `${q.id} ${dir} ${[x, y, w, h, col]}`); assert.ok(x >= 80 && x + w <= 120 && y >= 60 && y + h <= 101); }, alfa: () => {}, x: 100, y: 100, dir, paso, camina: paso > 0, t: paso * 1.31 }, c);
    assert.ok(n > 15);
  }
});

test('un personaje guardado que ya no existe da el primero', () => {
  assert.equal(personaje('nadie', 9).q, PERSONAJES[0]);
  assert.equal(personaje('heroe', 9).c, personaje('heroe', 0).c);
});
