// Los dos droides de limpieza del Taller 1 (WED-15, que en el código se sigue llamando r2, y MSE-6): qué recoge cada uno y a qué ritmo. Funciones puras, con pruebas.
//
// No gastan tokens: todo esto lo calcula la página en el aparato donde está abierta la oficina.
//   - Terminales del periférico: lo que se mandó por el túnel se queda en el buzón de cada cuarto. Son copias; después de
//     HORAS_TERMINAL horas ya no sirven ahí.
//   - Sala de Noticias: las ediciones de hace más de DIAS_EDICION días y las noticias que ya no salen en pantalla.
//   - Almacén: los resúmenes de más de una semana (esos los decide src/droide.js y van a la papelera, se pueden rescatar).
//   - El piso: la basura que deja la gente cuando de verdad está trabajando.
// Cada vuelta carga a lo más MAX_CARGA cosas, y las vueltas se reparten a lo largo del día (CADA_MIN a CADA_MAX minutos).

export const MAX_CARGA = 3;
export const HORAS_TERMINAL = 24;
export const DIAS_EDICION = 3;
export const CADA_MIN = 4, CADA_MAX = 30;      // minutos entre una vuelta y la siguiente
export const MIGAS_POR_CUARTO = 4, MIGAS_TOTAL = 14;
const HORA = 3600000, DIA = 24 * HORA;

const cuando = (v) => { const n = typeof v === 'number' ? v : Date.parse(v); return Number.isNaN(n) ? null : n; };
const plano = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const viejo = (p, q) => p.creado - q.creado;

export const claveCopia = (id) => 'tunel/' + id;
export const claveEdicion = (monito, reporte) => `edicion/${monito}/${reporte}`;
export const claveNota = (seccion, titulo) => `nota/${seccion}/${plano(titulo).slice(0, 60)}`;

// Copias que ya se quedaron de más en las terminales. `seGuarda(texto)` = habla de un proyecto protegido: esa no se toca.
export function deTerminales(envios, ahora, seGuarda = () => false){
  const out = [];
  for (const e of Array.isArray(envios) ? envios : []){
    const t = cuando(e && e.creado);
    if (!e || !e.id || !e.para || t == null || ahora - t <= HORAS_TERMINAL * HORA || seGuarda(`${e.titulo || ''} ${e.texto || ''}`)) continue;
    out.push({ tipo: e.tipo || 'nota', ruta: claveCopia(e.id), lugar: e.para, titulo: e.titulo || 'Envío', de: e.autor || '', creado: t });
  }
  return out.sort(viejo);
}

// Lo viejo de la Sala de Noticias. La edición más nueva de cada monito nunca se toca, tenga los días que tenga.
export function deNoticias(monitos, secciones, ahora, yaNo = () => false){
  const out = [];
  for (const m of Array.isArray(monitos) ? monitos : []){
    const rs = (Array.isArray(m && m.reportes) ? m.reportes : []).slice().sort((p, q) => (cuando(q.creado) ?? 0) - (cuando(p.creado) ?? 0));
    for (const r of rs.slice(1)){
      const t = cuando(r && r.creado) ?? cuando(r && r.id), ruta = r && claveEdicion(m.id, r.id);
      if (!r || !r.id || t == null || ahora - t <= DIAS_EDICION * DIA || yaNo(ruta)) continue;
      out.push({ tipo: 'noticias', ruta, lugar: 'noticias', titulo: r.titulo || 'Edición del ' + r.id, de: m.nombre || m.id, creado: t });
    }
  }
  for (const s of Array.isArray(secciones) ? secciones : []) for (const n of Array.isArray(s && s.viejas) ? s.viejas : []){
    const ruta = claveNota(s.id, n.titulo);
    if (!n.titulo || yaNo(ruta) || out.some((x) => x.ruta === ruta)) continue;
    out.push({ tipo: 'noticias', ruta, lugar: 'noticias', titulo: n.titulo, de: s.de || '', creado: ahora - (Number(n.edad) || 0) * DIA });
  }
  return out.sort(viejo);
}

// Lo de una vuelta: empieza por lo más viejo y, si en ese lugar no se llena, sigue con lo que haya en los demás.
// Devuelve las paradas en orden: [{ lugar, items }]. Nunca más de MAX_CARGA cosas en total.
export function vuelta(pendientes, max = MAX_CARGA){
  const lista = (Array.isArray(pendientes) ? pendientes : []).slice().sort(viejo), paradas = [];
  let quedan = max;
  while (quedan > 0 && lista.length){
    const lugar = lista[0].lugar, items = [];
    for (let i = 0; i < lista.length && quedan > 0;) if (lista[i].lugar === lugar){ items.push(lista.splice(i, 1)[0]); quedan--; } else i++;
    paradas.push({ lugar, items });
    for (let i = lista.length - 1; i >= 0; i--) if (lista[i].lugar === lugar) lista.splice(i, 1);
  }
  return paradas;
}
export const vueltasQueFaltan = (cosas) => Math.ceil(Math.max(0, cosas) / MAX_CARGA);

// Cada cuántos minutos sale: reparte las vueltas que faltan en lo que queda de la jornada, sin correr ni dormirse.
export function cadencia(vueltas, minutosQueQuedan){
  if (!(vueltas > 0)) return CADA_MAX;
  return Math.max(CADA_MIN, Math.min(CADA_MAX, Math.max(0, minutosQueQuedan) / vueltas));
}

// Minutos que faltan para que cierre (0 si está cerrada). `horario` = { abre, cierra } en "HH:MM"; `m` = minuto del día.
const aMin = (t) => { const x = /^(\d{1,2}):(\d{2})$/.exec(String(t || '')); return x ? (+x[1] % 24) * 60 + (+x[2] % 60) : null; };
export function paraCerrar(m, horario){
  const a = aMin(horario && horario.abre) ?? 360, c = aMin(horario && horario.cierra) ?? 1170;
  const dentro = a < c ? m >= a && m < c : m >= a || m < c;
  return dentro ? (c - m + 1440) % 1440 : 0;
}

// Cuántas vueltas alcanzó a dar mientras la oficina no se estaba viendo (página cerrada o teléfono apagado). Va al mismo
// ritmo que si se estuviera viendo, y solo cuentan los minutos en que la oficina estaba abierta. A lo más, dos días.
export function vueltasMientras(desde, hasta, cosas, horario, minutosDelDia){
  let vueltas = 0, faltan = vueltasQueFaltan(cosas), t = Math.max(desde, hasta - 2 * DIA);
  while (faltan > 0 && t < hasta){
    const quedan = paraCerrar(minutosDelDia(t), horario);
    if (!quedan){ t += 10 * 60000; continue; }
    t += cadencia(faltan, quedan) * 60000;
    if (t > hasta) break;
    vueltas++; faltan--;
  }
  return vueltas;
}

// ¿Se ensució el piso? Una persona trabajando deja algo cada ~`cada` minutos. `dado` = un número al azar de 0 a 1.
export const ensucia = (segundos, trabajando, cada, dado) => trabajando > 0 && dado < segundos * trabajando / (cada * 60);
