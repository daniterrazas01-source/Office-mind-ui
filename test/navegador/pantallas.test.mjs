// Los menús, las fichas y las vistas abren sin fallar, en teléfono, tablet y compu; la copia de un solo archivo también.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { abrir, sesion, quieta, agente, RAIZ } from './_oficina.mjs';

const GENTE = [sesion('codigo', { actividad: 'Coordinando a sus agentes' }), agente('codigo', 'a'), agente('codigo', 'b'), sesion('render', { proyecto: 'EDICION DE VIDEO', actividad: 'Renderizando el video', equipo: 'Calleros — Laptop', dispositivo: 'laptop' }), quieta('uno')];
for (const [aparato, tam] of [['teléfono', { ancho: 390, alto: 800, movil: true }], ['tablet', { ancho: 800, alto: 1200, movil: true }], ['compu', { ancho: 1400, alto: 900 }]]) test(`menús, fichas y vistas en ${aparato}`, async () => {
  const o = await abrir({ ...tam, relevo: GENTE, hora: '15:00:00' }), { p } = o; await o.pasar(5);
  const abierto = (q) => p.evaluate((q) => { const c = document.querySelector('.panel, #panel'); return !!c && c.getBoundingClientRect().width > 0 && c.innerText.trim().length > 20 ? '' : q; }, q);
  for (const id of ['irSeguir', 'irTexto', 'irHorario']) { await p.evaluate((id) => document.getElementById(id).click(), id); await o.pasar(0.8); assert.equal(await abierto(id), ''); }
  const ids = (await o.lista()).filter((a) => !/^droide-(bb8|r2|mse)$/.test(a.id)).map((a) => a.id); assert.ok(ids.length >= 14);
  for (const id of ids) { await p.evaluate((id) => { const D = window.oficinaDepurar; D.fichaAgente(D.agentes.get(id)); }, id); await o.pasar(0.4); assert.equal(await abierto('ficha de ' + id), ''); }
  for (const b of await p.$$eval('.pisos button', (l) => l.map((_, i) => i))) { await p.evaluate((i) => document.querySelectorAll('.pisos button')[i].click(), b); await o.pasar(0.8); }
  for (const vista of ['auto', 'lista', 'nombres', 'completa', 'limpia']) { await p.evaluate(() => document.getElementById('irTexto').click()); await p.evaluate((v) => document.querySelector(`[data-vista="${v}"]`).click(), vista); await o.pasar(1.2); assert.equal(await p.evaluate(() => document.body.dataset.vista), vista); }
  assert.deepEqual(await o.fallas(), []); await o.cierra();
});
test('el botón de la alarma: apagado en teléfono, prendido en tablet, y se queda como lo dejes', async () => {
  for (const [ancho, alto, sale] of [[390, 800, false], [800, 1200, true]]) {
    const o = await abrir({ ancho, alto, movil: true, hora: '22:00:00' }), ve = () => o.p.evaluate(() => getComputedStyle(document.getElementById('alarma')).display !== 'none'); await o.pasar(4); assert.equal(await ve(), sale);
    await o.p.evaluate(() => { document.getElementById('irHorario').click(); document.getElementById('opcionAlarma').click(); }); await o.pasar(0.8); assert.equal(await ve(), !sale); assert.equal(await o.p.evaluate(() => localStorage.getItem('oficina.botonAlarma')), sale ? 'no' : 'si'); await o.cierra();
  }
});
test('la copia de un solo archivo se arma y abre', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oficina-')); execFileSync('node', [path.join(RAIZ, 'tools/armar_artefacto.mjs'), path.join(dir, 'copia.html')]);
  const o = await abrir({ raiz: dir, pagina: 'copia.html', relevo: GENTE }).catch((e) => { throw new Error('La copia no abre: ' + e.message.split('\n')[0]); }); await o.pasar(4);
  assert.ok(await o.p.evaluate(() => [...document.querySelectorAll('.letrero')].filter((x) => x.offsetWidth && x.style.left).length) >= 30); assert.deepEqual(await o.fallas(), []); await o.cierra(); fs.rmSync(dir, { recursive: true });
});
