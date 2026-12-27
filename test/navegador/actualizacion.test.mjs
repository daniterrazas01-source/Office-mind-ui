// De una versión a la siguiente, con el instalador de verdad (sw.js): abre al instante con lo guardado y se estrena sola la nueva.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium, servidor, RAIZ } from './_oficina.mjs';

const copia = (de, a) => { fs.mkdirSync(a, { recursive: true }); for (const f of ['oficina.html', 'index.html', 'sw.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'config', 'src', 'tools', 'package.json']) fs.cpSync(path.join(de, f), path.join(a, f), { recursive: true });
  const h = path.join(a, 'oficina.html'), g = path.join(a, 'config/oficina.json'); fs.writeFileSync(h, fs.readFileSync(h, 'utf8').replace(/https:\/\/raw\.githubusercontent\.com\/[^']+/g, 'vacio.json')); fs.writeFileSync(g, fs.readFileSync(g, 'utf8').replace(/https:\/\/[^"]+/, 'vacio.json')); fs.writeFileSync(path.join(a, 'vacio.json'), '{"agentes":[]}'); };
test('se instala, abre sin internet y pasa sola a la versión nueva', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oficina-')), A = path.join(dir, 'a'), B = path.join(dir, 'b'); copia(RAIZ, A); copia(A, B); execFileSync('node', [path.join(B, 'tools/version.mjs')]);
  const num = (d) => /^var V = '(\d+)';/m.exec(fs.readFileSync(path.join(d, 'sw.js'), 'utf8'))[1], srv = await servidor(A), nav = await chromium.launch(), c = await nav.newContext({ viewport: { width: 390, height: 800 } });
  const errores = [], abre = async () => { const p = await c.newPage(); p.on('pageerror', (e) => errores.push(e.message)); await p.goto(srv.url + '/oficina.html'); await p.waitForFunction(() => window.oficinaLista, null, { timeout: 8000 }); return p; };
  const version = (p) => p.evaluate(() => /const VERSION = '(\d+)'/.exec([...document.querySelectorAll('script[type=module]')].map((s) => s.textContent).join())[1]).catch(() => ''), guardada = (p, v) => p.waitForFunction(async (v) => (await (await caches.open('oficina-monitoreo-v' + v)).keys()).length > 15, v, { timeout: 12000 });
  let p = await abre(); assert.equal(await version(p), num(A)); await guardada(p, num(A)); await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 8000 }); await p.close();
  srv.apagado = true; p = await abre(); assert.equal(await version(p), num(A), 'sin internet'); await p.close(); srv.apagado = false;
  srv.raiz = B; p = await abre(); assert.equal(await version(p), num(A), 'abre al instante con la guardada'); for (let i = 0; i < 80 && await version(p) !== num(B); i++) await new Promise((r) => setTimeout(r, 200));
  assert.equal(await version(p), num(B), 'se estrenó sola'); await p.waitForFunction(() => window.oficinaLista, null, { timeout: 8000 }); assert.deepEqual(errores, []);
  await nav.close(); await srv.cierra(); fs.rmSync(dir, { recursive: true });
});
