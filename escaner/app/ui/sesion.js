// Estado de la conexión, el carro y los datos en vivo. Las pantallas solo leen de aquí y escuchan eventos.
import { Emisor, AJUSTES, leer, guardar, avisar, pedirDatos } from './base.js';
import { Elm, ErrorElm, mensajeDe, PROTOCOLOS } from '../motor/elm.js';
import { Obd } from '../motor/obd.js';
import { PIDS, SENALES } from '../motor/pids.js';
import { leerVin } from '../motor/vin.js';
import { Modulos } from '../motor/modulos.js';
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
export async function conectar(tipo, dir, nombre, intento = 0) {
  if (S.elm) desconectar();
  const yo = ++turno;
  cortes.length = 0;
  cambia({ estado: 'adaptador', paso: `Conectando con ${nombre || 'el adaptador'}`, error: null, demo: null, reconectando: 0, cortado: false });
  registrar('Conectar', `${tipo} ${nombre || ''}${intento ? `, vuelta ${intento + 1}` : ''}`);
  try {
    let t;
    if (tipo === 'demo') { const car = new Carro(CARROS[dir]); t = new ElmSimulado(car, { retardo: 28, dice: 'ELM327 v1.5' }); S.demo = dir; } else t = await nativo.abrir(tipo, dir);
    if (yo !== turno) { t.cerrar(); return; }
    const elm = new Elm(t);
    S.elm = elm; S.dir = { tipo, dir, nombre };
    conPerfil(elm);
    vigilar(elm);
    const paso = (p) => cambia({ paso: p });
    await elm.tarea(() => elm.iniciar(paso), 9);
    if (S.demo) elm.pausa = 0; else cuidar(elm);
    S.volt = await elm.tarea(() => elm.voltaje(), 9).catch(() => null);
    registrar('Adaptador', `${t.modo || ''}, ${elm.version} ${elm.stn || ''} ${S.volt ?? '?'} V`);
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
    cambia({ estado: 'desconectado', elm: null, obd: null, error: mensajeDe(e) });
    nativo.despierta(false);
  }
}

// ── Lo que ya se sabe de cada escáner ─────────────────────────────────
// Qué comandos hace de verdad, comprobado contra un carro (ver Elm.perfil). Se aprende una vez y se recuerda.
function conPerfil(elm) {
  if (S.demo) return elm;
  const k = S.dir.dir;
  elm.perfil = { ...(leer('perfiles', {})[k] || {}) };
  elm.alPerfil = (p) => { const t = leer('perfiles', {}); t[k] = { ...p }; guardar('perfiles', t); };
  return elm;
}
export function olvidarEscaner() { const t = leer('perfiles', {}); delete t[S.dir?.dir]; guardar('perfiles', t); guardar('suave', {}); registrar('Se olvidó lo aprendido de este escáner'); }

