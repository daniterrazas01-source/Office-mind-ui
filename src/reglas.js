// Reglas de quién está en la oficina. Funciones puras: no tocan la pantalla ni la
// red, así que la página las usa y se prueban con `npm test`.
//
// Trabajan sobre el mismo estado que ya publican la laptop y la tableta:
//   { actualizado, agentes: [{ id, nombre, area, actividad, estado, modelo,
//                              dispositivo, actualizado, ... }], archivos_recientes }
//
// Supervisores: los decides tú en config/oficina.json. Nunca se van. Si su sesión
// no reporta, se quedan dormidos esperando instrucciones.
// Visitantes: cualquier otra sesión. Se quedan mientras se usan y, desde su última
// actividad, tienen un plazo (24 h por defecto) antes de salir de la oficina.

export const HORA = 60 * 60 * 1000;

export function opciones(config = {}) {
  return {
    venceMs: (config.venceHoras ?? 24) * HORA,
    avisoMs: (config.avisoHoras ?? 3) * HORA,
  };
}

const plano = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// ¿Esta sesión es de este supervisor? Se amarra por id, por proyecto (nombre de
// la carpeta) o por un pedazo del nombre o título de la sesión.
export function esDelSupervisor(sup, r) {
  if (sup.id && plano(r.id) === plano(sup.id)) return true;
  if (sup.proyecto && plano(r.proyecto) === plano(sup.proyecto)) return true;
  if (sup.titulo) {
    const junto = (x) => plano(x).replace(/\s+/g, '');               // «Drag tree» y «DragTree» son lo mismo
    const t = junto(sup.titulo);
    if (junto(r.nombre).includes(t) || junto(r.titulo).includes(t)) return true;
  }
  return false;
}

function fecha(s) {
  if (typeof s === 'number') return s;
  if (!s) return null;
  const v = Date.parse(s);
  return Number.isNaN(v) ? null : v;
}

// Cuándo fue la última vez que la sesión hizo algo de verdad. El recolector manda
// `ultima_actividad`; los avisos viejos solo traen `actualizado`.
export function ultimaActividad(r, raiz) {
  return fecha(r.ultima_actividad) ?? fecha(r.actualizado) ?? fecha(raiz);
}

export function idSupervisor(sup) {
  return 'sup-' + (plano(sup.nombre).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'x');
}

// Recibe el estado tal como llega y devuelve la lista de monitos que la oficina
// debe mostrar: todos los supervisores (con o sin sesión) y los visitantes que
// todavía no vencen.
export function aplicarReglas(config = {}, datos = {}, ahora = Date.now()) {
  const op = opciones(config);
  const ocultas = new Set((config.ocultas ?? []).map(plano));   // sesiones borradas que podrían seguir avisando
  const lista = (Array.isArray(datos.agentes) ? datos.agentes : [])
    .filter((r) => r && typeof r === 'object' && !ocultas.has(plano(r.id)));
  const usados = new Set();
  const agentes = [];

  for (const sup of config.supervisores ?? []) {
    const suyas = lista
      .filter((r) => !usados.has(r) && esDelSupervisor(sup, r))
      .sort((a, b) => (ultimaActividad(b, datos.actualizado) ?? 0) - (ultimaActividad(a, datos.actualizado) ?? 0));
    suyas.forEach((r) => usados.add(r));
    const sesion = suyas[0];
    // `clave` fija el id del monito (los supervisores elegidos en la página usan el id de su sesión)
    const fijo = { id: sup.clave || idSupervisor(sup), nombre: sup.nombre, rol: 'supervisor' };
    if (sup.aspecto) fijo.aspecto = sup.aspecto;
    if (sup.hilos) fijo.hilos = sup.hilos;                       // los hilos de ese proyecto lo tienen de jefe (src/deltrack.js)
    if (sesion) {
      agentes.push({ ...sesion, ...fijo, sesion_id: sesion.id, sesion_nombre: sesion.titulo || sesion.nombre, sesiones_extra: suyas.length - 1 });
    } else {
      agentes.push({
        ...fijo, ausente: true, area: 'descanso', actividad: '', estado: 'inactivo',
        modelo: sup.modelo, dispositivo: sup.dispositivo, persona: sup.persona, equipo: sup.equipo,
      });
    }
  }

  const expirados = [];
  for (const r of lista) {
    if (usados.has(r)) continue;
    const ultima = ultimaActividad(r, datos.actualizado);
    if (ultima == null) {            // sin ninguna fecha no se puede vencer: se muestra
      agentes.push({ ...r, rol: 'visitante' });
      continue;
    }
    const vence = ultima + op.venceMs;
    if (vence <= ahora) { expirados.push(String(r.id ?? r.nombre ?? '')); continue; }
    agentes.push({ ...r, rol: 'visitante', vence, se_va_pronto: vence - ahora < op.avisoMs });
  }

  return { agentes, expirados };
}

export function textoPlazo(ms) {
  const m = Math.max(0, Math.round(ms / 60000));
  if (m < 1) return 'ya';
  if (m < 60) return `en ${m} min`;
  return `en ${Math.floor(m / 60)} h`;
}

