// Estado de la conexión, el carro y los datos en vivo. Las pantallas solo leen de aquí y escuchan eventos.
import { Emisor, AJUSTES, leer, guardar, avisar, pedirDatos } from './base.js';
import { Elm, ErrorElm, mensajeDe, PROTOCOLOS } from '../motor/elm.js';
import { Obd } from '../motor/obd.js';
import { PIDS, SENALES } from '../motor/pids.js';
import { leerVin } from '../motor/vin.js';
import { modeloGm } from '../motor/gm.js';
import { Modulos } from '../motor/modulos.js';
import { Agenda } from '../motor/agenda.js';
import { ElmSimulado, Carro, CARROS } from '../motor/simulador.js';
import * as nativo from './nativo.js';
import { registrar, anexar, latir } from './registro.js';

export const S = Object.assign(new Emisor(), {
  estado: 'desconectado', // desconectado | adaptador | carro | listo
  paso: '', elm: null, obd: null, carro: null, demo: null, volt: null, dir: null, codigos: null, modulos: null, senales: null,
});
const cambia = (x) => { Object.assign(S, x); S.emitir('estado'); };
export const conectado = () => S.estado === 'listo';

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
let turno = 0;
/** sola: la app lo intenta por su cuenta al abrirse. Si el escáner no está cerca no es un error, solo se queda en el inicio. */
export async function conectar(tipo, dir, nombre, intento = 0, sola = false) {
  if (S.elm) desconectar();
  const yo = ++turno;
  cortes.length = 0;
  cambia({ estado: 'adaptador', sola, paso: `Conectando con ${nombre || 'el adaptador'}`, error: null, demo: null, reconectando: 0, cortado: false });
  registrar('Conectar', `${tipo} ${nombre || ''}${intento ? `, vuelta ${intento + 1}` : ''}${sola ? ', sola al abrir' : ''}`);
  try {
    let t;
    if (tipo === 'demo') { const car = new Carro(CARROS[dir]); t = new ElmSimulado(car, { retardo: 28, dice: 'ELM327 v1.5' }); S.demo = dir; } else t = await nativo.abrir(tipo, dir);
    if (yo !== turno) { t.cerrar(); return; }
    const elm = new Elm(t);
    S.elm = elm; S.dir = { tipo, dir, nombre }; S.sola = false;
    vigilar(elm);
    const paso = (p) => cambia({ paso: p });
    await elm.tarea(() => elm.iniciar(paso), 9);
    conPerfil(elm);
    if (S.demo) elm.pausa = 0; else cuidar(elm);
    S.volt = await elm.tarea(() => elm.voltaje(), 9).catch(() => null);
    registrar('Adaptador', `${t.modo || ''}, ${elm.version} ${elm.stn || elm.propio || ''} ${S.volt ?? '?'} V`);
    if (tipo !== 'demo') guardar('ultimo', S.dir);
    nativo.despierta(true);
    await conectarCarro();
  } catch (e) {
    if (yo !== turno) return; // El usuario canceló o empezó otra conexión.
    registrar('No conectó', mensajeDe(e));
    const x = S.elm; S.elm = null;
    if (x) { if (e.id !== 'cerrado') anexar(x, 45); x.cerrar(); }
    // Se trabó mientras se configuraba. El comando que lo trabó ya quedó anotado y en la siguiente vuelta no se manda.
    if (x && !S.demo && intento < 3 && ['cerrado', 'tiempo', 'sordo'].includes(e.id)) {
      cambia({ estado: 'adaptador', elm: null, obd: null, paso: 'El escáner se trabó. Vuelvo a intentar de otra forma' });
      await espera(e.id === 'sordo' ? 1500 : 5000);
      if (yo === turno) await conectar(tipo, dir, nombre, intento + 1);
      return;
    }
    cambia({ estado: 'desconectado', elm: null, obd: null, error: sola && !x ? null : mensajeDe(e) });
    nativo.despierta(false);
  }
}