// ── Cuando el Bluetooth se corta ──────────────────────────────────────
// Cada escáner recuerda qué tan delicado es: si se corta leyendo en vivo, la siguiente vez va más despacio.
const RITMO = [{ pausa: 25 }, { pausa: 60, multi: false }, { pausa: 140, multi: false, contar: false }];
const suavidad = () => Math.min(RITMO.length - 1, leer('suave', {})[S.dir?.dir] || 0);
export const nivelSuave = suavidad;
const cuidar = (elm) => { if (!elm.stn) elm.pausa = RITMO[suavidad()].pausa; };
const cuidarObd = (obd) => { if (!S.demo && !S.elm?.stn) { const { multi, contar } = RITMO[suavidad()]; if (multi === false) obd.multi = false; if (contar === false) obd.contar = false; } return obd; };
function masSuave() { const s = leer('suave', {}); const n = Math.min(RITMO.length - 1, (s[S.dir.dir] || 0) + 1); if (n !== s[S.dir.dir]) { s[S.dir.dir] = n; guardar('suave', s); registrar('Este escáner necesita ir más despacio', `nivel ${n}`); } }
export const olvidarRitmo = () => guardar('suave', {});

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
    if (enVivo && !elm.stn) masSuave();
    cortes.push(Date.now());
    reconectar();
  };
}
async function reconectar() {
  const yo = turno, { tipo, dir } = S.dir, { protoCarro: proto, cap } = S.elm, previo = S.obd;
  const seguidos = cortes.filter((t) => Date.now() - t < 120000).length;
  if (seguidos === 1) avisar('Se cortó la conexión. Reconectando sola…', 'aviso');
  if (seguidos === 3) S.emitir('cortes', seguidos);
  const ESPERAS = [700, 1500, 2500, 3500, 5000, 5000];
  for (let i = 0; i < ESPERAS.length && seguidos < 7; i++) {
    cambia({ reconectando: i + 1 });
    await new Promise((r) => setTimeout(r, ESPERAS[i]));
    if (yo !== turno) return;
    let elm = null;
    try {
      const t = await nativo.abrir(tipo, dir);
      if (yo !== turno) { t.cerrar(); return; }
      elm = conPerfil(new Elm(t));
      await elm.tarea(() => elm.iniciar());
      cuidar(elm);
      const contesta = await elm.tarea(() => elm.reanudar(proto));
      if (yo !== turno) { elm.cerrar(); return; }
      Object.assign(elm.cap, cap);
      S.elm = elm;
      S.obd = cuidarObd(Object.assign(new Obd(elm), { pids: previo.pids, porEcu: previo.porEcu, directo: previo.directo }));
      vigilar(elm);
      registrar('Reconectó', `intento ${i + 1}, ${t.modo || ''}, el carro ${contesta ? 'contesta' : 'no contesta'}`);
      cambia({ reconectando: 0 });
      vivo.arrancar();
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
    await elm.tarea(() => elm.conectarCarro((paso) => cambia({ paso })), 9);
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
  await elegirCarro(S.demo && CARROS[S.demo].modelo ? { modelo: CARROS[S.demo].modelo } : {});
}
export async function elegirCarro(x) {
  Object.assign(S.carro, x);
  const g = leer('carros', {});
  g[S.carro.id] = { ...S.carro, visto: Date.now() };
  if (!S.demo) guardar('carros', g);
  S.senales = S.carro.grupo ? await pedirDatos(`senales/${S.carro.grupo}.json`).catch(() => null) : null;
  S.emitir('carro');
}
export const nombreCarro = (c = S.carro) => (!c ? '' : c.apodo || [c.marca, c.modelo?.replace(new RegExp(`^${c.marca} `, 'i'), ''), c.año].filter(Boolean).join(' ') || (c.vin ? 'Carro sin identificar' : 'Carro sin VIN'));
export const nombreProto = () => (S.elm?.protoCarro ? PROTOCOLOS[S.elm.protoCarro][0] : '');

/** Escanea todos los módulos y deja escrito cómo le fue. */
export async function escanearModulos(op) {
  const m = new Modulos(S.elm, S.carro.grupo || 'generico');
  const r = await m.escanear({ senales: S.senales, esperarElm: S.demo ? null : esperarEnlace, ...op });
  S.modulos = r; S.modSordos = m.sordos || 0;
  if (!S.demo && S.elm) { registrar('Módulos', `${r.length} contestaron (${r.map((x) => x.cab + (x.sub != null ? '/' + x.sub.toString(16) : '')).join(' ')}), ${S.modSordos} sin poder oírse, filtro ${S.elm.filtroModo}`); if (r.length <= 2) anexar(S.elm, 80); }
  S.emitir('modulos');
  return r;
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
const lph = (v) => {
  if (v.consumo != null) return v.consumo;
  let maf = v.maf ?? v.maf_a;
  // Sin MAF: se estima el aire con la presión del múltiple y la cilindrada.
  if (maf == null && v.map != null && v.rpm != null && v.iat != null) maf = (v.rpm * v.map * AJUSTES.cilindrada * 0.8 * 28.97) / (120 * 8.314 * (v.iat + 273.15));
  return maf == null ? null : (maf * 3600) / (14.7 * 745);
};
const D = (id, nombre, unidad, min, max, dec, usa, fn) => ({ id, nombre, unidad, min, max, dec, usa, fn, calculada: true });
const BASE_LPH = ['consumo', 'maf', 'maf_a', 'map', 'rpm', 'iat'];
export const CALCULADAS = {
  gasto: D('gasto', 'Gasto de gasolina', 'L/h', 0, 30, 1, BASE_LPH, lph),
  rinde: D('rinde', 'Rendimiento instantáneo', 'km/L', 0, 30, 1, [...BASE_LPH, 'velocidad'], (v) => { const l = lph(v); return l == null || v.velocidad == null ? null : v.velocidad < 3 ? 0 : Math.min(99, v.velocidad / Math.max(l, 0.05)); }),
  caballos: D('caballos', 'Potencia estimada', 'hp', 0, 300, 0, ['maf', 'maf_a', 'map', 'rpm', 'iat', 'consumo'], (v) => { const l = lph(v); return l == null ? null : l * 745 * 14.7 / 3600 * 1.25; }),
  turbo: D('turbo', 'Presión de turbo o vacío', 'kPa', -90, 160, 0, ['map', 'baro'], (v) => (v.map == null ? null : v.map - (v.baro ?? 101))),
  volt_ad: D('volt_ad', 'Voltaje de la batería', 'V', 8, 16, 1, [], () => S.volt),
};
export const senal = (id) => SENALES[id] || CALCULADAS[id] || vivo.extra.get(id);
/** Señales que este carro sí entrega. */
export function disponibles() {
  if (!S.obd) return [];
  const r = Object.values(SENALES).filter((s) => S.obd.pids.has(s.pid) && !vivo.nulas.has(s.id));
  const hay = new Set(r.map((s) => s.id));
  for (const c of Object.values(CALCULADAS)) if (c.id === 'volt_ad' || (c.id === 'turbo' ? hay.has('map') : hay.has('consumo') || hay.has('maf') || hay.has('maf_a') || (hay.has('map') && hay.has('iat'))) ) r.push(c);
  return [...r, ...vivo.extra.values()];
}

// ── Ciclo en vivo ─────────────────────────────────────────────────────
const RAPIDAS = new Set(['rpm', 'velocidad', 'tps', 'map', 'maf', 'carga', 'avance', 'riel', 'consumo']);
export const vivo = {
  valores: {}, historia: new Map(), extra: new Map(), nulas: new Set(), quien: new Map(), activo: false, ritmo: 0, grabando: null,
  /** Una pantalla avisa qué señales necesita; al irse llama a la función que regresa. */
  pedir(quien, ids) { this.quien.set(quien, new Set(ids)); return () => this.quien.delete(quien); },
  arrancar() { this._ciclo(S.elm); },
  parar(conservar = false) { this.activo = false; this.valores = {}; S.emitir('valores', {}); if (!conservar) { this.nulas.clear(); this.historia.clear(); } },
  async _ciclo(elm) {
    let n = 0, t0 = performance.now(), lect = 0, mudo = 0, ultimaVida = Date.now(), proximo = performance.now() + 10000;
    // Apagaron el carro: mejor sin datos que con datos viejos.
    const callado = async () => {
      if (++mudo === 3) { registrar('Silencio en vivo, se restablece el adaptador'); anexar(elm, 12); await elm.tarea(() => elm.restablecer(), 0).catch(() => {}); }
      if (mudo === 5) await elm.tarea(() => elm.revivir(), 0).catch(() => {});
      if (mudo <= 5) return;
      if (mudo === 6) { this.valores = {}; S.emitir('valores', {}); avisar('El carro dejó de contestar. Revisa que la llave siga en ON.', 'aviso'); }
      if (Date.now() - ultimaVida > 10 * 60000) { registrar('Se desconecta sola', '10 minutos sin respuesta del carro'); desconectar(); avisar('Me desconecté: el carro lleva 10 minutos apagado y el escáner gasta batería.', 'aviso'); return; }
      // Al carro se le pregunta de vez en cuando; mientras, el voltaje lo contesta el puro escáner y mantiene viva la línea.
      for (let i = 0; i < 8 && !elm.cerrado && S.elm === elm; i++) { S.volt = await elm.tarea(() => elm.voltaje(), 0).catch(() => S.volt); await new Promise((r) => setTimeout(r, 200)); }
    };
    this.activo = true;
    while (this.activo && S.elm === elm && !elm.cerrado) {
      const ids = new Set();
      for (const s of this.quien.values()) for (const i of s) { const c = CALCULADAS[i]; if (c) c.usa.forEach((x) => ids.add(x)); else ids.add(i); }
      // Aunque nadie mire, se le sigue preguntando al carro sin parar: así se ve en los LED del escáner que está vivo.
      const solo = !ids.size;
      // Si hay un escaneo en marcha la línea ya está ocupada: no hace falta y solo lo haría más lento.
      if (solo && performance.now() - elm.finOtro < 500) { await new Promise((r) => setTimeout(r, 200)); continue; }
      ids.add('rpm'); ids.add('velocidad');
      const pids = new Set(), extras = [];
      for (const i of ids) {
        const s = SENALES[i];
        if (s) { if (S.obd?.pids.has(s.pid) && (RAPIDAS.has(i) || n % 5 === 0 || this.valores[i] === undefined)) pids.add(s.pid); } else if (this.extra.has(i) && (n % 3 === 0)) extras.push(this.extra.get(i));
      }
      if (!pids.size && !extras.length) {
        n++;
        S.volt = await elm.tarea(() => elm.voltaje(), 0).catch(() => S.volt);
        this._avisar();
        await new Promise((r) => setTimeout(r, 150));
        continue;
      }
      try {
        const lista = [...pids];
        for (let i = 0; i < lista.length; i += 6) {
          const m = await elm.tarea(() => S.obd.leer(lista.slice(i, i + 6)), 0);
          if (m.size) { mudo = 0; ultimaVida = Date.now(); }
          const v = Obd.valores(m);
          for (const [p, b] of m) for (const [id] of PIDS[p]?.slice(1) || []) if (v[id] === undefined && b.length) this.nulas.add(id);
          Object.assign(this.valores, v);
          lect += m.size;
          this._avisar();
        }
        if (lista.length) await callado();
        for (const x of extras) { const v = await elm.tarea(() => x.leer(elm), 0).catch(() => null); if (v != null) { this.valores[x.id] = v; lect++; } }
        if (n % 40 === 20) S.volt = await elm.tarea(() => elm.voltaje(), 0);
      } catch (e) {
        if (elm.cerrado) break;
        await callado();
        await new Promise((r) => setTimeout(r, 300));
      }
      if (solo) await new Promise((r) => setTimeout(r, 50));
      n++;
      const t = performance.now();
      if (t - t0 > 1500) { this.ritmo = lect / ((t - t0) / 1000); if (!S.demo && t > proximo) { proximo = t + 300000; registrar('En vivo', `${this.ritmo.toFixed(1)} lecturas por segundo, ${Object.keys(this.valores).length} valores, ${S.volt ?? '?'} V`); } t0 = t; lect = 0; S.emitir('ritmo', this.ritmo); latir(!S.demo); }
      await new Promise((r) => setTimeout(r, 0));
    }
    if (S.elm === elm) this.activo = false;
  },
  _avisar() {
    const t = Date.now(), v = this.valores;
    for (const c of Object.values(CALCULADAS)) { const x = c.fn(v); if (x != null) v[c.id] = x; }
    for (const [id, x] of Object.entries(v)) { if (typeof x !== 'number') continue; let a = this.historia.get(id); if (!a) this.historia.set(id, (a = [])); if (!a.length || t - a.at(-1)[0] > 90) a.push([t, x]); if (a.length > 1500) a.splice(0, 300); }
    if (this.grabando) { const g = this.grabando; const m = [t - g.inicio]; for (const s of g.senales) m.push(v[s.id] ?? null); g.muestras.push(m); }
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
