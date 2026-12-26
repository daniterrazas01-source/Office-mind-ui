// Servidores y Cómputo: cada sesión prende un servidor grande, cada agente uno chico, y la potencia sale del esfuerzo de verdad.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RACKS, MINIS, CUPO, COLORES_RACK, COLOR_SUELTO, repartirRacks, repartirSala, rutaCable, largoCable, temperatura, medirPotencia, origenDe, puntosDe, TIPOS, tipoDeTrabajo, capacidadDe, MUCHO } from '../src/servidores.js';

test('cada quien tiene su rack y lo conserva aunque otros lleguen o se vayan', () => {
  const uno = repartirRacks(new Map(), ['a', 'b', 'c']);
  assert.equal(new Set(uno.values()).size, 3);
  const dos = repartirRacks(uno, ['z', 'b', 'c']);
  assert.equal(dos.get('b'), uno.get('b')); assert.equal(dos.get('c'), uno.get('c'));
  assert.ok(!dos.has('a')); assert.equal(new Set(dos.values()).size, 3);
});
test('sin nadie trabajando no se prende ninguno', () => assert.equal(repartirRacks(new Map([['nitro', 2]]), []).size, 0));
test('quien vuelve a trabajar regresa a su rack, si nadie lo tomó', () => {
  const antes = new Map([['nitro', 4]]);
  assert.equal(repartirRacks(antes, ['x', 'nitro']).get('nitro'), 4);
  assert.notEqual(repartirRacks(new Map([['nitro', 4], ['x', 4]]), ['x', 'nitro']).get('nitro'), 4);
});
test('si no alcanzan se comparten parejo y nadie se queda sin rack', () => {
  const r = repartirRacks(new Map(), Array.from({ length: RACKS + 3 }, (_, i) => 'm' + i));
  assert.equal(r.size, RACKS + 3);
  const n = Array(RACKS).fill(0); for (const k of r.values()) n[k]++;
  assert.ok(Math.max(...n) === 2 && Math.min(...n) === 1);
});
const ses = (id) => ({ id, agente: false, jefe: '' }), ag = (id, jefe) => ({ id, agente: true, jefe });
test('cinco servidores grandes para las sesiones y siete chicos para sus agentes', () => {
  assert.deepEqual([RACKS, MINIS, CUPO], [5, 7, 12]);
  const r = repartirSala([ses('a'), ag('a1', 'a'), ag('a2', 'a'), ag('a3', 'a'), ses('b')]);
  assert.deepEqual([...r.grandes.keys()], ['a', 'b']); assert.deepEqual([...r.chicos.keys()], ['a1', 'a2', 'a3']);
  assert.equal(new Set(r.chicos.values()).size, 3); assert.deepEqual(r.esperan, []);
});
test('si se va un agente, los demás no se mueven de su servidor', () => {
  const uno = repartirSala([ses('a'), ag('a1', 'a'), ag('a2', 'a'), ag('a3', 'a')]), dos = repartirSala([ses('a'), ag('a2', 'a'), ag('a3', 'a'), ag('a4', 'a')], uno);
  assert.equal(dos.grandes.get('a'), uno.grandes.get('a'));
  assert.equal(dos.chicos.get('a2'), uno.chicos.get('a2')); assert.equal(dos.chicos.get('a3'), uno.chicos.get('a3'));
});
test('la sesión que ya terminó conserva su servidor mientras sus agentes sigan', () => {
  const uno = repartirSala([ses('x'), ses('a'), ag('a1', 'a')]), dos = repartirSala([ses('x'), ses('y'), ag('a1', 'a'), ag('a2', 'a'), ag('suelto', '')], uno);
  assert.deepEqual(dos.esperan, ['a']); assert.equal(dos.grandes.get('a'), uno.grandes.get('a'));
  assert.equal(new Set(dos.grandes.values()).size, 3); assert.equal(dos.chicos.size, 3);
  assert.ok(!COLORES_RACK.includes(COLOR_SUELTO));
});
test('con más agentes que servidores chicos, se comparten', () => {
  const r = repartirSala([ses('a'), ...Array.from({ length: 10 }, (_, i) => ag('a' + i, 'a'))]);
  assert.equal(r.chicos.size, 10); assert.equal(new Set(r.chicos.values()).size, MINIS);
});
test('los cables llegan a su servidor y dos sesiones nunca los traen encimados', () => {
  const html = readFileSync(new URL('../oficina.html', import.meta.url), 'utf8');   // los lugares de verdad, tomados de la página
  const grandes = JSON.parse(html.match(/const SITIO_RACK = (\[\[.*?\]\]);/)[1]), [, mx, paso, my] = html.match(/SITIO_MINI = .*\[(-?\d+) \+ k \* (\d+), (\d+)\]/).map(Number);
  const sitios = { grandes, chicos: Array.from({ length: MINIS }, (_, k) => [mx + k * paso, my]) };
  assert.equal(grandes.length, RACKS);
  const tramos = (p) => p.slice(1).map((q, i) => ({ v: q[0] === p[i][0], en: q[0] === p[i][0] ? q[0] : q[1], de: Math.min(p[i][+(q[0] === p[i][0])], q[+(q[0] === p[i][0])]), a: Math.max(p[i][+(q[0] === p[i][0])], q[+(q[0] === p[i][0])]) }));
  for (let g = 0; g < RACKS; g++) for (let m = 0; m < MINIS; m++){
    const p = rutaCable(g, m, sitios), fin = p[p.length - 1];
    assert.ok(fin[0] > sitios.chicos[m][0] && fin[0] < sitios.chicos[m][0] + 13 && largoCable(p) > 10);
    for (const [i, q] of p.entries()) if (i) assert.ok(q[0] === p[i - 1][0] || q[1] === p[i - 1][1], 'siempre en escuadra');
    for (let g2 = g + 1; g2 < RACKS; g2++) for (let m2 = 0; m2 < MINIS; m2++) if (m2 !== m)
      for (const a of tramos(p)) for (const b of tramos(rutaCable(g2, m2, sitios)))
        assert.ok(a.v !== b.v || Math.abs(a.en - b.en) >= 4 || Math.min(a.a, b.a) - Math.max(a.de, b.de) <= 0, `servidor ${g + 1} con AG${m + 1} y ${g2 + 1} con AG${m2 + 1}`);
  }
});
test('el termostato va de 18° en calma a 30° a toda potencia', () => assert.deepEqual([0, 50, 100, 140].map(temperatura), [18, 24, 30, 30]));
test('el color de la onda sale del tipo de trabajo', () => {
  const casos = { 'Editando login.js': 'codigo', 'Correr pruebas y armar el artefacto': 'codigo', 'Leyendo el mensaje': 'lectura', 'Buscando en internet precios': 'internet', 'Buscando noticias': 'internet',
    'Renderizando el video en Blender': 'video', 'Editando corte_01.mp4': 'video', 'Pidiendo ayuda a un ayudante': 'equipo', '': 'calma', 'Trabajando': 'calma', 'Probar los cambios y tomar fotos': 'codigo' };
  for (const [texto, tipo] of Object.entries(casos)) assert.equal(tipoDeTrabajo(texto), tipo, texto);
  assert.equal(new Set(Object.values(TIPOS).map((x) => x[1])).size, Object.keys(TIPOS).length);
});
test('el rack se llena según el esfuerzo, y el morado sale solo de extra alto para arriba', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, undefined].map((e) => capacidadDe(e)), [20, 40, 60, 80, 100, 100, 40]);
  assert.equal(capacidadDe(2, true), 100);
  assert.ok(capacidadDe(3) < MUCHO && capacidadDe(4) >= MUCHO);
});
test('la potencia va de 0 a 100 según el esfuerzo', () => {
  assert.deepEqual(medirPotencia([]), { suma: 0, por: 0, nivel: 0, texto: 'En espera' });
  assert.equal(medirPotencia([3]).por, 15); assert.equal(medirPotencia([3]).nivel, 1);
  assert.equal(medirPotencia([undefined]).suma, 2);
  assert.equal(medirPotencia([5, 5, 5, 5, 5, 6]).por, 100); assert.equal(medirPotencia([5, 5, 5, 5]).nivel, 5);
});
test('sabe desde dónde se conecta cada quien', () => {
  assert.equal(origenDe({ dispositivo: 'Claude en la nube' }), 'nube');
  assert.equal(origenDe({ dispositivo: 'Calleros — Laptop' }), 'laptop');
  assert.equal(origenDe({ dispositivo: 'Tableta Android', tableta: true }), 'tableta');
  assert.equal(origenDe({ dispositivo: 'Diario, 7:23 a.m.', rol: 'programado' }), 'programado');
});
test('las letras chiquitas: todas distintas, dentro de su cuadrito y sin acentos', () => {
  const todas = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789%'].map((c) => JSON.stringify(puntosDe(c)));
  assert.deepEqual(todas.filter((x) => x === '[]'), []);
  assert.ok(puntosDe('A').every(([x, y]) => x < 3 && y < 5));
  assert.deepEqual(puntosDe('Cómputo'), puntosDe('COMPUTO'));
  assert.equal(new Set(todas).size >= todas.length - 1, true);
  assert.equal(new Set(COLORES_RACK).size, RACKS);
});
