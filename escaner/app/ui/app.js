// Arranque y navegación.
import { h, vaciar, icono, num, AJUSTES, pedirDatos, cerrarHoja, cerrarHojas, avisar, hoja, leer } from './base.js';
import { S, nombreCarro, conectado, conectar, desconectar, vivo } from './sesion.js';
import { cargar } from '../motor/dtc.js';
import { inicio, demo } from './inicio.js';
import { enVivo } from './vivo.js';
import { codigos } from './codigos.js';
import { modulos } from './modulos.js';
import { mas, tituloMas } from './mas.js';
import { cargarTorque, cargarMarca } from './propias.js';
import { colorBarra, eventos, compartir, esApp, permisoBt } from './nativo.js';
import { seReinicio, textoRegistro } from './registro.js';
import { otraApp } from './inicio.js';
import { unir, sanear } from './revision.js';

const RUTAS = { inicio: ['Inicio', inicio], vivo: ['En vivo', enVivo], codigos: ['Códigos', codigos], modulos: ['Módulos', modulos], mas: ['Más', mas] };
const cab = h('header.cabecera'), pag = h('main.pagina'), nav = h('nav.nav', { 'aria-label': 'Secciones' });
let salir = null, ruta = 'inicio';

export function ir(r, atras = false) {
  if (!atras && r !== ruta) history.pushState(r, '');
  ruta = r;
  salir?.();
  const [a, b] = r.split('/');
  vaciar(pag); pag.scrollTop = 0;
  salir = RUTAS[a][1](pag, b) || null;
  if (typeof salir !== 'function') salir = null;
  pintaCab(); pintaNav();
}
export function sinConexion(z, texto) {
  z.append(h('div.vacia', texto ? h('p', texto) : null, h('p', 'Conéctate al carro para usar esta parte.'), h('div.acciones', { estilo: 'justify-content:center' }, h('button.boton.principal', { alTocar: () => ir('inicio') }, 'Conectar'), h('button.boton', { alTocar: demo }, 'Usar un carro simulado'))));
  const q = S.al('estado', () => { if (!z.isConnected) return q(); if (conectado()) { q(); ir(ruta, true); } });
  return q;
}
const volt = h('span.volt');
function pintaCab() {
  const [a, b] = ruta.split('/');
  const nivel = S.reconectando ? 'aviso' : conectado() ? 'bien' : S.estado === 'desconectado' ? '' : 'aviso';
  const est = S.reconectando ? 'Reconectando…' : conectado() ? (S.demo ? 'Demostración' : 'Conectado') : S.estado === 'desconectado' ? 'Sin conexión' : S.estado === 'sin-carro' ? 'El carro no contesta' : 'Conectando';
  vaciar(cab, b ? h('button.redondo', { 'aria-label': 'Atrás', alTocar: () => history.back() }, icono('atras')) : null,
    h('div.titulo', h('h1', b ? tituloMas(b) : a === 'inicio' ? (S.carro && conectado() ? nombreCarro() : 'Sonda') : RUTAS[a][0]), h('div.sub', a === 'inicio' || !conectado() || S.reconectando ? est + (conectado() && !S.reconectando && vivo.ritmo > 0.5 ? `, ${num(vivo.ritmo)} lecturas por segundo` : '') : `${nombreCarro()}${S.demo ? ', simulado' : ''}`)), conectado() ? volt : null, h('span.foco', { clase: nivel, title: est }));
  volt.textContent = S.volt == null ? '' : `${num(S.volt, 1)} V`;
}
function pintaNav() {
  const a = ruta.split('/')[0], n = { codigos: S.codigos ? unir(S.codigos).length : 0, modulos: S.modulos ? S.modulos.reduce((t, m) => t + m.codigos.length, 0) : 0 };
  vaciar(nav, Object.entries(RUTAS).map(([k, [t]]) => h('button', { 'aria-current': k === a ? 'page' : null, alTocar: () => ir(k) }, icono(k), t, n[k] ? h('span.cuenta', String(n[k])) : null)));
}
export function aplicarTema() {
  const claro = AJUSTES.tema === 'sol' || (AJUSTES.tema === 'auto' && matchMedia('(prefers-color-scheme: light)').matches);
  document.documentElement.dataset.tema = claro ? 'sol' : 'cabina';
  const color = claro ? '#e6ebfa' : '#121d52';
  document.querySelector('meta[name=theme-color]').content = color;
  colorBarra(color, claro);
}