// ── Lo que ya se sabe de cada escáner ─────────────────────────────────
// Qué comandos hace de verdad, comprobado contra un carro (ver Elm.perfil). Se aprende una vez y se recuerda.
function conPerfil(elm) {
  if (S.demo) return elm;
  const k = llavePerfil(elm), t = leer('perfiles', {});
  // La 1.3 lo guardaba solo por dirección; dos escáneres WiFi comparten la misma.
  if (!t[k] && t[S.dir.dir]) { t[k] = t[S.dir.dir]; delete t[S.dir.dir]; guardar('perfiles', t); }
  elm.perfil = { ...(t[k] || {}) };
  elm.alPerfil = (p) => { const x = leer('perfiles', {}); x[k] = { ...p }; guardar('perfiles', x); };
  // Si a eso mismo ya había contestado, no fue culpa de la pregunta sino de la prisa: se le da más respiro el resto de la conexión.
  elm.alTrabar = (cmd, antes) => { registrar('Se quedó mudo con', cmd + (antes ? ', y a eso ya había contestado' : '')); if (antes) elm.piso = elm.pausa = Math.min(60, elm.pausa + 10); };
  return elm;
}
const llavePerfil = (elm) => `${S.dir?.dir} ${elm.version}`;
export function olvidarEscaner() { const t = leer('perfiles', {}); if (S.elm) delete t[llavePerfil(S.elm)]; guardar('perfiles', t); guardar('suave2', {}); registrar('Se olvidó lo aprendido de este escáner'); }

// ── Cuando el Bluetooth se corta ──────────────────────────────────────
// Cada escáner recuerda qué tan delicado es: si se corta leyendo en vivo sin que ninguna pregunta lo haya dejado mudo,
// la siguiente vez va más despacio. pausa: respiro al empezar, en ms · min: hasta dónde se le puede quitar.
const RITMO = [{ pausa: 25, min: 0 }, { pausa: 40, min: 20 }, { pausa: 100, min: 60, multi: false }];
const suavidad = () => Math.min(RITMO.length - 1, leer('suave2', {})[S.dir?.dir] || 0);
export const nivelSuave = suavidad;
const cuidar = (elm) => { if (!elm.fuerte) elm.pausa = RITMO[suavidad()].pausa; };
const cuidarObd = (obd) => { if (!S.demo && !S.elm?.fuerte && RITMO[suavidad()].multi === false) obd.multi = false; return obd; };
function ponerSuave(n) { const s = leer('suave2', {}); n = Math.max(0, Math.min(RITMO.length - 1, n)); if (n === (s[S.dir.dir] || 0)) return; s[S.dir.dir] = n; guardar('suave2', s); registrar('Ritmo de este escáner', `nivel ${n}`); }
export const olvidarRitmo = () => guardar('suave2', {});

