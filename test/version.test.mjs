import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const lee = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const html = lee('oficina.html'), sw = lee('sw.js'), V = /^var V = '(\d+)';/m.exec(sw)[1];
const imports = [...html.matchAll(/from '\.\/src\/([\w.-]+)\.js(?:\?v=(\d+))?'/g)].map((m) => ({ modulo: m[1], v: m[2] }));

test('la página, sus archivos y lo que se guarda en el teléfono dicen la misma versión', () => {
  assert.ok(imports.length > 15);
  for (const i of imports) assert.equal(i.v, V, i.modulo + '.js va sin versión o con otra: node tools/version.mjs');
  assert.equal(/const VERSION = '(\d+)'/.exec(html)[1], V);
});

// Un teléfono de mentira para probar sw.js: su memoria y su internet
function telefono(red) {
  const oye = {}, cajas = new Map(), url = (x) => new URL(typeof x === 'string' ? x : x.url, 'https://o.test/').href;
  const caja = (n) => { if (!cajas.has(n)) cajas.set(n, new Map()); const c = cajas.get(n); return { put: async (k, r) => { c.set(url(k), r); }, addAll: async (l) => { for (const q of l) c.set(url(q), await red(url(q), q.cache)); } }; };
  const busca = async (k) => { for (const c of cajas.values()) if (c.has(url(k))) return c.get(url(k)).clone(); return undefined; };
  class Request { constructor(u, o = {}) { Object.assign(this, { url: url(u), method: 'GET', mode: 'cors' }, o); } }
  const ctx = { self: { addEventListener: (e, f) => { oye[e] = f; }, skipWaiting() {}, clients: { claim() {} } }, location: { origin: 'https://o.test' }, URL, Request, setTimeout: (f, ms) => setTimeout(f, ms / 50), clearTimeout,
    caches: { open: async (n) => caja(n), match: busca, keys: async () => [...cajas.keys()], delete: async (n) => cajas.delete(n) }, fetch: (q, o = {}) => red(url(q), o.cache) };
  vm.runInNewContext(sw, ctx);
  const pasa = async (e, extra = {}) => { let p; oye[e]({ waitUntil: (x) => { p = x; }, respondWith: (x) => { p = x; }, ...extra }); return p; };
  return { cajas, instala: async () => { await pasa('install'); await pasa('activate'); }, pide: (u, mode = 'cors') => pasa('fetch', { request: new Request(u, { mode }) }) };
}
const contesta = (t) => new Response(t);

test('al instalar guarda todos los archivos de la página, bajados de verdad, y tira las versiones de antes', async () => {
  const pidio = [], t = telefono(async (u, como) => { pidio.push([u, como]); return contesta('nuevo'); });
  t.cajas.set('oficina-monitoreo-v94', new Map());
  await t.instala();
  for (const i of imports) assert.ok(pidio.some(([u]) => u.endsWith(`/src/${i.modulo}.js?v=${V}`)), 'falta guardar ' + i.modulo);
  assert.ok(pidio.every(([, como]) => como === 'reload'));
  assert.deepEqual([...t.cajas.keys()], ['oficina-monitoreo-v' + V]);
});

test('un archivo de esta versión sale de lo guardado; la página siempre pregunta si hay una nueva', async () => {
  let dice = 'uno'; const t = telefono(async () => contesta(dice)); await t.instala(); dice = 'dos';
  assert.equal(await (await t.pide(`/src/droides.js?v=${V}`)).text(), 'uno');
  assert.equal(await (await t.pide('/oficina.html', 'navigate')).text(), 'dos');
  assert.equal(await (await t.pide(`/src/droides.js?v=${+V + 1}`)).text(), 'dos');   // el de la siguiente versión nunca se confunde con el guardado
});

test('sin internet o con mala señal abre lo guardado', async () => {
  let red = async () => contesta('guardado'); const t = telefono((...x) => red(...x)); await t.instala();
  red = async () => { throw new TypeError('sin red'); };
  assert.equal(await (await t.pide('/oficina.html', 'navigate')).text(), 'guardado');
  assert.equal(await (await t.pide('/config/oficina.json?t=1')).text(), 'guardado');
  red = () => new Promise(() => {});                                                    // se queda colgado
  assert.equal(await (await t.pide('/oficina.html', 'navigate')).text(), 'guardado');
});

test('la configuración se guarda una sola vez, no una copia por minuto', async () => {
  const t = telefono(async () => contesta('{}')); await t.instala(); const antes = t.cajas.get('oficina-monitoreo-v' + V).size;
  for (let i = 0; i < 5; i++) await t.pide('/config/oficina.json?t=' + i);
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(t.cajas.get('oficina-monitoreo-v' + V).size, antes);
});
