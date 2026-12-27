// En vivo: tablero de medidores, lista completa y gráficas con grabación.
import { h, vaciar, icono, hoja, num, convertir, guardar, leer, avisar, bdGuardar } from './base.js';
import { S, vivo, disponibles, senal, nombreCarro, conectado } from './sesion.js';
import { medidor, carriles } from './medidores.js';
import { sinConexion } from './app.js';
import { senalesPropias, fijar } from './propias.js';

const DE_FABRICA = [
  { nombre: 'Manejo', w: [['rpm', 'aguja', 1], ['velocidad', 'aguja'], ['refrigerante', 'aguja'], ['volt_ecu', 'aguja'], ['carga', 'aguja'], ['tps', 'barra'], ['rinde', 'numero'], ['caballos', 'numero'], ['nivel', 'barra']] },
  { nombre: 'Mezcla', w: [['ajc1', 'linea', 1], ['ajl1', 'aguja'], ['maf', 'aguja'], ['o2v_B1S1', 'linea', 1], ['o2v_B1S2', 'linea', 1], ['map', 'aguja'], ['avance', 'aguja']] },
  { nombre: 'Temperaturas', w: [['refrigerante', 'linea', 1], ['aceite', 'aguja'], ['iat', 'aguja'], ['ambiente', 'numero'], ['cat_B1S1', 'aguja']] },
];
let paginas = leer('tableros', null) || structuredClone(DE_FABRICA);
const guardaPag = () => guardar('tableros', paginas);
let sub = 'tablero', iPag = 0;
let elegidas = leer('graficas', ['rpm', 'velocidad', 'ajc1', 'refrigerante']);

export function enVivo(z) {
  if (!conectado()) return sinConexion(z, 'Aquí ves los sensores del carro en tiempo real.');
  const cuerpo = h('div'), seg = h('div.segmentos');
  z.append(seg, cuerpo);
  let quitar = () => {};
  const pinta = () => {
    quitar();
    vaciar(seg, [['tablero', 'Tablero'], ['lista', 'Lista'], ['graficas', 'Gráficas'], ['propias', 'Marca']].map(([k, t]) => h('button', { 'aria-pressed': String(sub === k), alTocar: () => { sub = k; pinta(); } }, t)));
    vaciar(cuerpo);
    quitar = { tablero, lista, graficas, propias: senalesPropias }[sub](cuerpo) || (() => {});
  };
  pinta();
  const q = S.al('estado', () => { if (!conectado()) { quitar(); vaciar(z); sinConexion(z); q(); } });
  return () => { quitar(); q(); };
}

