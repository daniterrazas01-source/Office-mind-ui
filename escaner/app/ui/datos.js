// Respaldo de todo lo que guarda la app, y aviso de versiones nuevas (solo cuando el usuario lo pide).
import { h, hoja, avisar, confirmar, bdTodos, bdGuardar } from './base.js';
import { compartir, abrirWeb, eventos, versionApp, pedirVersion, esApp } from './nativo.js';
import { VERSION } from './registro.js';

const APK = 'https://github.com/daniterrazas01-source/Office-mind-ui/raw/claude/magical-goodall-qerkqw/escaner/sonda.apk';
const FUERA = /^sonda\.(latido|registro|perfilAnotado|ultimaPrueba)$/;
export async function guardarRespaldo() {
  const ajustes = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('sonda.') && !FUERA.test(k)) ajustes[k] = localStorage.getItem(k); }
  const r = { sonda: 1, version: VERSION, cuando: Date.now(), ajustes, revisiones: await bdTodos('revisiones'), registros: await bdTodos('registros') };
  compartir(`Respaldo Sonda ${new Date().toISOString().slice(0, 10)}.json`, 'application/json', JSON.stringify(r));
}
/** Revisa que de verdad sea un respaldo antes de tocar nada. */
export function leerRespaldo(texto) {
  let r; try { r = JSON.parse(texto); } catch { return null; }
  if (r?.sonda !== 1 || typeof r.ajustes !== 'object' || !Array.isArray(r.revisiones) || !Array.isArray(r.registros)) return null;
  const ajustes = Object.fromEntries(Object.entries(r.ajustes).filter(([k, v]) => k.startsWith('sonda.') && typeof v === 'string' && !FUERA.test(k)));
  return { ajustes, revisiones: r.revisiones.filter((x) => x && typeof x.id === 'number' && x.carro && x.resumen), registros: r.registros.filter((x) => x && typeof x.id === 'number' && Array.isArray(x.muestras)) };
}
export function restaurar() {
  const a = h('input', { type: 'file', accept: '.json,application/json,*/*' });
  a.addEventListener('change', async () => {
    if (!a.files[0]) return;
    const r = leerRespaldo(await a.files[0].text());
    if (!r) { avisar('Ese archivo no es un respaldo de Sonda', 'aviso'); return; }
    if (!(await confirmar('Restaurar respaldo', [`Trae ${r.revisiones.length} revisiones y ${r.registros.length} grabaciones.`, 'Se suman a las que ya tienes. Los ajustes, carros y tableros se reemplazan por los del respaldo.'], 'Restaurar'))) return;
    for (const [k, v] of Object.entries(r.ajustes)) localStorage.setItem(k, v);
    for (const x of r.revisiones) await bdGuardar('revisiones', x);
    for (const x of r.registros) await bdGuardar('registros', x);
    location.reload();
  });
  hoja('Restaurar respaldo', h('p', 'Elige el archivo que guardaste. Se llama "Respaldo Sonda" y termina en .json.'), h('label.campo', h('span', 'Archivo'), a));
}

export function buscarVersion() {
  if (!esApp) { avisar('Esto solo funciona en la app instalada.'); return; }
  avisar('Buscando…');
  const q = eventos.al('version', (v) => {
    q();
    if (!v?.codigo) { avisar('No pude revisar. Conéctate a internet: el WiFi de un escáner no da salida.', 'aviso'); return; }
    if (v.codigo <= versionApp()) { avisar(`Ya tienes la más nueva, la ${VERSION}.`); return; }
    hoja(`Hay una versión nueva: ${v.version}`, h('ul', { estilo: 'padding-left:20px' }, (v.notas || []).slice(0, 12).map((n) => h('li', String(n)))), h('p.suave', 'Se instala encima de esta: no desinstales nada, así conservas tus datos.'), h('button.boton.principal', { alTocar: () => abrirWeb(/^https:\/\/(github|raw\.githubusercontent)\.com\/daniterrazas01-source\//.test(v.apk) ? v.apk : APK) }, 'Descargar'));
  });
  pedirVersion();
}
