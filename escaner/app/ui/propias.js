// Datos propios de la marca (OBDb) y PID importados de Torque.
// Cada consulta que el carro contesta se vuelve una "fuente" del ciclo en vivo y sus datos se pueden poner en cualquier medidor.
import { h, vaciar, icono, avisar, hoja, leer, guardar, num, convertir } from './base.js';
import { S, vivo, esperarEnlace, conEnlace } from './sesion.js';
import { Senales, UNIDAD, destino, deTorque } from '../motor/senales.js';
import { MAPA } from '../motor/modulos.js';
import { nodo } from '../motor/gm.js';
import { mensajeDe } from '../motor/elm.js';
import { fichaCarro } from './inicio.js';
import { registrar } from './registro.js';

const clave = (c) => `${c.p || ''}${c.h}.${c.e || ''}.${c.c}`;
const idDe = (k, s) => `x.${k}.${s.b}.${s.l}`;
const cajon = () => 'marca.' + S.carro.id;
const guardado = () => leer(cajon(), { cmds: [], fijos: [] });

/** Escala razonable para una aguja: la base trae el máximo técnico (65535), que no dice nada. */
const RANGO = { celsius: [-40, 150], fahrenheit: [-40, 300], percent: [0, 100], rpm: [0, 8000], kilometersPerHour: [0, 240], degrees: [-30, 60], milliseconds: [0, 20], bars: [0, 20], amps: [-100, 100], newtonMeters: [0, 500] };
function rango(s) {
  const x = s.x ?? 100, i = s.i ?? 0;
  if (s.u === 'volts') return x <= 20 ? [0, 16] : [0, Math.min(x, 500)];
  const r = RANGO[s.u];
  if (r) return [Math.max(r[0], i < 0 ? i : Math.min(0, r[0])), Math.min(r[1], x)];
  return [i, Math.min(x, 10000)];
}
const nombreModulo = (c) => { if (c.h.length === 6) return nodo(parseInt(c.h.slice(2, 4), 16)).replace(/ \(.*/, ''); const m = MAPA[S.carro.grupo], n = m && [...m.lista, ...(m.l29 || [])].find(([d]) => d === c.h || 'DA' + d === c.h)?.[1]; return (n || `Módulo ${c.h}${c.e ? ' ' + c.e : ''}`).replace(/\s*\(.*\)|\?$/g, '').replace(/^\d\d /, ''); };

let sen = null;
/** Deja lista una consulta de la marca: su fuente y una señal por cada dato que trae. */
function preparar(c) {
  const k = clave(c), d = S.senales;
  if (!vivo.fuentes.has(k)) vivo.fuentes.set(k, { base: 500, cada: 500, leer: async (elm) => { sen.elm = elm; const r = await sen.leer(c); return Object.fromEntries(r.valores.map((x) => [idDe(k, x.s), x.valor])); } });
  for (const s of c.s) {
    const [nombre, original] = d.nombres[s.n];
    if (/^unknown/i.test(original)) continue;
    const [min, max] = rango(s), id = idDe(k, s);
    vivo.halladas.set(id, { id, nombre, original, unidad: UNIDAD[s.u] || '', min, max, dec: (s.d ?? 1) > 1 || (s.m ?? 1) % 1 ? 1 : 0, fuente: k, marca: true, modulo: nombreModulo(c), texto: !!s.t || /^(offon|onoff|noyes|yesno|hex)$/.test(s.u || '') });
  }
}
/** Al conectar: recupera lo que este carro ya había contestado y lo que el usuario puso en su tablero. */
export function cargarMarca() {
  for (const m of [vivo.halladas, vivo.extra]) for (const [id, x] of [...m]) if (x.marca) m.delete(id);
  for (const k of [...vivo.fuentes.keys()]) if (!k.startsWith('t.')) vivo.fuentes.delete(k);
  sen = S.senales && S.elm ? new Senales(S.elm, S.senales) : null;
  if (!sen) return;
  const g = guardado(), quiero = new Set(g.cmds);
  if (quiero.size) for (const c of S.senales.cmds) if (quiero.has(clave(c))) preparar(c);
  for (const id of g.fijos) if (vivo.halladas.has(id)) vivo.extra.set(id, vivo.halladas.get(id));
}
/** Agrega o quita un dato de la marca de los que se ven en la lista y los medidores. */
export function fijar(id, si = true) {
  const g = guardado(), f = new Set(g.fijos);
  if (si) { f.add(id); if (vivo.halladas.has(id)) vivo.extra.set(id, vivo.halladas.get(id)); } else { f.delete(id); vivo.extra.delete(id); }
  if (!S.demo) guardar(cajon(), { ...g, fijos: [...f] });
}

let corriendo = false;
const alcanza = (c) => { const t = destino(c); if (!t.bits) return true; if (t.sub != null && S.elm.cap.cea === false) return false; return !t.rx || /^7E[89A-F]$|^18DAF1/.test(t.rx) || S.elm.filtroModo !== null; };
/** Pregunta una vez por cada dato conocido y se queda con los que el carro contesta. */
export async function descubrirMarca({ nivel = 'marca', avance = () => {}, hallado = () => {}, seguir = () => true } = {}) {
  // Primero hay que saber a quién oye este escáner: si no, se dejarían fuera los datos de los demás módulos.
  if (S.elm.esCan && !S.elm.cap.lista) await conEnlace((elm) => elm.tarea(() => elm.examinar(), 2));
  const iM = S.senales.modelos.indexOf(S.carro.modelo);
  const lista = sen.lista(iM, S.carro.año, nivel).filter(alcanza), ok = new Set(guardado().cmds);
  const antes = ok.size;
  try { await sen.descubrir(lista, { seguir, avance, esperarElm: S.demo ? null : esperarEnlace, hallado: (c) => { ok.add(clave(c)); preparar(c); hallado(c); } }); } finally { if (!S.demo) guardar(cajon(), { ...guardado(), cmds: [...ok] }); }
  registrar('Datos de la marca', `${lista.length} consultas, contestan ${ok.size}: ${[...ok].slice(0, 60).join(' ')}`);
  return ok.size - antes;
}

export function senalesPropias(z) {
  if (S.elm && !S.elm.esCan && !S.senales && !(S.elm.esClase2 && !S.carro.grupo)) { z.append(h('div.vacia', h('p', 'Este carro usa un protocolo anterior a CAN y no entrega datos propios de la marca con este escáner.'))); return; }
  if (!S.senales) { z.append(h('div.vacia', h('p', 'Elige la marca del carro para buscar sus datos propios.'), h('button.boton.principal', { alTocar: fichaCarro }, 'Elegir marca'))); return () => {}; }
  if (!sen) cargarMarca();
  const barra = h('i'), txt = h('p.suave.chico'), av = h('div', { hidden: true, estilo: 'margin-top:14px' }, h('div.avance', barra), txt), l = h('div'), bot = h('div.acciones', { estilo: 'margin:14px 0' });
  const b = h('input.entrada', { type: 'search', placeholder: 'Buscar entre los datos de la marca', 'aria-label': 'Buscar entre los datos de la marca', estilo: 'margin-top:14px' });
  z.append(b, bot, av, l);
  const filas = new Map();
  let soltar = () => {};
  const fila = (s) => {
    const v = h('span', '—'), marca = () => icono(vivo.extra.has(s.id) ? 'bien' : 'agregar', 20);
    filas.set(s.id, [v, s]);
    const r = h('button', { 'aria-pressed': String(vivo.extra.has(s.id)), alTocar: () => {
      if (s.texto) { avisar('Este dato no es un número: se ve aquí, pero no cabe en un medidor.'); return; }
      const si = !vivo.extra.has(s.id); fijar(s.id, si); r.lastChild.replaceWith(marca()); r.setAttribute('aria-pressed', String(si));
      avisar(si ? 'Agregado. Ya lo puedes poner en el tablero, la lista y las gráficas.' : 'Quitado de tus datos.');
    } }, h('span.t', h('b', s.nombre), h('span', s.original)), h('span.v', v, ' ', h('small', convertir(0, s.unidad)[1])), marca());
    return r;
  };
  const arma = () => {
    const q = b.value.toLowerCase(), por = new Map();
    for (const s of vivo.halladas.values()) if (!q || s.nombre.toLowerCase().includes(q) || s.original.toLowerCase().includes(q)) (por.get(s.modulo) || por.set(s.modulo, []).get(s.modulo)).push(s);
    filas.clear();
    vaciar(l, [...por].map(([m, ss]) => h('div', { estilo: 'margin-top:18px' }, h('h2', { estilo: 'margin-bottom:8px' }, `${m}, ${ss.length} datos`), h('div.lista', ss.map(fila)))), !vivo.halladas.size && !corriendo ? h('div.vacia', h('p', 'Todavía no se ha encontrado ningún dato propio de este carro.')) : null);
    soltar(); soltar = vivo.pedir('marca', corriendo ? [] : [...filas.keys()]);
    pinta(vivo.valores);
  };
  const pinta = (v) => { for (const [id, [e, s]] of filas) { const x = v[id]; if (x === undefined) continue; e.textContent = typeof x === 'number' ? num(convertir(x, s.unidad)[0], s.dec) : x ?? '—'; } };
  const botones = () => vaciar(bot, corriendo ? h('button.boton', { alTocar: () => { corriendo = false; } }, 'Detener')
    : [h('button.boton', { alTocar: () => correr('marca') }, vivo.halladas.size ? 'Buscar otra vez' : 'Buscar datos'), vivo.halladas.size ? h('button.boton', { alTocar: () => correr('todo') }, 'Buscar también los no confirmados') : null, S.carro.modelo ? null : h('button.boton', { alTocar: fichaCarro }, 'Elegir modelo'), h('button.boton', { alTocar: importar }, 'Importar de Torque')]);
  const correr = async (nivel) => {
    corriendo = true; av.hidden = false; botones(); arma();
    try {
      const n = await descubrirMarca({ nivel, seguir: () => corriendo && !!S.elm, avance: (a) => { barra.style.transform = `scaleX(${a.hechos / a.total})`; txt.textContent = `Buscando los datos propios de la marca: ${a.hechos} de ${a.total}, van ${vivo.halladas.size}`; }, hallado: arma });
      avisar(n > 0 ? `${vivo.halladas.size} datos propios de este carro. Toca uno para agregarlo a tus medidores.` : 'El carro no contestó datos nuevos.');
    } catch (e) { avisar(mensajeDe(e), 'grave'); }
    corriendo = false;
    if (z.isConnected) { av.hidden = true; botones(); arma(); }
  };
  b.addEventListener('input', arma);
  pintaTorque(l);
  botones(); arma();
  // La primera vez en este carro se buscan solos.
  if (!guardado().cmds.length && !vivo.halladas.size && !corriendo) correr('marca');
  const q = S.al('valores', pinta);
  return () => { corriendo = false; soltar(); q(); };
}

function importar() {
  const a = h('input', { type: 'file', accept: '.csv,text/csv,text/plain,*/*' }), t = h('textarea', { rows: 6, placeholder: 'Name,ShortName,ModeAndPID,Equation,Min Value,Max Value,Units,Header' });
  a.addEventListener('change', async () => { if (a.files[0]) t.value = await a.files[0].text(); });
  const x = hoja('Importar de Torque', h('p', 'Usa las mismas listas de PID extendidos (.csv) que Torque Pro. Hay muchas hechas por dueños de cada modelo.'), h('label.campo', h('span', 'Archivo'), a), h('label.campo', h('span', 'O pega el contenido'), t),
    h('button.boton.principal', { alTocar: () => { const l = deTorque(t.value); if (!l.length) { avisar('No encontré PID válidos en ese texto', 'aviso'); return; } const g = leer('torque', []); const ya = new Set(g.map((p) => p.nombre + p.pet)); for (const p of l) if (!ya.has(p.nombre + p.pet)) g.push({ nombre: p.nombre, pet: p.pet, ecuacion: p.ecuacion, min: p.min, max: p.max, unidad: p.unidad, cab: p.cab }); guardar('torque', g); cargarTorque(); x.cerrar(); avisar(`${l.length} datos importados. Ya están en la lista y el tablero.`); S.emitir('carro'); } }, 'Importar'));
}
/** Registra los PID importados como señales en vivo. */
export function cargarTorque() {
  for (const p of leer('torque', [])) {
    const [x] = deTorque(`"${p.nombre.replace(/"/g, '')}",,${p.pet},"${p.ecuacion}",${p.min},${p.max},${p.unidad},${p.cab}`);
    if (!x) continue;
    const id = `t.${p.pet}.${p.cab}.${p.nombre}`;
    vivo.extra.set(id, { id, nombre: p.nombre, unidad: p.unidad, min: p.min, max: p.max, dec: 1, torque: true, fuente: id });
    vivo.fuentes.set(id, { base: 400, cada: 400, leer: async (elm) => { if (!elm.esCan) { const c = /^[0-9A-F]{6}$/.test(p.cab) ? p.cab : elm.esClase2 && !/^01/.test(p.pet) ? '6C10F1' : null; const v = (await elm.pedir(p.pet + (elm.esClase2 && /^22....$/.test(p.pet) ? '01' : ''), { cab: c, rx: c && elm.esClase2 ? c.slice(2, 4) : undefined, ms: 150 })).find((y) => y.bytes[0] !== 0x7f); return v ? { [id]: +x.fn(v.bytes.slice(p.pet.length / 2)).toFixed(3) } : null; } const cab = p.cab || (elm.bits === 11 ? '7E0' : '18DA10F1'); if (!/^([0-9A-F]{3}|[0-9A-F]{8})$/.test(cab)) return null; const n = parseInt(cab, 16); const r = await elm.pedir(p.pet, { cab, filtro: cab.length === 3 && !/^7E/.test(cab) ? ['700', '700'] : undefined, rxProbable: cab.length === 3 ? (n + 8).toString(16).toUpperCase() : undefined, ms: 120 }); const m = r.find((y) => y.bytes[0] !== 0x7f); return m ? { [id]: +x.fn(m.bytes.slice(p.pet.length / 2)).toFixed(3) } : null; } });
  }
}
function pintaTorque(l) {
  const t = leer('torque', []);
  if (!t.length) return;
  l.before(h('p.suave.chico', `${t.length} datos importados de Torque activos. `, h('button.boton.liga', { alTocar: () => { guardar('torque', []); for (const m of [vivo.extra, vivo.fuentes]) for (const k of [...m.keys()]) if (k.startsWith('t.')) m.delete(k); avisar('Se quitaron los datos importados'); S.emitir('carro'); } }, 'Quitarlos')));
}
