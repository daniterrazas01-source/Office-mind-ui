import test from 'node:test';
import assert from 'node:assert/strict';
import { Agenda, periodoDe } from '../app/motor/agenda.js';

/** Simula ms de reloj con preguntas de `tarda` ms y cuenta cuántas veces por segundo sale cada dato. */
function correr(pids, { ms = 20000, tarda = 50, juntos = 2, fuentes = new Map(), solo } = {}) {
  const a = new Agenda(), n = new Map();
  let t = 0, primera = null;
  while (t < ms) {
    const s = a.siguiente(new Set(pids), fuentes, { juntos, cuadro: juntos < 6, ecuDe: () => '7E8', solo: solo && ((p) => solo.includes(p)) }, t);
    for (const k of s.pids || [s.fuente]) n.set(k, (n.get(k) || 0) + 1);
    if (primera === null && n.size === new Set([...pids, ...fuentes.keys()]).size) primera = t;
    t += tarda;
  }
  return { porSegundo: (k) => (n.get(k) || 0) / (ms / 1000), primera };
}
const MANEJO = [0x0c, 0x0d, 0x11, 0x04, 0x0b, 0x0f, 0x05, 0x42]; // el tablero de Manejo en un carro sin MAF, como el Forte

test('Tablero normal con un clon: las RPM salen al menos 10 veces por segundo y nada se queda atrás', () => {
  const r = correr(MANEJO);
  assert.ok(r.porSegundo(0x0c) >= 10, `rpm ${r.porSegundo(0x0c)}`);
  assert.ok(r.porSegundo(0x0d) >= 5, `velocidad ${r.porSegundo(0x0d)}`);
  assert.ok(r.porSegundo(0x11) >= 5, `acelerador ${r.porSegundo(0x11)}`);
  assert.ok(r.porSegundo(0x05) >= 0.3 && r.porSegundo(0x05) <= 1.2, `refrigerante ${r.porSegundo(0x05)}`);
  assert.ok(r.primera <= 300, `llenar el tablero tardó ${r.primera} ms`);
});
test('Red vieja, un dato por pregunta: las RPM siguen vivas y las demás no se abandonan', () => {
  const r = correr([0x0c, 0x0d, 0x11, 0x10, 0x04, 0x05, 0x42, 0x2f], { juntos: 1, tarda: 62 });
  assert.ok(r.porSegundo(0x0c) >= 6, `rpm ${r.porSegundo(0x0c)}`);
  assert.ok(r.porSegundo(0x0d) >= 2.5, `velocidad ${r.porSegundo(0x0d)}`);
  assert.ok(r.porSegundo(0x05) >= 0.2 && r.primera <= 600);
});
test('La lista con 40 datos: se llena en menos de dos segundos y todos se siguen moviendo', () => {
  const todos = [0x04, 0x05, 0x06, 0x07, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f, 0x11, 0x14, 0x15, 0x1f, 0x21, 0x2e, 0x30, 0x31, 0x33, 0x3c, 0x3e, 0x42, 0x43, 0x44, 0x45, 0x46, 0x47, 0x49, 0x4a, 0x4c, 0x4d, 0x4e];
  const r = correr(todos, { ms: 60000 });
  assert.ok(r.primera <= 1200, `${r.primera} ms`);
  for (const p of todos) assert.ok(r.porSegundo(p) >= 0.8 / ((periodoDe(p) / 1000) * 5), `${p.toString(16)} ${r.porSegundo(p)}`);
  assert.ok(r.porSegundo(0x0c) >= 4);
});
test('Los datos de la marca se cuelan sin trabar las RPM', () => {
  const r = correr(MANEJO, { fuentes: new Map([['22E001', 500], ['2201A0', 500]]) });
  assert.ok(r.porSegundo('22E001') >= 1.2, `${r.porSegundo('22E001')}`);
  assert.ok(r.porSegundo(0x0c) >= 8);
});
test('Respeta lo que cabe en un cuadro, las computadoras distintas y los que van solos', () => {
  const a = new Agenda();
  // Lambda (4 bytes) no cabe junto a las RPM en un cuadro.
  for (let t = 0; t < 2000; t += 50) { const s = a.siguiente(new Set([0x0c, 0x24]), null, { juntos: 2, cuadro: true, ecuDe: () => 'x' }, t); assert.equal(s.pids.length, 1); }
  const b = new Agenda();
  for (let t = 0; t < 2000; t += 50) { const s = b.siguiente(new Set([0x0c, 0x0d]), null, { juntos: 2, cuadro: true, ecuDe: (p) => (p === 0x0d ? '7E9' : '7E8') }, t); assert.equal(s.pids.length, 1); }
  const c = new Agenda();
  for (let t = 0; t < 2000; t += 50) { const s = c.siguiente(new Set([0x0c, 0x0d, 0x05]), null, { juntos: 2, cuadro: true, ecuDe: () => 'x', solo: (p) => p === 0x05 }, t); if (s.pids.includes(0x05)) assert.equal(s.pids.length, 1); }
  assert.equal(new Agenda().siguiente(new Set(), new Map(), { juntos: 2 }, 0), null);
});
test('Un adaptador STN junta hasta seis', () => {
  const r = correr(MANEJO, { juntos: 6 });
  assert.ok(r.porSegundo(0x0c) >= 18 && r.porSegundo(0x0d) >= 9);
});