// Las horas de un horario escrito para leerse ("Diario, 7:23 a.m." o "7 a.m., 3 p.m. y 11 p.m."), en minutos del día.
export function horasDe(horario) {
  const horas = [...String(horario || '').matchAll(/(\d{1,2})(?::(\d{2}))?\s*([ap])\.?\s?m\b/gi)]
    .map(([, h, m, x]) => ((+h % 12) + (x.toLowerCase() === 'p' ? 12 : 0)) * 60 + +(m || 0));
  return [...new Set(horas)].sort((a, b) => a - b);
}

// Cuándo le toca su siguiente ronda (ms), con la hora de este aparato. null si no tiene horario con horas.
export function proximaRonda(horario, ahora = Date.now()) {
  for (const dia of [0, 1]) for (const min of horasDe(horario)) {
    const d = new Date(ahora);
    d.setDate(d.getDate() + dia); d.setHours(Math.floor(min / 60), min % 60, 0, 0);
    if (d.getTime() > ahora) return d.getTime();
  }
  return null;
}

export function textoRonda(cuando, ahora = Date.now()) {
  const d = new Date(cuando), h = d.getHours();
  const hora = `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'a.m.' : 'p.m.'}`;
  return (d.getDate() === new Date(ahora).getDate() ? 'Hoy, ' : 'Mañana, ') + hora;
}

// ¿Ese agente ya acabó? Su sesión cerró el turno (quedó «esperando» en Descanso) después del último aviso del agente. A veces
// el aviso de que el agente terminó no llega (en los hilos de un proyecto), y sin esto la sesión seguía «coordinándolo».
export function agenteAcabado(sesion, ag) {
  return plano(sesion?.estado) === 'esperando' && plano(sesion.area) === 'descanso' && fecha(ag?.actualizado) < fecha(sesion.actualizado);
}

// Las sesiones que están trabajando ahorita y le tocan a un supervisor (las que Calleros ve en la tele de la Sala de
// Juntas). `leToca` dice cuáles son suyas: la oficina le pasa las del Área de Dibujo y Diseño; si no se da, las de la laptop.
// `aguanta`: cuánto se le cree a un "trabajando" sin aviso nuevo (un proceso largo no avisa mientras corre).
// Si dejó algo en segundo plano (modo "segundo plano"), no avisa hasta que acaba: se le cree hasta 3 horas.
export function enLaptopTrabajando(lista, ahora = Date.now(), aguanta = 25 * 60000, leToca = esDeLaptop) {
  return (Array.isArray(lista) ? lista : []).filter((r) => r && r.rol === 'visitante' && leToca(r)
    && plano(r.estado) === 'trabajando' && ahora - (fecha(r.actualizado) ?? 0) < (/segundo plano/.test(plano(r.modo)) ? Math.max(aguanta, 3 * 3600000) : aguanta));
}

export function esDeLaptop(r) {
  return /laptop/.test(plano(`${r.dispositivo ?? ''} ${r.origen ?? ''} ${r.equipo ?? ''}`));
}

// Sesiones que se sacaron a mano (botón «Sacar de la oficina»). Se apunta { id, nombre, visto, cuando }: `visto` es la hora
// del último aviso que había al sacarla. Se queda fuera, con sus agentes, hasta que dé un aviso nuevo: si es de trabajo
// regresa luego luego; si nada más dice que está abierta, tiene que ser de más de 2 minutos después, porque al parar
// llega un último aviso de «esperando» ella sola.
const CALMA_MS = 2 * 60000, GUARDA_MS = 3 * 24 * HORA;
const deEsa = (id, r) => { const x = plano(r && r.id); return !!id && (x === id || x.startsWith(id + '~')); };
const cuandoAviso = (r) => Math.max(fecha(r.actualizado) ?? 0, fecha(r.ultima_actividad) ?? 0);

export function sacar(retiradas, lista, id, nombre, ahora = Date.now()) {
  const k = plano(id); if (!k) return retiradas;
  const visto = Math.max(0, ...(lista || []).filter((r) => deEsa(k, r)).map(cuandoAviso));
  return retiradas.filter((x) => x.id !== k).concat({ id: k, nombre: String(nombre || '').slice(0, 60), visto, cuando: ahora });
}

export function sinRetiradas(lista, retiradas, ahora = Date.now()) {
  const volvio = (x) => lista.some((r) => deEsa(x.id, r) && cuandoAviso(r) > x.visto + (plano(r.estado) === 'trabajando' ? 0 : CALMA_MS));
  const siguen = retiradas.filter((x) => ahora - x.cuando < GUARDA_MS && !volvio(x));
  return { lista: siguen.length ? lista.filter((r) => !siguen.some((x) => deEsa(x.id, r))) : lista, retiradas: siguen };
}

export function leerRetiradas(texto) {                       // lo guardado en el aparato puede venir dañado o de otra versión
  try {
    const v = JSON.parse(texto || '[]');
    return (Array.isArray(v) ? v : []).filter((x) => x && typeof x.id === 'string' && x.id && Number.isFinite(x.visto) && Number.isFinite(x.cuando))
      .map((x) => ({ id: x.id, nombre: String(x.nombre || ''), visto: x.visto, cuando: x.cuando }));
  } catch { return []; }
}
