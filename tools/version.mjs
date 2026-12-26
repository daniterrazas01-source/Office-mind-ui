#!/usr/bin/env node
// Sube la versión de la oficina en todos lados a la vez (sw.js, los import y VERSION de oficina.html).
//
//   node tools/version.mjs        la siguiente
//   node tools/version.mjs 97     una en especial
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), lee = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const sw = lee('sw.js'), html = lee('oficina.html'), antes = /^var V = '(\d+)';/m.exec(sw)[1], nueva = process.argv[2] || String(+antes + 1);
if (!/^\d+$/.test(nueva)) throw new Error('La versión es un número');
fs.writeFileSync(path.join(RAIZ, 'sw.js'), sw.replace(/^var V = '\d+';/m, `var V = '${nueva}';`));
fs.writeFileSync(path.join(RAIZ, 'oficina.html'), html.replace(/(from '\.\/src\/[\w.-]+\.js)(\?v=\d+)?'/g, `$1?v=${nueva}'`).replace(/const VERSION = '\d+'/, `const VERSION = '${nueva}'`));
console.log(`Versión ${antes} → ${nueva}`);
