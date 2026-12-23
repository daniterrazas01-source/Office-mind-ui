import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aplicarReglas, HORA, horasDe, proximaRonda, textoRonda, enLaptopTrabajando } from '../src/reglas.js';
import { resumirTranscripcion } from '../collector/recolector.mjs';

const AHORA = Date.parse('2026-11-14T12:00:00Z');
const hace = (ms) => new Date(AHORA - ms).toISOString();

const config = {
  supervisores: [
    { nombre: 'Calleros', id: 'calleros', modelo: 'opus', dispositivo: 'laptop-windows' },
    { nombre: 'DragTree', titulo: 'dragtree', dispositivo: 'tableta-android' },
  ],
};

test('un supervisor sin sesión sigue en la oficina, ausente', () => {
  const { agentes } = aplicarReglas(config, { agentes: [] }, AHORA);
  assert.deepEqual(agentes.map((a) => a.id), ['sup-calleros', 'sup-dragtree']);
  assert.ok(agentes.every((a) => a.ausente && a.rol === 'supervisor'));
  assert.equal(agentes[0].modelo, 'opus');
  assert.equal(agentes[1].dispositivo, 'tableta-android');
});

test('un supervisor nunca vence aunque lleve días sin actividad', () => {
  const { agentes, expirados } = aplicarReglas(config, {
    agentes: [{ id: 'calleros', nombre: 'Calleros', area: 'descanso', actualizado: hace(10 * 24 * HORA) }],
  }, AHORA);
  assert.equal(agentes[0].id, 'sup-calleros');
  assert.equal(agentes[0].ausente, undefined);
  assert.equal(expirados.length, 0);
});

test('el supervisor es un solo monito: toma su sesión más reciente y las demás no salen', () => {
  const { agentes } = aplicarReglas(config, {
    agentes: [
      { id: 'terrazas-aaaa', nombre: 'DragTree aaaa', actividad: 'vieja', actualizado: hace(2 * HORA) },
      { id: 'terrazas-bbbb', nombre: 'DragTree bbbb', actividad: 'nueva', actualizado: hace(60000) },
    ],
  }, AHORA);
  const dt = agentes.find((a) => a.id === 'sup-dragtree');
  assert.equal(dt.actividad, 'nueva');
  assert.equal(dt.nombre, 'DragTree');
  assert.equal(dt.sesiones_extra, 1);
  assert.equal(agentes.filter((a) => a.rol === 'visitante').length, 0);
});

test('un visitante se queda hasta 24 h después de su última actividad', () => {
  const { agentes, expirados } = aplicarReglas(config, {
    agentes: [
      { id: 'v1', nombre: 'casi', actualizado: hace(23 * HORA + 59 * 60000) },
      { id: 'v2', nombre: 'vencido', actualizado: hace(24 * HORA) },
      { id: 'v3', nombre: 'recién', actualizado: hace(30000) },
    ],
  }, AHORA);
  const vis = agentes.filter((a) => a.rol === 'visitante');
  assert.deepEqual(vis.map((a) => a.id), ['v1', 'v3']);
  assert.deepEqual(expirados, ['v2']);
  assert.equal(vis[0].se_va_pronto, true);
  assert.equal(vis[1].se_va_pronto, false);
});

test('el plazo cuenta desde la última actividad real, no desde el último latido', () => {
  const { agentes } = aplicarReglas({}, {
    agentes: [{ id: 'v', actualizado: hace(1000), ultima_actividad: hace(25 * HORA) }],
  }, AHORA);
  assert.equal(agentes.length, 0);
});

test('el plazo se puede cambiar en la configuración', () => {
  const { agentes } = aplicarReglas({ venceHoras: 2 }, { agentes: [{ id: 'v', actualizado: hace(3 * HORA) }] }, AHORA);
  assert.equal(agentes.length, 0);
});

