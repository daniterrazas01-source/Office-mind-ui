// Revisión completa: junta todo lo que el carro puede decir, lo interpreta y lo guarda.
import { h, hoja, icono, num, fecha, avisar, bdGuardar, bdTodos, bdBorrar, AJUSTES, convertir, confirmar } from './base.js';
import { S, vivo, leerCodigos, nombreCarro, nombreProto, conEnlace, escanearModulos } from './sesion.js';
import { diagnosticar, resumen } from '../motor/diagnostico.js';
import { explicar } from '../motor/dtc.js';
import { SENALES } from '../motor/pids.js';
import { mensajeDe } from '../motor/elm.js';
import { renglonDtc, tablaCuadro } from './codigo.js';
import { compartir, imprimir } from './nativo.js';
import { VERSION } from './registro.js';

export async function revisar() {
  let seguir = true;
  const barra = h('i'), paso = h('h2', 'Preparando'), det = h('p.suave', ' ');
  const x = hoja('Revisión completa', paso, h('div.avance', barra), det, h('button.boton', { alTocar: () => { seguir = false; x.cerrar(); } }, 'Cancelar'));
  const vig = new MutationObserver(() => { if (!paso.isConnected) { seguir = false; vig.disconnect(); } }); vig.observe(document.body, { childList: true });
  const va = (f, t, d = ' ') => { barra.style.transform = `scaleX(${f})`; paso.textContent = t; det.textContent = d; };
  const soltar = vivo.pedir('revision', ['rpm', 'velocidad', 'refrigerante', 'iat', 'map', 'baro', 'ajc1', 'ajl1', 'ajc2', 'ajl2', 'volt_ecu', 'encendido', 'calent', 'km_borrado', 'km_mil', 'nivel', 'maf', 'carga']);
  try {
    va(0.03, 'Leyendo códigos del motor');
    const codigos = await leerCodigos();
    if (!seguir) return;
    va(0.1, 'Buscando la foto del momento de la falla');
    const cuadro = codigos.guardados.length ? await conEnlace((elm, obd) => elm.tarea(() => obd.cuadroCongelado(), 3)).catch(() => null) : null;
    S.cuadro = cuadro;
    va(0.16, 'Leyendo las pruebas internas');
    const pruebas = await conEnlace((elm, obd) => elm.tarea(() => obd.pruebas(), 3)).catch(() => []);
    if (!seguir) return;
    va(0.24, 'Midiendo voltaje y sensores');
    const voltaje = await conEnlace((elm) => elm.tarea(() => elm.voltaje(), 3)).catch(() => null);
    const t0 = Date.now(); while (Date.now() - t0 < 5000 && vivo.valores.ajl1 === undefined && seguir) await new Promise((r) => setTimeout(r, 150));
    const v = { ...vivo.valores };
    soltar(); // Ya se midió: que los datos en vivo no se atraviesen en el escaneo.
    let modulos = [], notaModulos = null, sordos = 0;
    try {
      modulos = await escanearModulos({ seguir: () => seguir, avance: (a) => va(0.28 + 0.68 * (a.hechos / a.total), 'Preguntando a cada módulo', a.previo || a.nombre ? a.previo || `${a.hechos} de ${a.total}: ${a.nombre.replace('?', '')}` : ' ') });
      if (S.modSordos) { sordos = S.modSordos; notaModulos = notaSordos(sordos); }
    } catch (e) { if (e.id !== 'viejo') throw e; notaModulos = mensajeDe(e); }
    if (!seguir) return;
    const hallazgos = diagnosticar({ v, codigos, pruebas, mon: codigos.mon, voltaje, modulos, norteAmerica: S.carro.norteamerica });
    const r = { id: Date.now(), version: VERSION, nombre: nombreCarro(), carro: { ...S.carro }, demo: !!S.demo, proto: nombreProto(), adaptador: S.elm?.stn || S.elm?.propio || S.elm?.version, voltaje, codigos, cuadro, pruebas, modulos, notaModulos, hallazgos, valores: v };
    r.resumen = resumen({ hallazgos, codigos, modulos, sordos, leyo: v.rpm != null || !!codigos.mon });
    const antes = (await bdTodos('revisiones').catch(() => [])).filter((y) => !y.invalida && y.carro.id === r.carro.id && !!y.demo === r.demo).sort((a, b) => b.id - a.id)[0];
    if (antes) r.cambios = comparar(antes, r);
    await bdGuardar('revisiones', r).catch(() => {});
    x.cerrar();
    verRevision(r);
    S.emitir('carro');
  } catch (e) { if (seguir) { x.cerrar(); avisar(mensajeDe(e), 'grave'); } } finally { soltar(); }
}
const todos = (r) => new Map([...r.codigos.guardados, ...r.codigos.pendientes].map((c) => [c.codigo, 'Motor']).concat(r.modulos.flatMap((m) => m.codigos.map((c) => [c.codigo, m.nombre]))));
function comparar(a, b) { const x = todos(a), y = todos(b); return { desde: a.id, nuevos: [...y.keys()].filter((k) => !x.has(k)), idos: [...x.keys()].filter((k) => !y.has(k)) }; }