/** Android llama aquí con el botón de atrás. Devuelve false si ya no hay a dónde regresar. */
globalThis.__atras = () => { if (cerrarHoja()) return true; if (ruta !== 'inicio') { ruta.includes('/') ? ir('mas') : ir('inicio'); return true; } return false; };
addEventListener('popstate', (e) => { if (cerrarHoja()) { history.pushState(ruta, ''); return; } ir(e.state || 'inicio', true); });
eventos.al('error', (t) => avisar(t, 'grave'));
eventos.al('soltar', () => desconectar()); // botón de la notificación
addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrarHoja(); });

aplicarTema();
matchMedia('(prefers-color-scheme: light)').addEventListener('change', aplicarTema);
document.getElementById('app').append(cab, pag, nav);
S.al('estado', () => { if (S.estado === 'desconectado') cerrarHojas(); pintaCab(); pintaNav(); });
S.al('carro', () => { cargarTorque(); cargarMarca(); pintaCab(); });
S.al('codigos', pintaNav); S.al('ritmo', () => { const e = cab.querySelector('.sub'); if (e && ruta === 'inicio' && conectado() && !S.reconectando) e.textContent = `${S.demo ? 'Demostración' : 'Conectado'}, ${num(vivo.ritmo)} lecturas por segundo`; }); S.al('modulos', pintaNav);
let u = 0; S.al('valores', () => { if (Date.now() - u > 1000) { u = Date.now(); volt.textContent = S.volt == null ? '' : `${num(S.volt, 1)} V`; } });
cargar(pedirDatos).catch(() => {});
sanear().then(() => S.emitir('estado')).catch(() => {});
cargarTorque();
history.replaceState('inicio', '');
ir('inicio');
// Trabado de verdad: solo revive si se desconecta del carro. Se dice cómo, y la app se conecta sola en cuanto vuelve.
let guia = null;
S.al('estado', () => {
  if (S.reconectando >= 2 && !guia) guia = hoja('El escáner se trabó', h('p', 'Ya no contesta por Bluetooth. Casi siempre revive así:'), h('ol', { estilo: 'padding-left:22px' }, h('li', 'Desconéctalo del carro'), h('li', 'Cuenta hasta 5'), h('li', 'Vuélvelo a conectar')), h('p.suave', 'Deja la app abierta: en cuanto vuelva se conecta sola y sigue donde iba.'), otraApp(), h('button.boton', { alTocar: () => desconectar() }, 'Dejar de intentar'));
  if (!S.reconectando && guia) { const g = guia; guia = null; g.cerrar(); }
});
S.al('cortes', () => !guia && hoja('El escáner se sigue cortando', h('p', 'Ya se cortó tres veces seguidas. La app lo sigue intentando sola.'), otraApp(), h('p', 'Mándame el registro: ahí dice qué lo está cortando.'), h('button.boton.principal', { alTocar: () => compartir('Registro Sonda.txt', 'text/plain', textoRegistro()) }, 'Compartir registro')));
const antes = leer('ultimo', null);
const d = new URLSearchParams(location.search).get('demo');
if (d) conectar('demo', d, d);
// Como Torque: al abrir se conecta con el último escáner, sin tocar nada.
else if (antes?.dir && (seReinicio || (AJUSTES.sola && esApp && permisoBt()))) conectar(antes.tipo, antes.dir, antes.nombre, 0, !seReinicio);
