#!/usr/bin/env node
// ¿Qué cuartos cambiaron? Abre la oficina publicada y la de esta carpeta con los mismos datos, el mismo reloj y el mismo azar, y las compara
// cuarto por cuarto, de día y de noche. Si cambió un cuarto que no se tocó, algo se movió sin querer.
//
//   node tools/comparar.mjs               contra lo último guardado (HEAD)
//   node tools/comparar.mjs abc1234       contra otra versión
//   node tools/comparar.mjs --carpeta X   contra una copia
// Deja las fotos de antes y después de lo que cambió en dist/comparar/.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { abrir, chromium, sesion, quieta, agente, RAIZ } from '../test/navegador/_oficina.mjs';

const args = process.argv.slice(2), i = args.indexOf('--carpeta'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'oficina-'));
let antes = i >= 0 ? path.resolve(args[i + 1]) : tmp; const ref = i >= 0 ? antes : args[0] || 'HEAD';
if (i < 0) { fs.writeFileSync(path.join(tmp, 'v.tar'), execFileSync('git', ['archive', ref], { cwd: RAIZ, maxBuffer: 1 << 28 })); execFileSync('tar', ['-xf', 'v.tar'], { cwd: tmp }); }
const GENTE = [sesion('codigo', { actividad: 'Coordinando a sus agentes' }), agente('codigo', 'a'), agente('codigo', 'b'), sesion('render', { proyecto: 'EDICION DE VIDEO', actividad: 'Renderizando el video' }), sesion('pieza', { actividad: 'Modelando una pieza en 3D' }), quieta('uno'), quieta('clip', { proyecto: 'EDICION DE VIDEO' })];
const ANCHO = 640, ALTO = 2300, TRAMOS = 8;                               // tan alta que el edificio cabe de arriba a abajo