export const notaSordos = (n) => `Tu escáner no oyó a ninguno de los módulos más comunes de la marca fuera del motor y la transmisión: ${n} direcciones quedaron sin revisar (ABS, bolsas de aire, carrocería y otros). No quiere decir que estén bien.`;

/**
 * La versión 1.0 podía guardar "Sin fallas detectadas" cuando el escáner en realidad no había oído al carro.
 * Esas revisiones se marcan para que nadie se confíe de ellas.
 */
export async function sanear() {
  for (const r of await bdTodos('revisiones')) {
    if (r.version || r.demo || r.invalida || r.modulos.length || unir(r.codigos).length || r.codigos.mon || r.valores?.rpm != null) continue;
    r.invalida = true;
    r.resumen = { nivel: 'aviso', texto: 'No vale: el escáner no oyó al carro' };
    await bdGuardar('revisiones', r);
  }
}

const NOTA = { grave: 'grave', aviso: 'aviso', info: 'info' };
export function verRevision(r) {
  if (r.invalida) {
    const y = hoja(r.nombre, h('div.veredicto.aviso', h('div.sello', icono('aviso', 30)), h('div', h('h1', 'Esta revisión no vale'), h('p.suave.chico', fecha(r.id)))), h('p', 'La hizo una versión anterior de la app con el escáner sin oír al carro. Decía "sin fallas", pero en realidad no leyó nada. Vuelve a hacerla.'), h('button.boton', { alTocar: async () => { await bdBorrar('revisiones', r.id); y.cerrar(); S.emitir('carro'); S.emitir('estado'); } }, 'Borrarla'));
    return;
  }
  const conCod = deModulos(r), sin = r.modulos.filter((m) => !m.codigos.length);
  const g = r.carro.grupo;
  const x = hoja(r.nombre,
    h('div.veredicto', { clase: r.resumen.nivel }, h('div.sello', icono(r.resumen.nivel === 'bien' ? 'bien' : 'aviso', 30)), h('div', h('h1', r.resumen.texto), h('p.suave.chico', fecha(r.id) + (r.demo ? ', carro simulado' : '')))),
    r.cambios && (r.cambios.nuevos.length || r.cambios.idos.length) ? h('div.nota.info', h('h3', `Desde la revisión del ${fecha(r.cambios.desde)}`), r.cambios.nuevos.length ? h('p', `Aparecieron: ${r.cambios.nuevos.join(', ')}`) : null, r.cambios.idos.length ? h('p', `Ya no están: ${r.cambios.idos.join(', ')}`) : null) : null,
    r.hallazgos.length ? h('div', r.hallazgos.map((k) => h('div.nota', { clase: NOTA[k.nivel] }, h('h3', k.titulo), h('p', k.porque), k.revisar.length ? h('ol', k.revisar.map((q) => h('li', q))) : null))) : null,
    h('div', h('h2', { estilo: 'margin-bottom:8px' }, 'Motor'), r.codigos.guardados.length + r.codigos.pendientes.length ? h('div.lista', unir(r.codigos).map((c) => renglonDtc(c, g))) : h('p', 'Sin códigos guardados ni pendientes.')),
    r.cuadro ? tablaCuadro(r.cuadro) : null,
    conCod.length ? conCod.map((m) => h('div', h('h2', { estilo: 'margin-bottom:8px' }, m.nombre), h('div.lista', m.codigos.map((c) => renglonDtc(c, g))))) : null,
    sin.length ? h('div', h('h3', `${sin.length} módulos sin códigos`), h('p.suave', sin.map((m) => m.nombre + (m.error ? ' (no dejó leer)' : '')).join(', '))) : null,
    r.notaModulos ? h('div.nota.aviso', h('p', r.notaModulos)) : null,
    h('div.acciones', h('button.boton.principal', { alTocar: () => imprimir(`Revisión ${r.nombre}`, reporte(r)) }, 'Reporte en PDF'), h('button.boton', { alTocar: () => compartir(`Revision ${r.nombre}.txt`, 'text/plain', texto(r)) }, icono('compartir', 20), 'Compartir texto'), h('button.boton', { alTocar: async () => { if (await confirmar('Borrar esta revisión', 'Se quita del historial del teléfono. No cambia nada en el carro.', 'Borrar', true)) { await bdBorrar('revisiones', r.id); x.cerrar(); S.emitir('carro'); S.emitir('estado'); } } }, 'Borrar')));
}
/** Códigos de cada módulo, sin repetir los del motor que ya salen en su propia sección. */
const deModulos = (r) => { const ya = new Set(unir(r.codigos).map((c) => c.codigo)); return r.modulos.map((m) => (/^(7E0|18DA10F1)$/.test(m.cab) ? { ...m, codigos: m.codigos.filter((c) => !ya.has(c.codigo)) } : m)).filter((m) => m.codigos.length); };
export function unir(c) {
  const m = new Map();
  for (const x of c.guardados) m.set(x.codigo, { ...x, mil: true });
  for (const x of c.pendientes) if (!m.has(x.codigo)) m.set(x.codigo, { ...x, pendiente: true });
  for (const x of c.permanentes || []) if (!m.has(x.codigo)) m.set(x.codigo, { ...x, permanente: true });
  return [...m.values()];
}