const cortes = [];
function vigilar(elm) {
  elm.alCerrar = (motivo) => {
    if (S.elm !== elm) return;
    const enVivo = vivo.quien.size > 0;
    vivo.parar(true);
    registrar('SE CORTÓ', `${motivo || 'sin motivo'}. ${enVivo ? 'Leyendo en vivo' : 'Sin leer en vivo'}, ritmo ${suavidad()}, silencios ${elm.mudos}, reinicios ${elm.reinicios}`);
    anexar(elm);
    // Todavía se estaba conectando: lo pendiente truena con 'cerrado' y conectar() decide si reintenta.
    if (!S.demo && (S.estado === 'adaptador' || S.estado === 'carro')) return;
    if (S.demo || S.estado !== 'listo') { S.elm = null; if (S.estado !== 'desconectado') cambia({ estado: 'desconectado', obd: null, error: (motivo || '').split('|')[0] || 'Se perdió la conexión con el adaptador.' }); nativo.despierta(false); return; }
    if (enVivo && !elm.fuerte && !elm.mudos) ponerSuave(suavidad() + 1);
    cortes.push(Date.now());
    reconectar();
  };
}
async function reconectar() {
  const yo = turno, { tipo, dir } = S.dir, { protoCarro: proto, cap } = S.elm, previo = S.obd;
  const seguidos = cortes.filter((t) => Date.now() - t < 120000).length;
  if (seguidos === 1) avisar('Se cortó la conexión. Reconectando sola…', 'aviso');
  if (seguidos === 3) S.emitir('cortes', seguidos);
  // Cuando un clon se traba de verdad no revive hasta que se desconecta del carro: hay que darle tiempo al usuario de hacerlo.
  const ESPERAS = [700, 1500, 2500, 3500, 5000], inicio = Date.now();
  for (let i = 0; Date.now() - inicio < 240000 && seguidos < 7; i++) {
    cambia({ reconectando: i + 1 });
    await espera(ESPERAS[Math.min(i, ESPERAS.length - 1)]);
    if (yo !== turno) return;
    let elm = null;
    try {
      const t = await nativo.abrir(tipo, dir);
      if (yo !== turno) { t.cerrar(); return; }
      elm = new Elm(t);
      await elm.tarea(() => elm.iniciar());
      conPerfil(elm);
      cuidar(elm);
      const contesta = await elm.tarea(() => elm.reanudar(proto));
      if (yo !== turno) { elm.cerrar(); return; }
      Object.assign(elm.cap, cap);
      S.elm = elm;
      S.obd = cuidarObd(Object.assign(new Obd(elm), { pids: previo.pids, porEcu: previo.porEcu, directo: previo.directo, sueltos: previo.sueltos, sinDigito: previo.sinDigito, malos: previo.malos, paresMalos: previo.paresMalos }));
      vigilar(elm);
      registrar('Reconectó', `intento ${i + 1}, ${t.modo || ''}, el carro ${contesta ? 'contesta' : 'no contesta'}`);
      cambia({ reconectando: 0 });
      vivo.arrancar();
      avisar('Conectado de nuevo');
      return;
    } catch (e) { registrar(`Reintento ${i + 1}`, mensajeDe(e)); if (elm && !elm.cerrado) elm.cerrar(); }
  }
  if (yo !== turno) return;
  registrar('Se rindió', `${seguidos} cortes en 2 minutos`);
  S.elm = null;
  nativo.despierta(false);
  cambia({ estado: 'desconectado', obd: null, reconectando: 0, cortado: true, error: seguidos >= 7 ? 'El escáner corta la conexión una y otra vez, aun yendo despacio.' : 'Se cortó la conexión y el escáner ya no contesta.' });
}
/** Espera a que termine una reconexión. Devuelve el adaptador nuevo, o null si no se pudo. */
export const esperarEnlace = () => new Promise((si) => {
  const listo = () => S.estado !== 'listo' ? null : !S.reconectando && S.elm && !S.elm.cerrado ? S.elm : undefined;
  const ya = listo(); if (ya !== undefined) { si(ya); return; }
  const q = S.al('estado', () => { const x = listo(); if (x !== undefined) { q(); si(x); } });
});
/** Corre algo con el adaptador; si se corta a la mitad, espera la reconexión y lo repite. */
export async function conEnlace(fn, veces = 3) {
  for (let i = 1; ; i++) {
    try { return await fn(S.elm, S.obd); } catch (e) { if (e.id !== 'cerrado' || i >= veces || S.demo || !(await esperarEnlace())) throw e; }
  }
}