async function fotos(raiz, hora) {                                        // el edificio completo, por tramos
  const o = await abrir({ raiz, hora, relevo: GENTE, ancho: ANCHO, alto: ALTO, quieto: true }), sale = []; await o.pasar(1.2);
  if (!await o.p.evaluate(() => !!window.oficinaDepurar.AREAS)) { await o.cierra(); return null; }                                    // de antes de que existieran estas revisiones
  const cuartos = await o.p.evaluate(() => { const D = window.oficinaDepurar, dentro = (r, x, y) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
    return D.RECINTOS.filter((r) => r.id && r.w).map((r) => { const n = Object.values(D.AREAS).filter((A) => dentro(r, (A.x0 + A.x1 + 1) * 8, (A.y0 + A.y1 + 1) * 8)).map((A) => A.letrero); return { x: r.x, y: r.y, w: r.w, h: r.h, nombre: n.join(' / ') || `${{ z: 'SERVIDORES Y CÓMPUTO', p: 'FUENTE', v: 'LIBRE', a: 'EN OBRA' }[r.letra] || 'CUARTO ' + r.letra} (columna ${r.x / D.T - D.ALA}, fila ${r.y / D.T})` }; })
      .flatMap((r) => (r.w <= 24 * D.T ? [r] : [{ ...r, w: r.w / 2, nombre: r.nombre + ', mitad izquierda' }, { ...r, x: r.x + r.w / 2, w: r.w / 2, nombre: r.nombre + ', mitad derecha' }])); });
  for (let k = 0; k <= TRAMOS; k++) {
    await o.p.evaluate(([k, n]) => { const E = document.getElementById('escenario'); E.style.scrollBehavior = 'auto'; E.style.overflow = 'auto'; E.scrollTo(k * (E.scrollWidth - E.clientWidth) / n, 0); }, [k, TRAMOS]); await o.pasar(0.4);
    const m = await o.p.evaluate(() => { const D = window.oficinaDepurar, c = document.getElementById('capa').getBoundingClientRect(), e = document.getElementById('escenario').getBoundingClientRect(); return { escala: D.escala(), x: c.left, y: c.top, e: [e.left, e.top, e.right, e.bottom] }; });
    sale.push({ ...m, png: (await o.p.screenshot()).toString('base64') });
  }
  const f = await o.fallas(); await o.cierra(); return { sale, cuartos, f };
}
const HORAS = [['día', '15:00:00'], ['noche', '23:00:00']], todo = await Promise.all(HORAS.flatMap(([, h]) => [fotos(antes, h), fotos(RAIZ, h)]));
const nav = await chromium.launch(), p = await nav.newPage(), dist = path.join(RAIZ, 'dist/comparar'); fs.rmSync(dist, { recursive: true, force: true }); fs.mkdirSync(dist, { recursive: true });
let cambios = 0;
if (todo.includes(null)) { console.log(`No se puede comparar contra ${ref}: esa versión es de antes de que existieran estas revisiones.`); process.exit(0); }
for (const [n, [cuando]] of HORAS.entries()) {
  const A = todo[n * 2], B = todo[n * 2 + 1]; for (const x of [A, B]) if (x.f.length) console.log('OJO, fallas:', x.f);
  const r = await p.evaluate(async ([a, b, cuartos]) => {
    const lee = async (s) => { const m = new Image(); m.src = 'data:image/png;base64,' + s; await m.decode(); const c = document.createElement('canvas'); c.width = m.width; c.height = m.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(m, 0, 0); return [c, x]; };
    const IA = await Promise.all(a.map((f) => lee(f.png))), IB = await Promise.all(b.map((f) => lee(f.png))), sale = []; let fuera = 0; const donde = [1e9, 1e9, 0, 0, 0];
    for (let k = 0; k < a.length; k++) {                                    // lo que no es de ningún cuarto (pasillos y muros)
      const f = b[k], w = IA[k][0].width, h = IA[k][0].height, x0 = Math.ceil(Math.max(0, f.e[0])), y0 = Math.ceil(f.e[1]), dA = IA[k][1].getImageData(0, 0, w, h).data, dB = IB[k][1].getImageData(0, 0, w, h).data;
      const caja = cuartos.map((c) => [f.x + c.x * f.escala, f.y + c.y * f.escala, f.x + (c.x + c.w) * f.escala, f.y + (c.y + c.h) * f.escala]);
      for (let y = y0; y < h; y++) for (let x = x0; x < w; x++) { const q = (y * w + x) * 4; if (Math.abs(dA[q] - dB[q]) + Math.abs(dA[q + 1] - dB[q + 1]) + Math.abs(dA[q + 2] - dB[q + 2]) > 24 && !caja.some((c) => x >= c[0] - 1 && x < c[2] + 1 && y >= c[1] - 12 && y < c[3] + 1)) { fuera++; donde[0] = Math.min(donde[0], x); donde[1] = Math.min(donde[1], y); donde[2] = Math.max(donde[2], x); donde[3] = Math.max(donde[3], y); donde[4] |= 1 << k; } }
    }
    for (const c of cuartos) {
      const k = b.findIndex((f) => f.x + c.x * f.escala >= f.e[0] - 1 && f.x + (c.x + c.w) * f.escala <= f.e[2] + 1); if (k < 0) { sale.push({ nombre: c.nombre, falta: true }); continue; }
      const f = b[k], X = Math.round(f.x + c.x * f.escala), Y = Math.round(f.y + c.y * f.escala) - 10, W = Math.round(c.w * f.escala), H = Math.round(c.h * f.escala) + 10, dA = IA[k][1].getImageData(X, Y, W, H).data, dB = IB[k][1].getImageData(X, Y, W, H).data;
      let d = 0; for (let q = 0; q < dA.length; q += 4) if (Math.abs(dA[q] - dB[q]) + Math.abs(dA[q + 1] - dB[q + 1]) + Math.abs(dA[q + 2] - dB[q + 2]) > 24) d++;
      const x = { nombre: c.nombre, por: d * 400 / dA.length };
      if (d > 3) { const v = document.createElement('canvas'), z = 3; v.width = W * z * 2 + 20; v.height = H * z; const g = v.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(IA[k][0], X, Y, W, H, 0, 0, W * z, H * z); g.drawImage(IB[k][0], X, Y, W, H, W * z + 20, 0, W * z, H * z); x.foto = v.toDataURL('image/png').split(',')[1]; }
      sale.push(x);
    }
    return { sale, fuera, donde };
  }, [A.sale, B.sale, B.cuartos]);
  const van = r.sale.filter((x) => x.foto).sort((q, s) => s.por - q.por), faltan = r.sale.filter((x) => x.falta).length;
  console.log(`\nDe ${cuando}: ${r.sale.length} cuartos, ${van.length ? (van.length === 1 ? '1 cambió' : van.length + ' cambiaron') : 'todos iguales'}${r.fuera > 30 ? ` · pasillos y muros: ${r.fuera} puntos distintos entre (${r.donde.slice(0, 4).join(', ')})` : ' · pasillos iguales'}${faltan ? ` · ${faltan} sin poder comparar` : ''}`);
  for (const x of van) { const f = `${cuando === 'día' ? 'dia' : cuando}-${x.nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.png`; fs.writeFileSync(path.join(dist, f), Buffer.from(x.foto, 'base64')); console.log(`   ${x.nombre}: ${x.por < 0.1 ? 'menos de 0.1' : x.por.toFixed(1)} %   dist/comparar/${f}`); cambios++; }
}
await nav.close(); fs.rmSync(tmp, { recursive: true, force: true }); console.log(`\n${cambios ? 'Izquierda, antes; derecha, ahora.' : 'Nada cambió a la vista.'} (contra ${ref})`);