export function texto(r) {
  const g = r.carro.grupo, l = [`${AJUSTES.taller || 'Revisión'}: ${r.nombre}`, r.carro.vin ? `VIN ${r.carro.vin}` : '', fecha(r.id), '', r.resumen.texto, ''];
  for (const k of r.hallazgos) l.push(`- ${k.titulo}. ${k.porque}`);
  l.push('', 'Motor:', ...(unir(r.codigos).map((c) => `  ${c.codigo} ${explicar(c.codigo, g).titulo}${c.pendiente ? ' (pendiente)' : ''}`)));
  for (const m of deModulos(r)) l.push('', `${m.nombre}:`, ...m.codigos.map((c) => `  ${c.codigo} ${explicar(c.codigo, g).titulo}${c.tipo ? ` (${c.tipo})` : ''}`));
  return l.join('\n');
}
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function reporte(r) {
  const g = r.carro.grupo, fila = (c, m) => `<tr><td><b>${c.codigo}</b></td><td>${esc(explicar(c.codigo, g).titulo)}${c.tipo ? `<br><small>${esc(c.tipo)}</small>` : ''}</td><td>${esc(m)}</td><td>${c.activo ? 'Presente' : c.pendiente ? 'Pendiente' : 'Guardado'}</td></tr>`;
  const filas = [...unir(r.codigos).map((c) => fila(c, 'Motor')), ...deModulos(r).flatMap((m) => m.codigos.map((c) => fila(c, m.nombre)))].join('');
  const med = ['refrigerante', 'ajl1', 'ajl2', 'volt_ecu', 'iat', 'map', 'baro', 'km_borrado', 'km_mil'].filter((k) => r.valores[k] != null).map((k) => { const s = SENALES[k], [v, u] = convertir(r.valores[k], s.unidad); return `<tr><td>${esc(s.nombre)}</td><td>${num(v, s.dec)} ${u}</td></tr>`; }).join('');
  return `<!doctype html><html lang="es"><meta charset="utf-8"><title>Revisión ${esc(r.nombre)}</title><style>@page{margin:16mm}body{font:11pt/1.45 system-ui,sans-serif;color:#131e58}h1{font-size:20pt;margin:0}h2{font-size:13pt;margin:18pt 0 6pt}table{width:100%;border-collapse:collapse}td,th{border-bottom:1px solid #c0caea;padding:5pt 6pt 5pt 0;text-align:left;vertical-align:top}th{font-size:9pt;color:#4b588f}.top{display:flex;justify-content:space-between;gap:20pt;border-bottom:3px solid #2443b5;padding-bottom:8pt}.v{font-size:15pt;font-weight:600;margin:14pt 0 4pt}.k{margin:8pt 0;padding-left:10pt;border-left:4px solid #a85100;break-inside:avoid}.k.grave{border-color:#bf2020}.k.info{border-color:#4b588f}small{color:#4b588f}ol{margin:3pt 0;padding-left:16pt}tr{break-inside:avoid}</style>
<div class="top"><div><h1>${esc(r.nombre)}</h1>${r.carro.vin ? `VIN ${esc(r.carro.vin)}` : ''}</div><div style="text-align:right"><b>${esc(AJUSTES.taller)}</b><br>${esc(AJUSTES.telefono)}<br>${fecha(r.id)}</div></div>
<p class="v">${esc(r.resumen.texto)}</p>${r.demo ? '<p><b>Carro simulado: estos datos no son reales.</b></p>' : ''}
${r.hallazgos.map((k) => `<div class="k ${k.nivel}"><b>${esc(k.titulo)}</b><br>${esc(k.porque)}${k.revisar.length ? `<ol>${k.revisar.map((q) => `<li>${esc(q)}</li>`).join('')}</ol>` : ''}</div>`).join('')}
<h2>Códigos de falla</h2>${filas ? `<table><tr><th>Código</th><th>Significado</th><th>Módulo</th><th>Estado</th></tr>${filas}</table>` : '<p>No se encontraron códigos.</p>'}
<h2>Módulos revisados (${r.modulos.length})</h2><p>${esc(r.modulos.map((m) => m.nombre).join(', ') || 'Solo motor')}</p>${r.notaModulos ? `<p><b>${esc(r.notaModulos)}</b></p>` : ''}
${r.codigos.mon ? `<h2>Monitores para verificación</h2><table>${r.codigos.mon.lista.map((m) => `<tr><td>${esc(m.nombre)}</td><td>${m.listo ? 'Listo' : 'Falta'}</td></tr>`).join('')}</table>` : ''}
${med ? `<h2>Mediciones</h2><table>${med}${r.voltaje ? `<tr><td>Voltaje en el conector</td><td>${num(r.voltaje, 1)} V</td></tr>` : ''}</table>` : ''}
<p><small>Los códigos señalan un circuito o sistema, no siempre la pieza dañada. Confirma antes de cambiar partes.</small></p></html>`;
}