/** Botón "Intentar de nuevo" cuando el carro no contestaba. */
export async function otraVez() { try { await conectarCarro(); } catch { const { tipo, dir, nombre } = S.dir; S.elm = null; await conectar(tipo, dir, nombre); } }
async function conectarCarro() {
  const { elm } = S;
  cambia({ estado: 'carro', error: null });
  try {
    await elm.tarea(() => elm.conectarCarro((paso) => cambia({ paso }), S.demo ? null : leer('protos', {})[S.dir.dir]), 9);
    if (!S.demo) guardar('protos', { ...leer('protos', {}), [S.dir.dir]: elm.protoCarro });
  } catch (e) { if (elm.cerrado || e.id === 'sordo') throw e; anexar(elm, 25); cambia({ estado: 'sin-carro', error: mensajeDe(e) }); return; }
  const obd = cuidarObd(new Obd(elm));
  S.obd = obd;
  cambia({ paso: 'Leyendo los datos del carro' });
  await elm.tarea(() => obd.soportados(), 9);
  // Contestó al buscar el protocolo, así que algo tiene que entregar. Si no, el sordo es el escáner.
  if (!obd.pids.size) throw new ErrorElm('sordo');
  const vin = await elm.tarea(() => obd.vin(), 9).catch(() => null);
  await identificar(vin);
  if (elm.cerrado) throw new ErrorElm('cerrado');
  registrar('Carro', `${nombreCarro()}, ${nombreProto()}, computadoras ${[...obd.porEcu.keys()].join(' ')}, ${obd.pids.size} datos`);
  if (!S.demo) { const p = JSON.stringify(elm.perfil); if (p !== leer('perfilAnotado', '')) { guardar('perfilAnotado', p); registrar('Lo que sabe hacer este escáner', p); anexar(elm, 70); } }
  S.codigos = null; S.modulos = null; S.errorCodigos = null;
  cambia({ estado: 'listo', paso: '' });
  vivo.arrancar();
  leerCodigos().catch(() => {});
}
export function desconectar() { turno++; latir(false); const e = S.elm; if (!e) nativo.cancelar(); vivo.parar(); S.elm = null; e?.cerrar(); nativo.despierta(false); cambia({ estado: 'desconectado', elm: null, obd: null, demo: null, codigos: null, modulos: null, error: null, reconectando: 0 }); }

// ── El carro ──────────────────────────────────────────────────────────
async function identificar(vin) {
  const v = leerVin(vin) || {};
  // Sin VIN se reconoce por el juego de datos que entrega: así no se confunde con el carro anterior.
  const id = vin || 'sin-vin ' + [...S.obd.porEcu].map(([e, s]) => `${e}:${[0, 1, 2, 3, 4, 5, 6].map((k) => { let n = 0; for (let i = 1; i <= 32; i++) n = n * 2 + (s.has(k * 32 + i) ? 1 : 0); return n.toString(36); }).join('.')}`).join(' ');
  const g = leer('carros', {});
  S.carro = { id, vin: vin || null, marca: v.marca || null, grupo: v.grupo || null, año: v.año || null, pais: v.pais || null, norteamerica: v.norteamerica ?? true, modelo: null, apodo: null, ...g[id] };
  // En GM el VIN dice casi siempre el modelo. Si el usuario ya eligió uno, se respeta.
  const modelo = S.demo ? CARROS[S.demo].modelo : !S.carro.modelo && S.carro.grupo === 'gm' && vin ? modeloGm(vin, S.carro.año) : null;
  await elegirCarro(modelo ? { modelo } : {});
}
export async function elegirCarro(x) {
  Object.assign(S.carro, x);
  const g = leer('carros', {});
  g[S.carro.id] = { ...S.carro, visto: Date.now() };
  if (!S.demo) guardar('carros', g);
  // Antes de CAN solo hay datos propios para GM (red Clase 2), y son otros.
  const g2 = S.carro.grupo, cuales = !S.elm || S.elm.esCan ? g2 : S.elm.esClase2 && g2 === 'gm' ? 'gm_clase2' : null;
  S.senales = cuales ? await pedirDatos(`senales/${cuales}.json`).catch(() => null) : null;
  S.emitir('carro');
}
export const nombreCarro = (c = S.carro) => (!c ? '' : c.apodo || [c.marca, c.modelo?.replace(new RegExp(`^${c.marca} `, 'i'), ''), c.año].filter(Boolean).join(' ') || (c.vin ? 'Carro sin identificar' : 'Carro sin VIN'));
export const nombreProto = () => (S.elm?.protoCarro ? PROTOCOLOS[S.elm.protoCarro][0] : '');

