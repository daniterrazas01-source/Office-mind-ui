#!/usr/bin/env node
// Publica la oficina (GitHub Pages sale de gh-pages). Antes revisa todo; si algo falla, no sube nada.
//   node tools/publicar.mjs
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), git = (...a) => execFileSync('git', a, { cwd: RAIZ, encoding: 'utf8' }).trim(), alto = (m) => { console.error('No se publicó: ' + m); process.exit(1); };
const numero = (t) => +/^var V = '(\d+)';/m.exec(t)[1], esta = numero(fs.readFileSync(path.join(RAIZ, 'sw.js'), 'utf8')), PAGINA = 'https://daniterrazas01-source.github.io/Office-mind-ui/';
if (git('status', '--porcelain')) alto('hay cambios sin guardar (git commit).');
git('fetch', '-q', 'origin', 'gh-pages'); const publicada = git('rev-parse', 'FETCH_HEAD'), rama = git('rev-parse', '--abbrev-ref', 'HEAD');
if (spawnSync('git', ['merge-base', '--is-ancestor', publicada, 'HEAD'], { cwd: RAIZ }).status) alto('alguien más publicó algo que aquí no está; primero hay que juntarlo.');
if (git('diff', '--name-only', publicada, 'HEAD', '--', 'oficina.html', 'src', 'config', 'sw.js') && esta <= numero(git('show', publicada + ':sw.js'))) alto('falta subir el número de versión (node tools/version.mjs).');
if (spawnSync('node', ['tools/revisar.mjs', '--sin-comparar'], { cwd: RAIZ, stdio: 'inherit' }).status) alto('alguna revisión falló.');
git('push', '-q', 'origin', rama, 'HEAD:gh-pages'); console.log(`Subida la versión ${esta}. Esperando a GitHub…`);
for (let i = 0; i < 30; i++) {
  const v = await fetch(PAGINA + 'sw.js?z=' + Date.now(), { cache: 'no-store' }).then((r) => r.text()).then(numero).catch(() => 0);
  if (v === esta) { console.log(`Publicada: ${PAGINA}`); process.exit(0); }
  await new Promise((r) => setTimeout(r, 5000));
}
alto('ya se subió, pero GitHub todavía manda la de antes; revisar en unos minutos.');
