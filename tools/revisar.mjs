#!/usr/bin/env node
// La revisión completa antes de publicar (npm run revisar): que el código esté bien escrito, las pruebas de las piezas, la oficina de verdad
// abierta en un navegador (test/navegador) y qué cuartos cambiaron contra lo último guardado. Termina con error si algo falla.
//   node tools/revisar.mjs --sin-comparar
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), t0 = Date.now(), seg = (t) => ((Date.now() - t) / 1000).toFixed(0) + ' s';
const corre = (args) => new Promise((r) => { const p = spawn('node', args, { cwd: RAIZ, stdio: ['ignore', 'pipe', 'pipe'] }); let s = ''; p.stdout.on('data', (d) => { s += d; }); p.stderr.on('data', (d) => { s += d; }); p.on('close', (codigo) => r({ codigo, s })); });
const modulo = path.join(os.tmpdir(), `oficina-${process.pid}.mjs`), html = fs.readFileSync(path.join(RAIZ, 'oficina.html'), 'utf8'), i = html.indexOf('<script type="module">') + 22;
fs.writeFileSync(modulo, html.slice(i, html.indexOf('</script>', i)));

const pruebas = (d) => fs.readdirSync(path.join(RAIZ, d)).filter((f) => f.endsWith('.test.mjs')).sort().map((f) => d + '/' + f);
const lista = [['el código está bien escrito', ['--check', modulo]], ['piezas sueltas', ['--test', '--test-reporter=tap', ...pruebas('test')]],
  ...pruebas('test/navegador').sort((a) => (/noche|revoltijo/.test(a) ? -1 : 1)).map((f) => ['oficina abierta: ' + path.basename(f, '.test.mjs'), ['--test', '--test-reporter=tap', '--test-concurrency=1', f]])];
if (!process.argv.includes('--sin-comparar')) lista.push(['qué cuartos cambiaron', ['tools/comparar.mjs']]);
let mal = 0; const cola = lista.slice(), dice = new Map();
await Promise.all(Array.from({ length: Math.max(2, Math.min(4, os.cpus().length)) }, async () => {
  for (let x; (x = cola.shift());) {
    const t = Date.now(), { codigo, s } = await corre(x[1]), n = /^# pass (\d+)/m.exec(s); if (codigo) mal++;
    console.log(`${codigo ? '✗' : '✓'} ${x[0]}${n ? ` (${n[1]})` : ''} · ${seg(t)}`);
    if (codigo) console.log(s.split('\n').filter((l) => /^not ok|error:|expected:|actual:|SyntaxError|^\s+'.*'|Error:/.test(l)).slice(0, 24).map((l) => '     ' + l.trim()).join('\n') || s.slice(-1500));
    else if (/cuartos/.test(x[0])) dice.set('cuartos', s.trim());
  }
}));
fs.rmSync(modulo, { force: true });
if (dice.size) console.log('\n' + dice.get('cuartos'));
console.log(`\n${mal ? `NO PUBLICAR: ${mal} ${mal === 1 ? 'revisión falló' : 'revisiones fallaron'}` : 'Todo bien'} · ${seg(t0)}`);
process.exit(mal ? 1 : 0);