test('el recolector saca área, actividad, modelo y estado de una transcripción', () => {
  const lineas = [
    { type: 'ai-title', aiTitle: 'Arreglar el login', sessionId: 'abc12345-x' },
    { type: 'user', timestamp: '2026-11-14T11:00:00Z', cwd: '/home/yo/mi-proyecto', message: { role: 'user', content: 'hola' } },
    { type: 'assistant', timestamp: '2026-11-14T11:00:05Z', message: { model: 'claude-opus-5-5', content: [{ type: 'tool_use', name: 'Read', input: { file_path: '/home/yo/mi-proyecto/src/app.js' } }] } },
  ];
  const texto = lineas.map((l) => JSON.stringify(l)).join('\n');
  const leyendo = resumirTranscripcion(texto, 'abc12345-x', Date.parse('2026-11-14T11:00:20Z'));
  assert.equal(leyendo.nombre, 'Arreglar el login');
  assert.equal(leyendo.area, 'biblioteca');
  assert.equal(leyendo.actividad, 'Leyendo app.js');
  assert.equal(leyendo.modelo, 'opus');
  assert.equal(leyendo.estado, 'trabajando');
  assert.equal(leyendo.proyecto, 'mi-proyecto');
  assert.equal(leyendo.ultima_actividad, '2026-11-14T11:00:05Z');

  const fin = texto + '\n' + JSON.stringify({ type: 'assistant', timestamp: '2026-11-14T11:01:00Z', message: { model: 'claude-opus-5-5', stop_reason: 'end_turn', content: [{ type: 'text', text: 'Listo' }] } });
  const espera = resumirTranscripcion(fin, 'abc12345-x', Date.parse('2026-11-14T11:01:10Z'));
  assert.equal(espera.estado, 'esperando');
  assert.equal(espera.area, 'descanso');
  assert.equal(espera.actividad, 'Esperando instrucciones');
});

test('lee las horas de un horario escrito', () => {
  assert.deepEqual(horasDe('Diario, 7:23 a.m.'), [443]);
  assert.deepEqual(horasDe('6:51 a.m., 2:51 p.m. y 10:51 p.m.'), [411, 891, 1371]);
  assert.deepEqual(horasDe('12 a.m. y 12 p.m.'), [0, 720]);
  assert.deepEqual(horasDe('Cuando su jefe lo necesita'), []);
  assert.deepEqual(horasDe(undefined), []);
});

test('la próxima ronda es hoy si falta, o mañana si ya pasaron todas', () => {
  const h = '6:51 a.m., 2:51 p.m. y 10:51 p.m.', a = (hh, mm) => new Date(2026, 11, 31, hh, mm).getTime();
  assert.equal(proximaRonda(h, a(9, 0)), a(14, 51));
  assert.equal(textoRonda(proximaRonda(h, a(9, 0)), a(9, 0)), 'Hoy, 2:51 p.m.');
  assert.equal(proximaRonda(h, a(23, 0)), new Date(2027, 0, 1, 6, 51).getTime());
  assert.equal(textoRonda(proximaRonda(h, a(23, 0)), a(23, 0)), 'Mañana, 6:51 a.m.');
  assert.equal(proximaRonda('sin horario', a(9, 0)), null);
});

test('a un supervisor solo le tocan las sesiones suyas que están trabajando', () => {
  const ahora = Date.now(), hace = (min) => new Date(ahora - min * 60000).toISOString();
  const r = (id, dispositivo, estado, min, rol = 'visitante') => ({ id, dispositivo, estado, rol, actualizado: hace(min) });
  const lista = [r('si', 'laptop', 'trabajando', 1), r('nube', 'nube', 'trabajando', 1), r('espera', 'laptop', 'esperando', 1), r('vieja', 'laptop', 'trabajando', 40), r('jefe', 'laptop', 'trabajando', 1, 'supervisor')];
  assert.deepEqual(enLaptopTrabajando(lista, ahora).map((x) => x.id), ['si']);
  const fondo = (min) => ({ ...r('video', 'laptop', 'trabajando', min), modo: 'segundo plano' });   // dejó un video procesándose: ya no avisa hasta que acaba
  assert.deepEqual([90, 200].map((m) => enLaptopTrabajando([fondo(m)], ahora).length), [1, 0]);
  assert.deepEqual(enLaptopTrabajando(null), []);
  // con `leToca` manda el área y no el equipo: así supervisa Calleros a los de Dibujo y Diseño
  const deDiseno = (x) => x.area === 'diseno';
  const mixta = [['a', 'laptop', 'diseno'], ['b', 'nube', 'diseno'], ['c', 'laptop', 'escritorio']].map(([id, d, area]) => ({ ...r(id, d, 'trabajando', 1), area }));
  assert.deepEqual(enLaptopTrabajando([...mixta, { ...r('d', 'nube', 'esperando', 1), area: 'diseno' }], ahora, undefined, deDiseno).map((x) => x.id), ['a', 'b']);
});

test('una sesión de la lista «ocultas» no sale aunque siga avisando', () => {
  const ahora = Date.now(), actualizado = new Date(ahora).toISOString();
  const datos = { agentes: [{ id: 'ses-a', nombre: 'A', actualizado }, { id: 'ses-b', nombre: 'B', actualizado }] };
  assert.deepEqual(aplicarReglas({ ocultas: ['ses-a'] }, datos, ahora).agentes.map((x) => x.id), ['ses-b']);
});
