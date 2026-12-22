// El nombre del monito: el tema de la conversación, no el saludo.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { execFile } from 'node:child_process';
import { sinSaludo, nombreCorto, nombreDeSesion } from '../src/nombres.js';

test('quita el saludo y los rodeos, y respeta los títulos de verdad', () => {
  for (const [de, a] of [['Oye, Claude, se me hace', ''], ['¿Qué onda, Claude?', ''], ['¿Qué onda, Claude? Oye, vamos a revisar la tarea de álgebra', 'Revisar la tarea de álgebra'],
    ['Hola Claude, me gustaría que hagas un logo', 'Hagas un logo'], ['Claude chat widgets', 'Claude chat widgets'], ['Sitio web Dojo Henko', 'Sitio web Dojo Henko'],
    ['Oyentes de radio', 'Oyentes de radio'], ['Álgebra lineal', 'Álgebra lineal'], ['Quiero mi casa', 'Quiero mi casa']]) assert.equal(sinSaludo(de), a, de);
});
test('corta en palabra completa y sin dejar colgado un "de"', () => {
  for (const [de, a] of [['Notas de video de creadores', 'Notas de video'], ['Software para editar videos', 'Software para editar'], ['Tokens de entrada y salida', 'Tokens de entrada'],
    ['Oficina virtual pixel art mejorada', 'Oficina virtual'], ['Remote control', 'Remote control'], ['Electroencefalografistas', 'Electroencefalograf…']]) assert.equal(nombreCorto(de), a);
});
test('sin tema usa la carpeta, y lo que tú pusiste a mano manda', () => {
  assert.equal(nombreDeSesion({ id: 'a', nombre: 'Oye, Claude, se m…', titulo: 'Oye, Claude, se me hace', proyecto: '' }), 'Sesión nueva');
  assert.equal(nombreDeSesion({ id: 'a', nombre: 'x', titulo: 'Hola Claude', proyecto: 'dojo-henko' }), 'dojo-henko');
  assert.equal(nombreDeSesion({ id: 'a', nombre: 'x', titulo: 'Office-mind-ui' }, { a: 'Mensajero' }), 'Mensajero');
  assert.equal(nombreDeSesion({ id: 'b', nombre: 'Nitro' }), 'Nitro');
});

test('en la nube, sin título, el aviso pide el tema y luego lo usa; en la laptop no pide nada', async () => {
  const recibidos = [];
  const servidor = http.createServer((q, r) => { let c = ''; q.on('data', (x) => { c += x; }); q.on('end', () => { recibidos.push(JSON.parse(c)); r.end('{"ok":true}'); }); });
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oficina-'));
  const correr = (dispositivo, ev, args = [], ses = 'abc-123') => new Promise((res) => {
    const env = { ...process.env, OFICINA_RELEVO_URL: `http://127.0.0.1:${servidor.address().port}`, OFICINA_RELEVO_LLAVE: 'x', OFICINA_DISPOSITIVO: dispositivo, TMPDIR: dir, HOME: dir, CLAUDE_PROJECT_DIR: dir, CLAUDE_CODE_SESSION_ID: ses, CLAUDE_CODE_SESSION_ATTENDED: '1' };
    const h = execFile('python3', ['relevo/oficina_aviso.py', ...args], { env }, (_, out) => res(out)); h.stdin.end(JSON.stringify({ session_id: ses, cwd: '/home/user', ...ev }));
  });
  const mensaje = { hook_event_name: 'UserPromptSubmit', prompt: '¿Qué onda, Claude? Oye, vamos a revisar la tarea de álgebra' };
  const pide = JSON.parse(await correr('nube', mensaje));
  assert.equal(pide.hookSpecificOutput.hookEventName, 'UserPromptSubmit');
  assert.match(pide.hookSpecificOutput.additionalContext, /--tema/);
  assert.equal(recibidos[0].titulo, 'Revisar la tarea de álgebra');
  await correr('nube', {}, ['--tema', 'Tarea de álgebra']);
  assert.equal(await correr('nube', mensaje), '');                     // ya lo tiene: no lo vuelve a pedir
  await correr('nube', { hook_event_name: 'Stop' });
  assert.equal(recibidos.at(-1).titulo, 'Tarea de álgebra');
  assert.equal(await correr('laptop', mensaje, [], 'otra-9'), '');
  servidor.close();
});
