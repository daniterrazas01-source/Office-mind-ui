// Datos propios de la marca (OBDb) y PID importados de Torque.
import { h, vaciar, icono, avisar, hoja, leer, guardar, num } from './base.js';
import { S, vivo } from './sesion.js';
import { Senales, deTorque } from '../motor/senales.js';
import { mensajeDe } from '../motor/elm.js';
import { fichaCarro } from './inicio.js';

const llave = () => `propias.${S.carro.id}`;
let estado = null; // { id, halladas: Map clave → {c, r} , corriendo }
const clave = (c) => `${c.p || ''}${c.h}.${c.e || ''}.${c.c}`;

export function senalesPropias(z) {
  if (!S.elm.esCan) { z.append(h('div.vacia', h('p', 'Este carro usa un protocolo anterior a CAN y no entrega datos propios de la marca con este escáner.'))); return; }
  if (!S.senales) { z.append(h('div.vacia', h('p', 'Elige la marca del carro para buscar sus datos propios.'), h('button.boton.principal', { alTocar: fichaCarro }, 'Elegir marca'))); return () => {}; }
  const d = S.senales, sen = new Senales(S.elm, d);
  if (estado?.id !== S.carro.id) estado = { id: S.carro.id, halladas: new Map(), corriendo: false, previas: leer(llave(), []) };
  const barra = h('i'), txt = h('p.suave.chico'), av = h('div', { hidden: true }, h('div.avance', barra), txt), l = h('div.lista'), bot = h('div.acciones', { estilo: 'margin:14px 0' });
  const qElm = S.al('estado', () => { if (S.elm) sen.elm = S.elm; });
  const iM = d.modelos.indexOf(S.carro.modelo);
  const cuenta = (n) => sen.lista(iM, S.carro.año, n).length;
  z.append(h('p', { estilo: 'margin-top:14px' }, S.carro.modelo ? `Hay ${cuenta('modelo')} consultas confirmadas para ${S.carro.modelo} y ${cuenta('marca')} en total para la marca.` : `Hay ${cuenta('marca')} consultas conocidas para esta marca. Si eliges el modelo, la búsqueda es más corta.`), bot, av, l);
  const botones = () => vaciar(bot, estado.corriendo
    ? h('button.boton', { alTocar: () => { estado.corriendo = false; } }, 'Detener')
    : [iM >= 0 && cuenta('modelo') ? h('button.boton.principal', { alTocar: () => correr('modelo') }, 'Buscar los de mi modelo') : null, h('button.boton', { clase: iM >= 0 && cuenta('modelo') ? '' : 'principal', alTocar: () => correr('marca') }, 'Buscar en toda la marca'), S.carro.modelo ? null : h('button.boton', { alTocar: fichaCarro }, 'Elegir modelo'), h('button.boton', { alTocar: importar }, 'Importar de Torque')]);
  const filas = new Map();
  const poner = (c, r) => {
    for (const x of r.valores) {
      const id = `x.${clave(c)}.${x.s.n}.${x.s.b}`;
      if (filas.has(id)) continue;
      const v = h('span', txtDe(x.valor));
      filas.set(id, v);
      const fijo = vivo.extra.has(id);
      const bt = h('button', { alTocar: () => alternar(id, c, x, bt), 'aria-pressed': String(fijo) }, h('span.t', h('b', x.nombre), h('span', x.original)), h('span.v', v, ' ', h('small', x.unidad)), icono(fijo ? 'bien' : 'agregar', 20));
      l.append(bt);
    }
  };
  const alternar = (id, c, x, bt) => {
    if (vivo.extra.has(id)) { vivo.extra.delete(id); bt.lastChild.replaceWith(icono('agregar', 20)); avisar('Quitado de tus datos en vivo'); return; }
    if (typeof x.valor === 'string') { avisar('Este dato no es un número: míralo aquí o en la lista'); return; }
    vivo.extra.set(id, { id, nombre: x.nombre, unidad: x.unidad, min: x.s.i ?? 0, max: Math.min(x.s.x ?? 100, 1e5), dec: x.s.d > 1 || x.s.m < 1 ? 1 : 0, leer: async (elm) => { sen.elm = elm; const r = await sen.leer(c); await elm.aCasa(); return r.valores.find((y) => y.s === x.s)?.valor; } });
    bt.lastChild.replaceWith(icono('bien', 20));
    avisar('Agregado. Ya lo puedes poner en el tablero y las gráficas.');
  };
  const correr = async (nivel) => {
    estado.corriendo = true; av.hidden = false; botones();
    let n = filas.size;
    try {
      if (!S.elm.cap.lista) await S.elm.tarea(() => S.elm.examinar(), 3);
      await sen.descubrir(sen.lista(iM, S.carro.año, nivel), { seguir: () => estado.corriendo && !!S.elm, avance: (a) => { barra.style.transform = `scaleX(${a.hechos / a.total})`; txt.textContent = `${a.hechos} de ${a.total} consultas, ${filas.size} datos encontrados`; }, hallado: (c, r) => { estado.halladas.set(clave(c), { c, r }); poner(c, r); } });
      guardar(llave(), [...estado.halladas.keys()]);
      avisar(filas.size > n ? `${filas.size - n} datos nuevos. Toca uno para agregarlo al tablero.` : 'El carro no contestó más datos de esta lista.');
    } catch (e) { avisar(mensajeDe(e), 'grave'); }
    estado.corriendo = false; if (z.isConnected) botones();
  };
  for (const { c, r } of estado.halladas.values()) poner(c, r);
  // Lo que ya contestó este carro otro día se relee directo.
  if (!estado.halladas.size && estado.previas.length) { const m = new Map(d.cmds.map((c) => [clave(c), c])); (async () => { for (const k of estado.previas) { const c = m.get(k); if (!c || !S.elm || !z.isConnected) continue; const r = await S.elm.tarea(() => sen.leer(c), 1).catch(() => null); if (r) { estado.halladas.set(k, { c, r }); poner(c, r); } } await S.elm?.tarea(() => S.elm.aCasa(), 1).catch(() => {}); })(); }
  pintaTorque(l);
  botones();
  return () => { estado.corriendo = false; qElm(); };
}
const txtDe = (v) => (v == null ? '—' : typeof v === 'number' ? num(v, Number.isInteger(v) ? 0 : 1) : v);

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
    vivo.extra.set(id, { id, nombre: p.nombre, unidad: p.unidad, min: p.min, max: p.max, dec: 1, torque: true, leer: async (elm) => { const cab = p.cab || (elm.bits === 11 ? '7E0' : '18DA10F1'); if (elm.esCan && !/^([0-9A-F]{3}|[0-9A-F]{8})$/.test(cab)) return null; const r = await elm.pedir(p.pet, { cab: elm.esCan ? cab : undefined, filtro: cab.length === 3 && !/^7E/.test(cab) ? ['700', '700'] : undefined, ms: 150 }); const m = r.find((y) => y.bytes[0] !== 0x7f); return m ? +x.fn(m.bytes.slice(p.pet.length / 2)).toFixed(3) : null; } });
  }
}
function pintaTorque(l) {
  const t = leer('torque', []);
  if (!t.length) return;
  l.before(h('p.suave.chico', `${t.length} datos importados de Torque activos. `, h('button.boton.liga', { alTocar: () => { guardar('torque', []); for (const k of [...vivo.extra.keys()]) if (k.startsWith('t.')) vivo.extra.delete(k); avisar('Se quitaron los datos importados'); S.emitir('carro'); } }, 'Quitarlos')));
}