/** ¿Este escáner con este carro llega a algo más que el motor? */
export const hayModulos = () => Modulos.alcanza(S.elm, S.carro?.grupo);
/** Escanea todos los módulos y deja escrito cómo le fue. */
export async function escanearModulos(op) {
  const m = new Modulos(S.elm, S.carro.grupo || 'generico');
  const r = await m.escanear({ senales: S.senales, año: S.carro.año, esperarElm: S.demo ? null : esperarEnlace, ...op });
  S.modulos = r; S.modSordos = m.sordos || 0;
  if (!S.demo && S.elm) { registrar('Módulos', `${r.length} contestaron (${r.map((x) => x.cab + (x.sub != null ? '/' + x.sub.toString(16) : '')).join(' ')}), ${S.modSordos} sin poder oírse, filtro ${S.elm.filtroModo}`); if (r.length <= 2) anexar(S.elm, 80); }
  S.emitir('modulos');
  return r;
}
/** Formas raras de oír a los demás módulos, solo si el usuario lo pide: pueden trabar a un clon. */
export async function otrasFormas(avance) {
  const m = new Modulos(S.elm, S.carro.grupo || 'generico');
  const r = await m.otrasFormas({ avance, esperarElm: S.demo ? null : esperarEnlace });
  registrar('Otras formas de oír módulos', `${r.notas.join(', ') || 'ya se habían probado todas'}${r.encontrada ? `. FUNCIONA: ${S.elm.filtroModo}` : ''}`);
  if (S.elm) anexar(S.elm, 160);
  return r.encontrada;
}
export async function leerCodigos() {
  try {
    await conEnlace(async (elm, obd) => {
      const c = await elm.tarea(() => obd.codigos(), 3);
      S.codigos = { ...c, mon: await elm.tarea(() => obd.monitores(), 3), cuando: Date.now() };
    });
    S.errorCodigos = null;
  } catch (e) { S.errorCodigos = mensajeDe(e); S.emitir('codigos'); throw e; }
  S.emitir('codigos');
  return S.codigos;
}

// ── Señales calculadas ────────────────────────────────────────────────
const hayDato = (id) => { const s = SENALES[id]; return !!s && !!S.obd?.pids.has(s.pid) && !vivo.nulas.has(id); };
/** De dónde sale el gasto de gasolina en este carro. Se pide solo lo necesario: cada dato de más hace más lentos a los otros. */
const deAire = () => (hayDato('consumo') ? ['consumo'] : hayDato('maf') ? ['maf'] : hayDato('maf_a') ? ['maf_a'] : ['map', 'rpm', 'iat']);
const lph = (v) => {
  if (v.consumo != null) return v.consumo;
  let maf = v.maf ?? v.maf_a;
  // Sin MAF: se estima el aire con la presión del múltiple y la cilindrada.
  if (maf == null && v.map != null && v.rpm != null && v.iat != null) maf = (v.rpm * v.map * (S.carro?.cilindrada || AJUSTES.cilindrada) * 0.8 * 28.97) / (120 * 8.314 * (v.iat + 273.15));
  return maf == null ? null : (maf * 3600) / (14.7 * 745);
};
const D = (id, nombre, unidad, min, max, dec, usa, fn) => ({ id, nombre, unidad, min, max, dec, usa, fn, calculada: true });
export const CALCULADAS = {
  gasto: D('gasto', 'Gasto de gasolina', 'L/h', 0, 30, 1, deAire, lph),
  rinde: D('rinde', 'Rendimiento instantáneo', 'km/L', 0, 30, 1, () => [...deAire(), 'velocidad'], (v) => { const l = lph(v); return l == null || v.velocidad == null ? null : v.velocidad < 3 ? 0 : Math.min(99, v.velocidad / Math.max(l, 0.05)); }),
  caballos: D('caballos', 'Potencia estimada', 'hp', 0, 300, 0, deAire, (v) => { const l = lph(v); return l == null ? null : l * 745 * 14.7 / 3600 * 1.25; }),
  turbo: D('turbo', 'Presión de turbo o vacío', 'kPa', -90, 160, 0, () => ['map', 'baro'], (v) => (v.map == null ? null : v.map - (v.baro ?? 101))),
  volt_ad: D('volt_ad', 'Voltaje de la batería', 'V', 8, 16, 1, () => [], () => S.volt),
};
export const senal = (id) => SENALES[id] || CALCULADAS[id] || vivo.extra.get(id) || vivo.halladas.get(id);
/** Señales que este carro sí entrega, más las que el usuario agregó. */
export function disponibles() {
  if (!S.obd) return [];
  const r = Object.values(SENALES).filter((s) => hayDato(s.id) && !S.obd.malos.has(s.pid));
  for (const c of Object.values(CALCULADAS)) if (c.id === 'turbo' ? hayDato('map') : c.usa().every(hayDato)) r.push(c);
  return [...r, ...vivo.extra.values()];
}