function tablero(z) {
  let editando = false, quitar = () => {};
  const barra = h('div.paginas'), rej = h('div.tablero'), pie = h('div.acciones', { estilo: 'margin-top:16px' });
  z.append(barra, rej, pie);
  let hay = new Set();
  const pinta = () => {
    quitar();
    iPag = Math.min(iPag, paginas.length - 1);
    const p = paginas[iPag], ms = [];
    vaciar(barra, paginas.map((x, i) => h('button', { 'aria-pressed': String(i === iPag), alTocar: () => { iPag = i; pinta(); } }, x.nombre)));
    rej.classList.toggle('editando', editando);
    hay = new Set(disponibles().map((s) => s.id));
    vaciar(rej, p.w.map((w, i) => { if (!editando && !hay.has(w[0])) return null; const m = medidor(w[0], w[1]); if (w[2]) m.el.classList.add('g'); ms.push(m); if (editando) { m.el.tabIndex = 0; m.el.addEventListener('click', () => editar(p, i)); } return m.el; }));
    if (!rej.children.length) rej.append(h('p.suave', { estilo: 'grid-column:1/-1' }, 'Este carro no da ninguno de los datos de esta página. Edítala para poner otros.'));
    vaciar(pie, editando
      ? [h('button.boton.principal', { alTocar: () => { editando = false; guardaPag(); pinta(); } }, 'Terminar'), h('button.boton', { alTocar: () => elegirSenal((id) => { p.w.push([id, 'aguja']); pinta(); }) }, icono('agregar', 20), 'Agregar medidor'), h('button.boton', { alTocar: () => pagina(p) }, 'Página')]
      : [h('button.boton', { alTocar: () => { editando = true; pinta(); } }, icono('editar', 20), 'Editar'), h('button.boton', { alTocar: hud }, 'Proyectar en el parabrisas')]);
    const soltar = vivo.pedir('tablero', p.w.map((w) => w[0]));
    const q = S.al('valores', (v) => ms.forEach((m) => m.pinta(v)));
    ms.forEach((m) => m.pinta(vivo.valores));
    quitar = () => { soltar(); q(); };
  };
  const editar = (p, i) => {
    const w = p.w[i], s = senal(w[0]);
    const cam = (f) => () => { f(); x.cerrar(); pinta(); };
    const x = hoja(s?.nombre || w[0],
      h('div', h('h3', { estilo: 'margin-bottom:8px' }, 'Forma'), h('div.segmentos', [['aguja', 'Aguja'], ['numero', 'Número'], ['barra', 'Barra'], ['linea', 'Línea']].map(([k, t]) => h('button', { 'aria-pressed': String(w[1] === k), alTocar: cam(() => { w[1] = k; }) }, t)))),
      h('div.acciones', h('button.boton', { alTocar: cam(() => { w[2] = w[2] ? 0 : 1; }) }, w[2] ? 'Hacerlo chico' : 'Hacerlo grande'), i > 0 ? h('button.boton', { alTocar: cam(() => { p.w.splice(i - 1, 0, p.w.splice(i, 1)[0]); }) }, 'Mover antes') : null, i < p.w.length - 1 ? h('button.boton', { alTocar: cam(() => { p.w.splice(i + 1, 0, p.w.splice(i, 1)[0]); }) }, 'Mover después') : null, h('button.boton.peligro', { alTocar: cam(() => { p.w.splice(i, 1); }) }, 'Quitar')));
  };
  const pagina = (p) => {
    const n = h('input', { valor: p.nombre });
    const x = hoja('Página', h('label.campo', h('span', 'Nombre'), n), h('div.acciones', h('button.boton.principal', { alTocar: () => { p.nombre = n.value.trim() || p.nombre; guardaPag(); x.cerrar(); pinta(); } }, 'Guardar'), h('button.boton', { alTocar: () => { paginas.push({ nombre: `Página ${paginas.length + 1}`, w: [] }); iPag = paginas.length - 1; guardaPag(); x.cerrar(); pinta(); } }, 'Página nueva'), paginas.length > 1 ? h('button.boton.peligro', { alTocar: () => { paginas.splice(iPag, 1); guardaPag(); x.cerrar(); pinta(); } }, 'Quitar página') : null, h('button.boton', { alTocar: () => { paginas = structuredClone(DE_FABRICA); iPag = 0; guardaPag(); x.cerrar(); pinta(); } }, 'Volver a los originales')));
  };
  pinta();
  const q2 = S.al('carro', pinta), q3 = S.al('disponibles', () => { const n = new Set(disponibles().map((s) => s.id)); if (!editando && paginas[iPag].w.some(([id]) => hay.has(id) !== n.has(id))) pinta(); });
  return () => { quitar(); q2(); q3(); };
}

export function elegirSenal(alElegir, marcadas = null) {
  const b = h('input.entrada', { type: 'search', placeholder: 'Buscar dato', 'aria-label': 'Buscar dato' }), l = h('div.lista');
  const pinta = () => { const q = b.value.toLowerCase(); const mas = [...vivo.halladas.values()].filter((s) => !s.texto && !vivo.extra.has(s.id)); vaciar(l, [...disponibles(), ...mas].filter((s) => s.nombre.toLowerCase().includes(q) || s.original?.toLowerCase().includes(q)).map((s) => h('button', { alTocar: () => { if (s.marca) fijar(s.id); alElegir(s.id); if (marcadas) pinta(); else x.cerrar(); } }, h('span.t', h('b', s.nombre), h('span', s.calculada ? 'Calculado por la app' : s.marca ? `Propio de la marca, ${s.modulo.toLowerCase()}${s.unidad ? ', ' + s.unidad : ''}` : s.unidad || 'Sin unidad')), marcadas?.().includes(s.id) ? icono('bien') : null))); };
  b.addEventListener('input', pinta);
  const x = hoja('Elegir dato', b, l);
  pinta();
}

function lista(z) {
  const b = h('input.entrada', { type: 'search', placeholder: 'Buscar entre los datos', 'aria-label': 'Buscar entre los datos' }), l = h('div.lista', { estilo: 'margin-top:12px' }), r = h('p.suave.chico', { estilo: 'margin-top:10px' });
  z.append(b, r, l);
  const filas = new Map();
  let soltar = () => {};
  const arma = () => {
    const q = b.value.toLowerCase(), ds = disponibles().filter((s) => s.nombre.toLowerCase().includes(q));
    filas.clear();
    vaciar(l, ds.map((s) => { const v = h('span', '—'); filas.set(s.id, [v, s]); return h('button', { alTocar: () => detalle(s) }, h('span.t', h('b', s.nombre), s.calculada ? h('span', 'Calculado por la app') : s.marca ? h('span', `Propio de la marca, ${s.modulo.toLowerCase()}`) : null), h('span.v', v, ' ', h('small', convertir(0, s.unidad)[1]))); }));
    soltar(); soltar = vivo.pedir('lista', ds.map((s) => s.id));
  };
  b.addEventListener('input', arma); arma();
  const pinta = (v) => { for (const [id, [e, s]] of filas) if (v[id] !== undefined) e.textContent = num(convertir(v[id], s.unidad)[0], s.dec); };
  const q = [S.al('valores', pinta), S.al('disponibles', () => { arma(); pinta(vivo.valores); }), S.al('ritmo', (n) => { r.textContent = `${filas.size} datos disponibles, ${num(n, 0)} lecturas por segundo, RPM ${num(vivo.rpmHz, 0)} veces por segundo`; })];
  pinta(vivo.valores);
  return () => { soltar(); q.forEach((f) => f()); };
}
function detalle(s) {
  const c = carriles([s.id], { alto: 220, segundos: 90 });
  const soltar = vivo.pedir('detalle', [s.id]), q = S.al('valores', () => { if (!c.el.isConnected) { q(); soltar(); return; } c.pinta((id) => vivo.historia.get(id)); });
  hoja(s.nombre, c.el, h('p.suave', 'Toca la gráfica para leer un momento exacto.'));
  requestAnimationFrame(() => c.pinta((id) => vivo.historia.get(id)));
}

