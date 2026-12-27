// Abre la oficina de verdad en un navegador, con datos de mentira y un reloj propio: así se prueban minutos en segundos y siempre igual.
// Lo usan las revisiones de esta carpeta (npm run revisar) y tools/comparar.mjs.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

export const RAIZ = process.env.OFICINA || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');   // OFICINA=otra carpeta: revisa esa copia
export const { chromium } = createRequire(import.meta.url)('playwright');
const TIPO = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png' };

export async function servidor(raiz = RAIZ) {                              // raiz se puede cambiar a medio camino (para probar una actualización)
  const s = { raiz, apagado: false, srv: null, url: '', cierra: () => new Promise((r) => { s.srv.closeAllConnections(); s.srv.close(r); }) };
  s.srv = http.createServer((q, r) => {
    if (s.apagado) return q.destroy();                                       // como si no hubiera internet
    const f = path.join(s.raiz, decodeURIComponent(new URL(q.url, 'http://x').pathname));
    if (!f.startsWith(s.raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': TIPO[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(fs.readFileSync(f));
  });
  await new Promise((r) => s.srv.listen(0, '127.0.0.2', r)); s.url = `http://127.0.0.2:${s.srv.address().port}`;   // 127.0.0.2: la página cree que está en internet
  return s;
}

/* Datos de ejemplo */
export const sesion = (id, o = {}) => ({ id: 'ses-' + id, nombre: id, titulo: id, proyecto: 'demo', equipo: 'Claude en la nube', dispositivo: 'nube', origen: 'nube', area: 'escritorio', actividad: 'Editando app.js', estado: 'trabajando', modelo: 'opus', esfuerzo: 'medium', ...o });
export const quieta = (id, o = {}) => sesion(id, { area: 'descanso', actividad: 'Esperando instrucciones', estado: 'esperando', ...o });
export const agente = (de, id, o = {}) => ({ id: `ses-${de}~${id}`, nombre: 'Agente ' + id, titulo: 'Tarea ' + id, equipo: 'Claude en la nube', dispositivo: 'nube', origen: 'nube', area: 'biblioteca', actividad: 'Leyendo el código', estado: 'trabajando', modelo: 'sonnet', esfuerzo: 'high', ...o });
const reporte = (f, n) => ({ id: f, fecha: f, titulo: `Resumen ${n}`, resumen: 'Una noticia de ejemplo.', noticias: [{ titulo: 'Noticia uno', texto: 'Texto de ejemplo.' }, { titulo: 'Noticia dos', texto: 'Otro texto.' }] });
const MONITOS = (hoy) => ({ actualizado: hoy, avisos: [], visitas: [], monitos: [['nitro', 'Nitro', 'terrazas', 'gorra_roja', 'DragTree'], ['pole', 'Pole', 'terrazas', 'audifonos', 'DragTree']].map(([id, nombre, casa, aspecto, jefe], i) => ({
  id, nombre, casa, aspecto, jefe, principal: !i, area: 'internet', actividad: '', estado: 'listo', modelo: 'haiku', esfuerzo: 'medium', actualizado: hoy, seccion: i ? 'Fórmula 1' : 'Arrancones', horario: 'Diario', descripcion: 'De ejemplo', rutina: [], frases: [], memoria: [], reportes: [0, 1, 2].map((d) => reporte(new Date(Date.parse(hoy) - d * 864e5).toISOString().slice(0, 10), nombre + d)) })) });

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
/* Abre la página. hora: en Chihuahua. relevo: la lista de sesiones, o una función (segundos desde que se abrió, número de lectura) que la da;
   si regresa null, esa lectura falla. demora: cuántos segundos del reloj de la oficina tarda el aviso. */
export async function abrir({ hora = '14:00:00', dia = '2026-12-28', relevo = [], demora = 0, ancho = 900, alto = 900, movil = false, semilla = 7, raiz, url, contexto, pagina = 'oficina.html', sembrado = null, quieto = false } = {}) {
  const srv = url ? null : await servidor(raiz), navegador = contexto ? null : await chromium.launch(), inicio = Date.parse(`${dia}T${hora}-06:00`);
  const c = contexto || await navegador.newContext({ viewport: { width: ancho, height: alto }, screen: { width: ancho, height: alto }, isMobile: movil, hasTouch: movil, serviceWorkers: 'block', timezoneId: 'America/Chihuahua', locale: 'es-MX' });
  const p = await c.newPage(), o = { p, c, errores: [], ahora: inicio, lecturas: 0, relevo, demora, conSenal: true };
  p.on('pageerror', (e) => o.errores.push(e.message)); p.on('console', (m) => { if (/Falló/.test(m.text())) o.errores.push(m.text().slice(0, 300)); });
  const iso = () => new Date(o.ahora).toISOString(), da = (r, x) => r.fulfill({ body: JSON.stringify(x), contentType: 'application/json' }).catch(() => {});
  await p.route((u) => u.hostname !== '127.0.0.2', async (r) => {
    const u = r.request().url(); if (!o.conSenal) return r.abort().catch(() => {});
    if (u.includes('workers.dev')) {
      const n = ++o.lecturas, llega = o.ahora + o.demora * 1000, lista = typeof o.relevo === 'function' ? o.relevo((o.ahora - inicio) / 1000, n) : o.relevo;
      while (o.ahora < llega && !p.isClosed()) await esperar(3);
      if (lista === null) return r.abort().catch(() => {});
      return da(r, { actualizado: iso(), agentes: lista.map((a) => ({ actualizado: iso(), ultima_actividad: iso(), ...a })), archivos_recientes: [] });
    }
    if (/monitos\.json/.test(u)) return da(r, MONITOS(new Date(inicio - 36e5).toISOString()));
    return da(r, { actualizado: '2026-12-01T00:00:00Z', agentes: [], archivos_recientes: [] });
  });
  await p.addInitScript(([s, guardado]) => {
    let n = s; Math.random = () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
    let oculta = false; Object.defineProperty(document, 'hidden', { get: () => oculta }); window.esconder = (v) => { oculta = v; document.dispatchEvent(new Event('visibilitychange')); };
    if (guardado) for (const [k, v] of Object.entries(guardado)) localStorage.setItem(k, v);
  }, [semilla, sembrado]);
  await p.clock.install({ time: inicio }); await p.clock.pauseAt(inicio);
  if (quieto) await p.addInitScript(() => {                                 // para comparar: el reloj fino va de 400 en 400 ms, así dos aperturas dibujan exactamente lo mismo
    const ya = performance.now.bind(performance), cuadro = window.requestAnimationFrame.bind(window), en = () => Math.round(ya() / 400) * 400;
    performance.now = en; window.requestAnimationFrame = (f) => cuadro(() => f(en()));
  });
  await p.goto(`${url || srv.url}/${pagina}?depurar`); await p.waitForFunction(() => window.oficinaLista);
  if (quieto) await p.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important}.lado,#bajar,#alarma{display:none!important}' });
  if (!demora) for (let k = 0, antes = -1; k < 40 && (o.lecturas < 1 || antes !== o.lecturas || k < 6); k++) { antes = o.lecturas; await esperar(15); }   // que lleguen los primeros datos con el reloj parado: así siempre empieza igual
  /* deja pasar el tiempo de la oficina */
  o.pasar = async (seg, { paso = 0.4, cada } = {}) => { for (let s = 0; s < seg - 1e-6; s += paso) { o.ahora += paso * 1000; await p.clock.fastForward(paso * 1000); if (cada) await cada((o.ahora - inicio) / 1000); } };
  /* se va a otra app un rato: nada se dibuja, y regresa */
  o.irse = async (seg) => { await p.evaluate(() => window.esconder(true)); o.ahora += seg * 1000; await p.clock.fastForward(seg * 1000); await p.evaluate(() => window.esconder(false)); };
  o.lista = () => p.evaluate(() => { const D = window.oficinaDepurar; return [...D.agentes.values()].map((a) => ({ id: a.id, nombre: a.nombre, area: a.areaDestino, fase: a.fase, bajo: !!a.bajo, droide: !!a.droide, astro: a.astro || '', texto: a.textoPendiente, cama: (a.lugar && a.lugar.cama && a.lugar.de) || '', turno: a.turno ? a.turno.tarea.cuarto : '', hace: a.turno ? a.turno.estado : '' })); });
  o.quien = async (id) => (await o.lista()).find((a) => a.id === id);
  o.senal = () => p.evaluate(() => document.getElementById('senalTexto').textContent);
  /* pasea la vista por toda la oficina: lo que no se ve no se dibuja, y si un dibujo falla solo se nota ahí */
  o.recorrer = async () => { const [a, b] = await p.evaluate(() => { const E = document.getElementById('escenario'); E.style.scrollBehavior = 'auto'; E.style.overflow = 'auto'; return [Math.ceil(E.scrollWidth / E.clientWidth * 1.4), Math.ceil(E.scrollHeight / E.clientHeight * 1.4)]; });
    for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) { await p.evaluate(([x, y]) => { const E = document.getElementById('escenario'); E.style.overflow = 'auto'; E.scrollTo(x * (E.scrollWidth - E.clientWidth), y * (E.scrollHeight - E.clientHeight)); }, [a > 1 ? i / (a - 1) : 0, b > 1 ? j / (b - 1) : 0]); await o.pasar(0.1, { paso: 0.05 }); } };
  o.fallas = async () => o.errores.concat(await p.evaluate(() => window.oficinaDepurar.fallas()));
  o.cierra = async () => { await p.close(); if (navegador) await navegador.close(); if (srv) await srv.cierra(); };
  return o;
}