// ── Ciclo en vivo ─────────────────────────────────────────────────────
/**
 * extra: datos de la marca o de Torque que el usuario agregó · halladas: los que el carro contesta aunque nadie los haya agregado
 * fuentes: clave → { cada: ms, leer(elm) → { id: valor } }. Una pregunta de la marca trae varios datos: se hace una sola vez.
 */
export const vivo = {
  valores: {}, historia: new Map(), extra: new Map(), halladas: new Map(), fuentes: new Map(), nulas: new Set(), quien: new Map(),
  activo: false, ritmo: 0, rpmHz: 0, grabando: null, agenda: new Agenda(), vuelta: 0,
  /** Una pantalla avisa qué señales necesita; al irse llama a la función que regresa. */
  pedir(quien, ids) { this.quien.set(quien, new Set(ids)); return () => this.quien.delete(quien); },
  arrancar() { this._ciclo(S.elm); },
  parar(conservar = false) { this.activo = false; this.vuelta++; this.agenda.olvidar(); this.valores = {}; S.emitir('valores', {}); if (!conservar) { this.nulas.clear(); this.historia.clear(); } },

  /** Qué hay que leer para lo que se está viendo. RPM y velocidad van siempre: son el pulso de la conexión y del viaje. */
  _necesita() {
    const pids = new Set(), fuentes = new Map(), hay = S.obd.pids;
    const ver = (id) => { const s = SENALES[id]; if (s) { if (hay.has(s.pid) && !S.obd.malos.has(s.pid)) pids.add(s.pid); return; } const x = this.extra.get(id) || this.halladas.get(id); const f = x && this.fuentes.get(x.fuente); if (f) fuentes.set(x.fuente, f.cada); };
    ver('rpm'); ver('velocidad');
    let mirando = false;
    for (const q of this.quien.values()) for (const id of q) { mirando = true; const c = CALCULADAS[id]; if (c) c.usa().forEach(ver); else ver(id); }
    return { pids, fuentes, mirando };
  },

  async _ciclo(elm) {
    const yo = ++this.vuelta;
    this.activo = true;
    const { obd } = S, minimo = S.demo ? 0 : RITMO[suavidad()].min, fantasmas = new Map();
    let cambio = false;
    let n = 0, t0 = performance.now(), lect = 0, rpms = 0, buenas = 0, vida = Date.now(), silencio = 0, proximo = performance.now() + 10000;

    // Apagaron el carro o el adaptador se confundió. Primero se intenta arreglar; si no, mejor sin datos que con datos viejos.
    const callado = async () => {
      const s = Date.now() - vida;
      if (silencio < 1 && s > 1500) { silencio = 1; registrar('Silencio en vivo, se restablece el adaptador'); anexar(elm, 12); await elm.tarea(() => elm.restablecer(), 0).catch(() => {}); return; }
      if (silencio < 2 && s > 4000) { silencio = 2; await elm.tarea(() => elm.revivir(), 0).catch(() => {}); return; }
      if (silencio < 3 && s > 7000) { silencio = 3; this.valores = {}; S.emitir('valores', {}); avisar('El carro dejó de contestar. Revisa que la llave siga en ON.', 'aviso'); }
      if (silencio < 3) { await espera(60); return; }
      if (s > 10 * 60000) { registrar('Se desconecta sola', '10 minutos sin respuesta del carro'); desconectar(); avisar('Me desconecté: el carro lleva 10 minutos apagado y el escáner gasta batería.', 'aviso'); return; }
      // Al carro se le pregunta de vez en cuando; mientras, el voltaje lo contesta el puro escáner.
      for (let i = 0; i < 4 && !elm.cerrado && yo === this.vuelta; i++) { S.volt = await elm.tarea(() => elm.voltaje(), 0).catch(() => S.volt); await espera(250); }
    };

    while (S.elm === elm && !elm.cerrado && yo === this.vuelta) {
      try {
        const { pids, fuentes, mirando } = this._necesita();
        // Si hay un escaneo en marcha y nadie mira datos, la línea ya está ocupada: no hay que atravesarse.
        if (!mirando && performance.now() - elm.finOtro < 500) { vida = Date.now(); await espera(150); continue; }
        if (++n % 120 === 0) S.volt = await elm.tarea(() => elm.voltaje(), 0);
        const que = this.agenda.siguiente(pids, fuentes, { juntos: !elm.esCan || obd.multi === false ? 1 : elm.juntos, cuadro: !elm.fuerte, ecuDe: (p) => obd.pids.get(p), solo: (p) => obd.sueltos.has(p) }, performance.now());
        if (!que) { S.volt = await elm.tarea(() => elm.voltaje(), 0); this._avisar(new Set()); await espera(200); continue; }
        const nuevos = new Set();
        if (que.fuente) {
          const f = this.fuentes.get(que.fuente), r = await elm.tarea(() => f.leer(elm), 0).catch((e) => { if (e.id === 'cerrado') throw e; return null; });
          for (const [id, v] of Object.entries(r || {})) if (v != null) { this.valores[id] = v; nuevos.add(id); lect++; }
          // Si dejó de contestar, se le pregunta cada vez menos.
          f.cada = r ? Math.max(f.base ?? 500, f.cada * 0.7) : Math.min(20000, (f.cada || 500) * 2);
        } else {
          const m = await elm.tarea(() => obd.leer(que.pids), 0), v = Obd.valores(m);
          for (const [p, b] of m) for (const [id] of PIDS[p]?.slice(1) || []) if (v[id] === undefined && b.length && !this.nulas.has(id)) { this.nulas.add(id); cambio = true; }
          for (const id in v) { this.valores[id] = v[id]; nuevos.add(id); }
          lect += m.size; if (m.has(0x0c)) rpms++;
          // Datos que el carro anuncia pero nunca entrega: solo se cuentan mientras lo demás sí contesta.
          for (const p of que.pids) if (m.has(p)) fantasmas.delete(p); else if (Date.now() - vida < 1000) { const k = (fantasmas.get(p) || 0) + 1; fantasmas.set(p, k); if (k >= 8) { obd.malos.add(p); cambio = true; registrar('Dato que no contesta', p.toString(16).toUpperCase()); } }
          // Las pantallas dejan de ofrecer lo que este carro no da.
          if (cambio) { cambio = false; S.emitir('disponibles'); }
          if (m.size) {
            vida = Date.now(); silencio = 0;
            // Mientras todo vaya bien se le va quitando el respiro; si se traba, se le devuelve (ver alTrabar).
            if (++buenas % 40 === 0) elm.pausa = Math.max(minimo, elm.piso || 0, Math.min(elm.pausa, elm.pausa - 5));
          } else { buenas = 0; await callado(); }
        }
        if (nuevos.size) this._avisar(nuevos);
        if (!mirando) await espera(40);
      } catch (e) {
        if (elm.cerrado || e.id === 'cerrado') break;
        if (!e.id) registrar('Error en vivo', String(e.stack || e).split('\n').slice(0, 2).join(' < ').slice(0, 240));
        await callado();
      }
      const t = performance.now();
      if (t - t0 > 1500) {
        const s = (t - t0) / 1000;
        this.ritmo = lect / s; this.rpmHz = rpms / s;
        if (!S.demo && t > proximo) { proximo = t + 300000; registrar('En vivo', `${this.ritmo.toFixed(1)} datos por segundo, RPM ${this.rpmHz.toFixed(1)} veces por segundo, respiro ${elm.pausa} ms, ${S.volt ?? '?'} V`); }
        t0 = t; lect = 0; rpms = 0; S.emitir('ritmo', this.ritmo); latir(!S.demo);
      }
    }
    if (yo === this.vuelta) this.activo = false;
  },

  /** nuevos: ids que acaban de llegar. Solo esos entran a la historia: así las gráficas muestran cuándo se midió cada cosa. */
  _avisar(nuevos) {
    const t = Date.now(), v = this.valores;
    for (const c of Object.values(CALCULADAS)) if (c.id === 'volt_ad' || c.usa().some((x) => nuevos.has(x))) { const x = c.fn(v); if (x != null) { v[c.id] = x; nuevos.add(c.id); } }
    for (const id of nuevos) {
      if (typeof v[id] !== 'number') continue;
      let a = this.historia.get(id);
      if (!a) this.historia.set(id, (a = []));
      if (!a.length || t - a.at(-1)[0] >= 40) a.push([t, v[id]]);
      if (a.length > 2600) a.splice(0, 600);
    }
    const g = this.grabando;
    if (g && (!g.muestras.length || t - g.inicio - g.muestras.at(-1)[0] >= 50)) g.muestras.push([t - g.inicio, ...g.senales.map((s) => v[s.id] ?? null)]);
    viaje.sumar(v, t);
    alertas(v, t);
    S.emitir('valores', v);
  },
};

