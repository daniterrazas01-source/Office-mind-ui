// Piezas chicas compartidas: crear elementos, hojas, avisos y almacenamiento.
export function h(tag, props, ...hijos) {
  const [n, ...cl] = tag.split('.');
  const e = SVG.has(n) ? document.createElementNS('http://www.w3.org/2000/svg', n) : document.createElement(n || 'div');
  if (cl.length) e.setAttribute('class', cl.join(' '));
  if (props && (props instanceof Node || typeof props !== 'object' || Array.isArray(props))) { hijos.unshift(props); props = null; }
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('al')) e.addEventListener({ alTocar: 'click', alCambiar: 'change', alEscribir: 'input', alEnviar: 'submit' }[k] || k.slice(2).toLowerCase(), v);
    else if (k === 'clase') e.setAttribute('class', [e.getAttribute('class'), v].filter(Boolean).join(' '));
    else if (k === 'valor') e.value = v;
    else if (k === 'estilo') e.style.cssText = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  poner(e, hijos);
  return e;
}
const SVG = new Set(['svg', 'path', 'circle', 'line', 'g', 'rect', 'text', 'polyline', 'polygon', 'defs', 'clipPath', 'tspan']);
export function poner(e, hijos) { for (const x of hijos.flat(9)) if (x != null && x !== false) e.append(x instanceof Node ? x : String(x)); return e; }
export const vaciar = (e, ...hijos) => { e.replaceChildren(); return poner(e, hijos); };

const TRAZOS = {
  inicio: 'M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z', vivo: 'M4 16a8 8 0 1 1 16 0M12 16l4-5M12 16h.01', codigos: 'M12 4 2.8 19.5h18.4zM12 10v4.5M12 17h.01', modulos: 'M8 8h8v8H8zM10 8V4M14 8V4M10 20v-4M14 20v-4M8 10H4M8 14H4M20 10h-4M20 14h-4', mas: 'M4 7h16M4 12h16M4 17h16',
  atras: 'M15 5l-7 7 7 7', cerrar: 'M6 6l12 12M18 6L6 18', bien: 'M5 12.5l4.5 4.5L19 7.5', aviso: 'M12 7v6M12 16.5h.01', info: 'M12 11v6M12 7.5h.01', adelante: 'M9 5l7 7-7 7', bt: 'M7 7.5l10 9L12 21V3l5 4.5-10 9', grabar: 'M12 12m-6 0a6 6 0 1 0 12 0a6 6 0 1 0-12 0', alto: 'M7 7h10v10H7z', editar: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4', agregar: 'M12 5v14M5 12h14', borrar: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', compartir: 'M12 15V4M8 8l4-4 4 4M5 13v6h14v-6', buscar: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l4.5 4.5', girar: 'M4 12h16M8 8l-4 4 4 4M16 8l4 4-4 4',
};
export const icono = (n, t = 22) => h('svg.icono', { viewBox: '0 0 24 24', width: t, height: t, 'aria-hidden': 'true' }, h('path', { d: TRAZOS[n] || '' }));