function graficas(z) {
  const caja = h('div'), pie = h('div.acciones', { estilo: 'margin-top:16px' }), reloj = h('span');
  z.append(caja, pie);
  let c, soltar = () => {}, quieto = false;
  const arma = () => {
    const hay = new Set(disponibles().map((s) => s.id));
    const ids = elegidas.filter((i) => hay.has(i));
    soltar(); soltar = vivo.pedir('graficas', ids);
    if (!ids.length) { c = null; vaciar(caja, h('div.vacia', h('p', 'Elige hasta 6 datos para compararlos en el tiempo.'))); } else { c = carriles(ids, { alto: innerHeight > 700 ? 104 : 80, alMarcar: (m) => { quieto = m != null; if (c && quieto) c.pinta((id) => vivo.historia.get(id), ventana); } }); vaciar(caja, c.el); }
    botones();
  };
  let ventana = null;
  const botones = () => vaciar(pie,
    h('button.boton', { alTocar: () => elegirSenal((id) => { elegidas = elegidas.includes(id) ? elegidas.filter((x) => x !== id) : [...elegidas, id].slice(-6); guardar('graficas', elegidas); arma(); }, () => elegidas) }, icono('agregar', 20), 'Elegir datos'),
    h('button.boton', { clase: vivo.grabando ? 'peligro' : 'principal', alTocar: grabar }, icono(vivo.grabando ? 'alto' : 'grabar', 20), vivo.grabando ? 'Detener' : 'Grabar', reloj));
  const grabar = async () => {
    if (!vivo.grabando) { const ss = elegidas.map(senal).filter(Boolean); if (!ss.length) return; vivo.grabando = { inicio: Date.now(), senales: ss.map((s) => ({ id: s.id, nombre: s.nombre, unidad: s.unidad, dec: s.dec })), muestras: [] }; soltarG = vivo.pedir('grabacion', elegidas); botones(); return; }
    const g = vivo.grabando; vivo.grabando = null; soltarG?.(); reloj.textContent = ''; botones();
    if (g.muestras.length < 3) return;
    await bdGuardar('registros', { id: g.inicio, nombre: nombreCarro(), demo: !!S.demo, dura: g.muestras.at(-1)[0], ...g }).catch(() => avisar('No se pudo guardar la grabación', 'grave'));
    avisar('Grabación guardada en Más › Grabaciones');
  };
  arma();
  const q = S.al('valores', () => { if (vivo.grabando) reloj.textContent = ` ${Math.floor((Date.now() - vivo.grabando.inicio) / 1000)} s`; if (c && !quieto) { const t = Date.now(); ventana = [t - 60000, t]; c.pinta((id) => vivo.historia.get(id)); } });
  return () => { soltar(); q(); };
}
let soltarG = null;

function hud() {
  let espejo = leer('espejo', true);
  const vel = h('div.vel', '0'), r = h('div', '—'), t = h('div', '—'), u = h('small', convertir(0, 'km/h')[1]);
  const e = h('div.hud', { clase: espejo ? 'espejo' : '', alTocar: () => { q(); soltar(); e.remove(); document.exitFullscreen?.().catch(() => {}); } }, vel, u, h('div.otros', h('div', r, h('small', 'rpm')), h('div', t, h('small', convertir(0, '°C')[1]))));
  const soltar = vivo.pedir('hud', ['velocidad', 'rpm', 'refrigerante']);
  const q = S.al('valores', (v) => { vel.textContent = num(convertir(v.velocidad ?? 0, 'km/h')[0]); r.textContent = num(v.rpm); t.textContent = num(convertir(v.refrigerante, '°C')[0]); });
  document.body.append(e);
  document.documentElement.requestFullscreen?.().catch(() => {});
  avisar('Pon el teléfono acostado en el tablero, de noche. Toca para salir.');
}