// ── Computadora de viaje ──────────────────────────────────────────────
export const viaje = {
  d: leer('viaje', null),
  reiniciar() { this.d = { inicio: Date.now(), km: 0, l: 0, s: 0, quieto: 0, max: 0, rpmMax: 0 }; this.u = null; guardar('viaje', this.d); },
  sumar(v, t) {
    if (v.velocidad == null) return;
    if (!this.d) this.reiniciar();
    const dt = this.u ? (t - this.u) / 1000 : 0;
    this.u = t;
    if (dt <= 0 || dt > 6 || (v.rpm ?? 0) < 300) return;
    const d = this.d, l = lph(v);
    d.s += dt; d.km += (v.velocidad * dt) / 3600; if (l != null) d.l += (l * dt) / 3600;
    if (v.velocidad < 2) d.quieto += dt;
    d.max = Math.max(d.max, v.velocidad); d.rpmMax = Math.max(d.rpmMax, v.rpm ?? 0);
    if (!this.g || t - this.g > 8000) { this.g = t; if (!S.demo) guardar('viaje', d); }
  },
};

// ── Alertas ───────────────────────────────────────────────────────────
const ultimas = new Map();
function alertas(v, t) {
  for (const a of AJUSTES.alertas) {
    const x = v[a.s];
    const mal = x != null && (a.op === '>' ? x > a.v : x < a.v) && (a.s !== 'volt_ecu' || a.op === '>' || v.rpm > 500);
    const k = a.s + a.op;
    if (!mal || t - (ultimas.get(k) || 0) < 45000) continue;
    ultimas.set(k, t);
    const s = senal(a.s), m = `${s?.nombre || a.s} ${a.op === '>' ? 'alta' : 'baja'}: ${Math.round(x * 10) / 10} ${s?.unidad || ''}`;
    avisar(m, 'grave');
    if (AJUSTES.vibrar) nativo.vibrar(600);
    if (AJUSTES.voz) nativo.hablar(m);
  }
}