export const num = (v, d = 0) => (v == null || Number.isNaN(v) ? '—' : typeof v === 'number' ? v.toLocaleString('es-MX', { minimumFractionDigits: d, maximumFractionDigits: d }) : String(v));
export const fecha = (t) => new Date(t).toLocaleString('es-MX', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

/** Avisos cortos abajo de la pantalla. */
export function avisar(texto, tipo = 'info') {
  const z = document.getElementById('avisos');
  const e = h('div.tostada', { clase: tipo, role: 'status' }, texto);
  z.append(e);
  setTimeout(() => { e.classList.add('fuera'); setTimeout(() => e.remove(), 250); }, 4200);
}

/** Hoja que sube desde abajo. Devuelve { cerrar }. */
export function hoja(titulo, ...cuerpo) {
  const antes = document.activeElement;
  const cerrar = () => { if (!f.isConnected) return; f.remove(); pila.delete(cerrar); antes?.focus?.(); };
  const x = h('button.redondo', { alTocar: cerrar, 'aria-label': 'Cerrar' }, icono('cerrar'));
  const f = h('div.velo', { alTocar: (e) => e.target === f && cerrar() }, h('section.hoja', { role: 'dialog', 'aria-modal': 'true', 'aria-label': titulo }, h('header', h('h2', titulo), x), h('div.cuerpo', cuerpo)));
  document.body.append(f);
  pila.add(cerrar);
  x.focus();
  return { cerrar, cuerpo: f.querySelector('.cuerpo') };
}
const pila = new Set();
/** Cierra la hoja de encima (botón atrás de Android). */
export const cerrarHoja = () => { const u = [...pila].at(-1); if (!u) return false; u(); return true; };
export const cerrarHojas = () => { for (const c of [...pila]) c(); };

export function confirmar(titulo, texto, accion, peligro = false) {
  return new Promise((si) => {
    let r = false;
    const x = hoja(titulo, [].concat(texto).map((t) => h('p', t)), h('div.acciones', h('button.boton', { clase: peligro ? 'peligro' : 'principal', alTocar: () => { r = true; x.cerrar(); } }, accion), h('button.boton', { alTocar: () => x.cerrar() }, 'Cancelar')));
    const o = new MutationObserver(() => { if (!x.cuerpo.isConnected) { o.disconnect(); si(r); } });
    o.observe(document.body, { childList: true });
  });
}

// ── Almacén ───────────────────────────────────────────────────────────
export const guardar = (k, v) => { try { localStorage.setItem('sonda.' + k, JSON.stringify(v)); } catch { /* lleno o bloqueado */ } };
export const leer = (k, def) => { try { return JSON.parse(localStorage.getItem('sonda.' + k)) ?? def; } catch { return def; } };
let bd;
const abrir = () => (bd ||= new Promise((si, no) => { const r = indexedDB.open('sonda', 1); r.onupgradeneeded = () => { r.result.createObjectStore('revisiones', { keyPath: 'id' }); r.result.createObjectStore('registros', { keyPath: 'id' }); }; r.onsuccess = () => si(r.result); r.onerror = () => no(r.error); }));
const op = async (t, modo, f) => { const d = await abrir(); return new Promise((si, no) => { const r = f(d.transaction(t, modo).objectStore(t)); r.onsuccess = () => si(r.result); r.onerror = () => no(r.error); }); };
export const bdGuardar = (t, o) => op(t, 'readwrite', (s) => s.put(o));
export const bdTodos = (t) => op(t, 'readonly', (s) => s.getAll());
export const bdBorrar = (t, id) => op(t, 'readwrite', (s) => s.delete(id));

export const AJUSTES = { tema: 'auto', sola: true, unidades: 'metrico', gasolina: 24, cilindrada: 2.0, peso: 1400, taller: '', telefono: '', voz: true, vibrar: true, alertas: [{ s: 'refrigerante', op: '>', v: 108 }, { s: 'volt_ecu', op: '>', v: 15.2 }], ...leer('ajustes', {}) };
export const guardarAjustes = (x) => { Object.assign(AJUSTES, x); guardar('ajustes', AJUSTES); };

/** Convierte a la unidad elegida. */
export function convertir(v, u) {
  if (v == null || typeof v !== 'number' || AJUSTES.unidades === 'metrico') return [v, u];
  switch (u) { case 'km/h': return [v * 0.621371, 'mph']; case 'km': return [v * 0.621371, 'mi']; case '°C': return [v * 1.8 + 32, '°F']; case 'kPa': return [v * 0.145038, 'psi']; case 'L/h': return [v * 0.264172, 'gal/h']; case 'km/L': return [v * 2.35215, 'mpg']; case 'L': return [v * 0.264172, 'gal']; case 'Nm': return [v * 0.737562, 'lb·ft']; default: return [v, u]; }
}

export async function pedirDatos(ruta) { const r = await fetch(new URL('../datos/' + ruta, import.meta.url)); if (!r.ok) throw new Error('No se encontraron los datos ' + ruta); return r.json(); }

/** Emisor mínimo de eventos. */
export class Emisor { #m = new Map(); al(ev, f) { (this.#m.get(ev) || this.#m.set(ev, new Set()).get(ev)).add(f); return () => this.#m.get(ev).delete(f); } emitir(ev, x) { for (const f of [...(this.#m.get(ev) || [])]) try { f(x); } catch (e) { Emisor.alFallar(ev, e); } } }
Emisor.alFallar = (ev, e) => console.error(ev, e);
