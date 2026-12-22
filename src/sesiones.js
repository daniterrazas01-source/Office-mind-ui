// Convierte tus sesiones de Claude Code (compu, tableta, teléfono, nube) en los
// monitos de la oficina. Dentro de claude.ai la página pide la lista de sesiones
// con tu propia cuenta (conector "Claude Code Remote") y esto la traduce al mismo
// formato de estado que ya usa la oficina. Funciones puras, con pruebas.

const limpio = (t) => String(t ?? '').replace(/\s+/g, ' ').trim();
const recortar = (t, n) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);
const plano = (t) => limpio(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// La respuesta puede llegar como objeto o como texto con el JSON adentro.
export function sesionesDeRespuesta(payload) {
  let p = payload;
  if (typeof p === 'string') {
    let i = p.indexOf('{"ccr"');
    if (i < 0) i = p.indexOf('{');
    const j = p.lastIndexOf('}');
    if (i < 0 || j <= i) return [];
    try { p = JSON.parse(p.slice(i, j + 1)); } catch { return []; }
  }
  if (!p || typeof p !== 'object') return [];
  const lista = Array.isArray(p) ? p : (p.ccr && p.ccr.data) || p.data || p.sessions || [];
  return Array.isArray(lista) ? lista.filter((s) => s && typeof s === 'object' && s.id) : [];
}

// A qué cuarto va según lo que dice que está haciendo.
export function areaDeTexto(texto) {
  const t = plano(texto);
  if (!t) return 'escritorio';
  if (/\b(sub)?agent|ayudante|delegat|deleg|coordin|workflow/.test(t)) return 'sala de juntas';
  if (/\bthink|pensa|razon|reason|planea|planning|\bplan\b|design|disen|arquitect/.test(t)) return 'centro de pensado';
  if (/\bweb\b|internet|online|\burl|pagina|sitio|naveg|brows|fetch|descarg|download|search(ing)? (the )?(web|online)/.test(t)) return 'internet';
  if (/\bread|leyendo|\bleer|revis|review|inspect|explor|analiz|analy[sz]|investig|research|buscando|\bbusca|search|look(ing)? (at|for|into)|estudi|\bgrep|understand|entend/.test(t)) return 'biblioteca';
  return 'escritorio';
}

function equipoDe(s) {
  const origen = plano(s.origin), amb = plano(s.environment_kind);
  if (origen.includes('android')) return { dispositivo: 'android', equipo: 'Android' };
  if (origen.includes('ios') || origen.includes('iphone') || origen.includes('ipad')) return { dispositivo: 'ios', equipo: 'iPhone' };
  if (amb.includes('bridge') || origen.includes('cli') || origen.includes('desktop')) return { dispositivo: 'laptop', equipo: 'Laptop' };
  if (origen.includes('web')) return { dispositivo: 'web', equipo: 'Web' };
  return { dispositivo: 'nube', equipo: 'Nube' };
}

// Una sesión -> un monito. Las archivadas no entran (ya las cerraste).
export function agenteDeSesion(s, ahora = Date.now(), modelo = null) {
  const cubeta = plano(s.status_bucket), status = plano(s.session_status || s.status);
  if (status.includes('archived')) return null;
  const trabajando = cubeta ? cubeta.includes('working') : status.includes('running');
  const ultima = Date.parse(s.updated_at || s.created_at) || ahora;
  const titulo = limpio(s.title) || 'Sesión sin título';
  const resumen = s.post_turn_summary || {};

  let estado = 'terminado', area = 'descanso', actividad = 'Esperando instrucciones';
  if (trabajando) {
    estado = 'trabajando';
    actividad = limpio(s.task_summary) || 'Trabajando';
    area = areaDeTexto(s.task_summary);
  } else if (cubeta.includes('failed')) {
    estado = 'error';
  } else if (cubeta.includes('blocked')) {
    estado = 'esperando';
    actividad = 'Esperando tu respuesta';
  }

  // Mientras trabaja, su última actividad es ahora; si no, lo último que hizo.
  const cuando = new Date(trabajando ? ahora : ultima).toISOString();
  return {
    id: String(s.id),
    nombre: recortar(titulo, 18),
    titulo,
    area, actividad, estado,
    modo: 'normal',
    modelo,
    ...equipoDe(s),
    origen: limpio(s.origin),
    actualizado: cuando,
    ultima_actividad: cuando,
    padre: limpio(s.parent_session_id),   // si otra sesión la abrió: la oficina la pone como su ayudante mientras trabaja
    te_pide: limpio(resumen.needs_action),
    lo_ultimo: limpio(resumen.recent_action),
  };
}

// La lista completa, en el formato de estado de la oficina.
export function estadoDeSesiones(payload, ahora = Date.now(), modeloDe = () => null) {
  const agentes = [];
  for (const s of sesionesDeRespuesta(payload)) {
    const a = agenteDeSesion(s, ahora, modeloDe(String(s.id)));
    if (a) agentes.push(a);
  }
  return { actualizado: new Date(ahora).toISOString(), agentes, archivos_recientes: [] };
}

// De los detalles de una sesión saca qué modelo la atiende (haiku, sonnet, opus o fable).
export function modeloDeRespuesta(payload) {
  let texto;
  try { texto = typeof payload === 'string' ? payload : JSON.stringify(payload); } catch { return null; }
  if (!texto) return null;
  const hallado = /last_served_model\\?"\s*:\s*\\?"([^"\\]+)/.exec(texto) || /"model\\?"\s*:\s*\\?"([^"\\]+)/.exec(texto) || /configured_model\\?"\s*:\s*\\?"([^"\\]+)/.exec(texto);
  if (!hallado) return null;
  const n = hallado[1].toLowerCase();
  return ['haiku', 'sonnet', 'opus', 'fable'].find((m) => n.includes(m)) || null;
}

// Con qué esfuerzo corre la sesión (low, medium, high, xhigh, max), si los detalles lo dicen.
export function esfuerzoDeRespuesta(payload) {
  let texto;
  try { texto = typeof payload === 'string' ? payload : JSON.stringify(payload); } catch { return null; }
  const h = /effort[a-z_]*\\?"\s*:\s*\\?"(low|medium|high|xhigh|max)\b/i.exec(texto || '');
  return h ? h[1].toLowerCase() : null;
}

// ---------- Sesiones con pase ----------
// Una sesión que no sale sola en la lista (o que quiere decir mejor qué hace) se registra escribiendo un
// documento en la colección "visitas": { nombre, area, actividad, estado, modelo, equipo, sesion, actualizado }.
const MEDIA_HORA = 30 * 60000;   // lo que se le cree a un "trabajando" sin que lo vuelva a decir
const TRES_HORAS = 3 * 3600000;  // y a un "paseando" (la sesión anda por la oficina porque se lo pidieron)

export function agenteDeVisita(id, v, ahora = Date.now()) {
  if (!v || typeof v !== 'object') return null;
  const visto = Date.parse(v.actualizado);
  if (Number.isNaN(visto)) return null;
  const dicho = plano(v.estado);
  const trabajando = dicho.startsWith('trabaj') && ahora - visto < MEDIA_HORA;
  const paseando = !trabajando && dicho.startsWith('pase') && ahora - visto < TRES_HORAS;
  const titulo = limpio(v.nombre || v.titulo) || 'Sesión con pase';
  const cuando = new Date(trabajando || paseando ? ahora : visto).toISOString();
  return {
    id: limpio(v.sesion) || `visita-${id}`,
    nombre: recortar(titulo, 18), titulo,
    area: trabajando ? (limpio(v.area) || areaDeTexto(v.actividad)) : paseando ? (limpio(v.area) || 'descanso') : 'descanso',
    actividad: trabajando ? (limpio(v.actividad) || 'Trabajando') : paseando ? (limpio(v.actividad) || 'Paseando por la oficina') : 'Esperando instrucciones',
    estado: trabajando ? 'trabajando' : paseando ? 'por su cuenta' : dicho.startsWith('esper') ? 'esperando' : 'terminado', paseo: paseando,
    modo: 'normal',
    modelo: ['haiku', 'sonnet', 'opus', 'fable'].find((m) => plano(v.modelo).includes(m)) || null,
    equipo: limpio(v.equipo) || 'Con pase', dispositivo: 'pase', origen: 'pase', pase: true, esfuerzo: limpio(v.esfuerzo) || undefined,
    actualizado: cuando, ultima_actividad: new Date(visto).toISOString(),
    ayudantes: trabajando && Array.isArray(v.ayudantes) ? v.ayudantes : undefined,
  };
}

// Junta las sesiones que ya se veían con las que entraron con pase. Si una visita dice de qué sesión es
// (campo `sesion`) y esa sesión ya está, no se duplica: solo se le pone lo que la visita dice que hace.
export function conVisitas(agentes, visitas, ahora = Date.now()) {
  const out = (Array.isArray(agentes) ? agentes : []).slice();
  const donde = new Map(out.map((a, i) => [String(a.id), i]));
  for (const v of Array.isArray(visitas) ? visitas : []) {
    const a = agenteDeVisita(v && v.id, v, ahora);
    if (!a) continue;
    if (donde.has(a.id)) {
      const i = donde.get(a.id);
      if (a.estado === 'trabajando' || a.paseo) out[i] = { ...out[i], area: a.area, actividad: a.actividad, estado: a.estado, actualizado: a.actualizado, ultima_actividad: a.actualizado, modelo: out[i].modelo || a.modelo, ayudantes: a.ayudantes || out[i].ayudantes };
    } else { donde.set(a.id, out.length); out.push(a); }
  }
  return out;
}
