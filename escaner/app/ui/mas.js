import { h, poner, vaciar, icono, hoja, num, fecha, convertir, avisar, confirmar, AJUSTES, guardarAjustes, bdTodos, bdBorrar, leer } from './base.js';
import { S, vivo, viaje, conectado, leerCodigos, disponibles, senal, nombreProto, nivelSuave, olvidarRitmo, olvidarEscaner, conectar } from './sesion.js';
import { mensajeDe } from '../motor/elm.js';
import { NRC, aBytes, aTexto, aHex, hex, errorDe } from '../motor/isotp.js';
import { revisar as candado, AT_PROHIBIDOS } from '../motor/seguridad.js';
import { carriles } from './medidores.js';
import { compartir } from './nativo.js';
import { ir, sinConexion, aplicarTema } from './app.js';
import { verRevision } from './revision.js';
import { registro, textoRegistro, VERSION } from './registro.js';
import { pruebaCompleta } from './prueba.js';
import { guardarRespaldo, restaurar, buscarVersion } from './datos.js';
import { Registro } from '../motor/registro.js';

const MENU = [
  ['Diagnóstico', [['monitores', 'Listo para verificar', 'Monitores de emisiones que ya pasaron'], ['pruebas', 'Pruebas internas', 'Fallas de encendido por cilindro, catalizador y EVAP'], ['bateria', 'Batería y alternador', 'Prueba guiada en tres pasos'], ['vehiculo', 'Datos del vehículo', 'VIN, calibraciones, norma y combustible']]],
  ['Manejo', [['viaje', 'Computadora de viaje', 'Distancia, rendimiento y costo'], ['aceleracion', 'Prueba de aceleración', '0 a 100 km/h y cuarto de milla'], ['grabaciones', 'Grabaciones', 'Gráficas guardadas, exportar a Excel'], ['historial', 'Historial de revisiones', 'Todos los carros que has escaneado']]],
  ['Herramientas', [['prueba', 'Prueba completa', 'Prueba todo de corrido y arma un informe para compartir'], ['adaptador', 'Probar el escáner', 'Qué tanto puede tu adaptador'], ['explorar', 'Explorar un módulo', 'Busca datos que nadie ha documentado'], ['registro', 'Registro de conexión', 'Qué pasó en cada corte, para mandarlo a revisar'], ['terminal', 'Terminal', 'Comandos directos, solo lectura']]],
  ['Aplicación', [['ajustes', 'Ajustes', 'Tema, unidades, alertas, datos del taller'], ['acerca', 'Acerca de', 'Qué hace, qué no, y créditos']]],
];
const REQ = new Set(['monitores', 'pruebas', 'bateria', 'vehiculo', 'aceleracion', 'adaptador', 'explorar', 'terminal', 'prueba']);
/** Una grabación en el formato que abre el VCM Scanner de HP Tuners. */
export function paraVcm(r) {
  const reg = new Registro(r.senales, { inicio: r.id });
  for (const m of r.muestras) r.senales.forEach((s, i) => reg.agrega(i, m[0] / 1000, m[i + 1]));
  return reg.csvVcm();
}
/** Lo que contesta la autoprueba del adaptador propio, en palabras: [cómo salió, qué, detalle]. */
export function leerAutoprueba(t) {
  const n = (re) => { const m = re.exec(t); return m ? +m[1] : null; }, v = n(/BATERIA ([\d.]+)/), c5 = n(/CAN 500: (\d+)/), c2 = n(/CAN 250: (\d+)/), r = [];
  if (v == null && c5 == null) return null;
  r.push(v > 3 ? [v >= 11.5 && v <= 16.5 ? 'bien' : 'aviso', 'Corriente del carro', `${v} V${v < 11.5 ? ': baja, revisa la batería' : ''}`] : ['aviso', 'Corriente del carro', 'No la mide. Es normal si está conectado por USB o si es la prueba de 5 cables.']);
  const ruido = /hay ruido/.test(t);
  r.push(c5 || c2 ? ['bien', 'Red del carro', `La oye: ${Math.max(c5, c2)} mensajes`] : ruido ? ['grave', 'Red del carro', 'Hay señal pero no se entiende. Casi siempre es CANH y CANL cruzados.'] : ['aviso', 'Red del carro', 'Está en silencio. Pon la llave en ON; si sigue igual, revisa CANH, CANL, CTX y CRX.']);
  const lector = /LECTOR SI/.test(t);
  r.push(lector ? ['bien', 'Lector de sensores', 'Contesta'] : ['aviso', 'Lector de sensores', 'No contesta. Si ya lo pusiste, revisa SDA, SCL y su corriente.']);
  if (lector) for (const m of t.matchAll(/A(\d) (-?\d+) mV/g)) r.push(['', `Sensor ${m[1]}`, `${num(+m[2] / 1000, 2)} V`]);
  r.push(['', 'Nitro', /NITRO 1/.test(t) ? 'Abierto en este momento' : 'Cerrado']);
  if (/NO CUPIERON/.test(t)) r.push(['aviso', 'Memoria del adaptador', 'Se le juntaron datos. Apágalo y préndelo.']);
  return r;
}
export const tituloMas = (k) => MENU.flatMap((g) => g[1]).find((x) => x[0] === k)?.[1];

export function mas(z, cual) {
  if (cual) { if (REQ.has(cual) && !conectado()) return sinConexion(z); return PANT[cual]?.(z); }
  z.append(...MENU.map(([t, l]) => h('div', h('h2', { estilo: 'margin-bottom:8px' }, t), h('div.lista', l.map(([k, n, d]) => h('button', { alTocar: () => ir('mas/' + k) }, h('span.t', h('b', n), h('span', d)), icono('adelante', 18)))))));
}
const tarea = (f, p = 3) => S.elm.tarea(f, p);
const fallo = (z) => (e) => vaciar(z, h('div.nota.aviso', h('p', mensajeDe(e))));

const PANT = {
  prueba: pruebaCompleta,
  monitores(z) {
    const c = h('div', h('p', 'Leyendo…')); z.append(c);
    const pinta = () => {
      const m = S.codigos?.mon; if (!m) { vaciar(c, h('p', 'Este carro no entregó sus monitores.')); return; }
      const faltan = m.lista.filter((x) => !x.listo), v = vivo.valores;
      vaciar(c, h('div.veredicto', { clase: faltan.length || m.mil ? 'aviso' : 'bien' }, h('div.sello', icono(faltan.length || m.mil ? 'aviso' : 'bien', 30)), h('div', h('h1', m.mil ? 'No pasa: Check Engine está prendido' : !faltan.length ? 'Listo para verificar' : faltan.length === 1 ? 'Falta un monitor' : `Faltan ${faltan.length} monitores`), h('p.suave', faltan.length && !m.mil ? 'El límite de monitores pendientes depende de tu estado. Lo más seguro es que no falte ninguno.' : ''))),
        h('div.lista', { estilo: 'margin-top:16px' }, m.lista.map((x) => h('div', h('span.foco', { clase: x.listo ? 'bien' : 'aviso' }), h('span.t', h('b', x.nombre)), h('span', x.listo ? 'Listo' : 'Falta')))),
        faltan.length ? h('div.nota.info', { estilo: 'margin-top:16px' }, h('h3', 'Cómo completarlos'), h('ol', h('li', 'Tanque entre un cuarto y tres cuartos'), h('li', 'Arranca en frío, después de 8 horas parado'), h('li', '3 minutos en ralentí con el aire acondicionado encendido'), h('li', '10 minutos en carretera a velocidad pareja, entre 80 y 95 km/h'), h('li', 'Suelta el acelerador y deja que baje solo, sin frenar'), h('li', 'Repite varios días. El de EVAP es el que más tarda'))) : null,
        v.km_borrado != null ? h('p.suave', { estilo: 'margin-top:14px' }, `Van ${num(convertir(v.km_borrado, 'km')[0])} ${convertir(0, 'km')[1]} desde el último borrado de códigos.`) : null);
    };
    const s = vivo.pedir('mon', ['km_borrado']);
    leerCodigos().then(pinta).catch(fallo(c));
    return s;
  },

  pruebas(z) {
    const c = h('div', h('p', 'Leyendo las pruebas internas. Tarda unos segundos…')); z.append(c);
    if (!S.elm.esCan) { vaciar(c, h('p', 'Los carros anteriores a CAN no entregan estas pruebas en un formato común.')); return; }
    tarea(() => S.obd.pruebas()).then((l) => {
      if (!l.length) { vaciar(c, h('p', 'Este carro no entrega pruebas internas.')); return; }
      const cil = l.filter((p) => p.cilindro && p.tid === 0x0b), act = l.filter((p) => p.cilindro && p.tid === 0x0c), max = Math.max(1, ...cil.map((p) => p.valor));
      const resto = l.filter((p) => !p.cilindro).sort((a, b) => a.paso - b.paso);
      vaciar(c, h('div.dos', cil.length ? h('div', h('h2', 'Fallas de encendido por cilindro'), h('p.suave.chico', 'Promedio de los últimos 10 viajes'), h('div', h('div.cil', { role: 'img', 'aria-label': cil.map((p) => `cilindro ${p.cilindro}: ${p.valor}`).join(', ') }, cil.map((p) => h('div', h('b', String(p.valor)), h('i', { estilo: `height:${(p.valor / max) * 84}px` })))), h('div.ejes', cil.map((p) => h('span', `Cil. ${p.cilindro}`)))), act.some((p) => p.valor) ? h('p', `En el viaje actual: ${act.filter((p) => p.valor).map((p) => `cilindro ${p.cilindro}, ${p.valor}`).join('; ')}`) : h('p.suave', 'Sin fallas en el viaje actual.')) : null,
        h('div', h('h2', { estilo: 'margin-bottom:8px' }, 'Resultados'), h('div.lista', resto.map((p) => h('div', h('span.foco', { clase: p.paso ? 'bien' : 'grave' }), h('span.t', h('b', p.monitor), h('span', p.max >= 65535 ? p.prueba : `${p.prueba}. Permitido de ${num(p.min, 2)} a ${num(p.max, 2)} ${p.unidad}`)), h('span.v', num(p.valor, p.valor % 1 ? 2 : 0), ' ', h('small', p.unidad))))))));
    }).catch(fallo(c));
  },

  bateria(z) {
    const PASOS = [['reposo', 'Motor apagado', 'Apaga el motor, deja la llave en ON y las luces apagadas un minuto.'], ['ralenti', 'Motor en ralentí', 'Enciende el motor y déjalo en ralentí.'], ['carga', 'Con todo encendido', 'Prende luces altas, aire acondicionado al máximo y desempañador. Acelera a 1,500 rpm.']];
    const med = {}, c = h('div'), v = h('b.val', { estilo: 'font-size:64px' }, '—'), rpm = h('p.suave', ' ');
    let act = null, minimo = null;
    const veredicto = () => {
      const r = [], e = (n, t) => r.push(h('div.nota', { clase: n }, h('p', t)));
      if (med.reposo != null) med.reposo >= 12.5 ? e('bien', `En reposo ${num(med.reposo, 1)} V: batería cargada.`) : med.reposo >= 12.1 ? e('aviso', `En reposo ${num(med.reposo, 1)} V: a media carga. Maneja una hora y repite.`) : e('grave', `En reposo ${num(med.reposo, 1)} V: descargada o al final de su vida.`);
      if (minimo != null && minimo < 12) minimo >= 9.6 ? e('bien', `Al arrancar bajó a ${num(minimo, 1)} V: tiene fuerza suficiente.`) : e('grave', `Al arrancar cayó a ${num(minimo, 1)} V: batería débil o marcha que jala de más.`);
      if (med.ralenti != null) med.ralenti >= 13.4 && med.ralenti <= 14.9 ? e('bien', `En ralentí ${num(med.ralenti, 1)} V: el alternador carga bien.`) : med.ralenti > 14.9 ? e('grave', `En ralentí ${num(med.ralenti, 1)} V: carga de más. Revisa el regulador.`) : e('aviso', `En ralentí ${num(med.ralenti, 1)} V: carga baja. Algunos carros recientes la bajan a propósito para ahorrar gasolina; repite con todo encendido.`);
      if (med.carga != null) med.carga >= 13 ? e('bien', `Con todo encendido ${num(med.carga, 1)} V: el alternador aguanta la carga.`) : e('grave', `Con todo encendido ${num(med.carga, 1)} V: el alternador no alcanza. Revisa banda, bornes y alternador.`);
      return r;
    };
    const pinta = () => vaciar(c, h('div.lista', PASOS.map(([k, t, d], i) => h('div', h('span.dtc', { estilo: 'min-width:20px' }, String(i + 1)), h('span.t', h('b', t), h('span', d)), med[k] != null ? h('span.v', `${num(med[k], 1)} V`) : h('button.boton', { disabled: act === k, alTocar: () => medir(k) }, act === k ? 'Midiendo' : 'Medir')))), h('div', { estilo: 'margin-top:16px' }, veredicto()));
    const medir = async (k) => { act = k; pinta(); const l = []; for (let i = 0; i < 6; i++) { l.push(await tarea(() => S.elm.voltaje()).catch(() => null)); await new Promise((r) => setTimeout(r, 350)); } const b = l.filter((x) => x != null).sort((a, d) => a - d); med[k] = b[b.length >> 1] ?? null; act = null; if (z.isConnected) pinta(); };
    z.append(h('div.centro', h('div.lectura', { estilo: 'justify-content:center' }, v, h('span.un', 'V')), rpm), c);
    pinta();
    let vive = true;
    (async () => { while (vive && conectado()) { const x = await tarea(() => S.elm.voltaje(), 1).catch(() => null); if (x != null) { v.textContent = num(x, 1); minimo = Math.min(minimo ?? 99, x); S.volt = x; } rpm.textContent = (vivo.valores.rpm ?? 0) > 300 ? `Motor a ${num(vivo.valores.rpm)} rpm` : 'Motor apagado'; await new Promise((r) => setTimeout(r, 180)); } })();
    const s = vivo.pedir('bat', ['rpm']);
    return () => { vive = false; s(); };
  },

  vehiculo(z) {
    const c = h('div', h('p', 'Leyendo…')); z.append(c);
    tarea(() => S.obd.informacion()).then((i) => {
      const k = S.carro, f = [['VIN', k.vin || 'No lo entrega'], ['Marca', k.marca], ['Año', k.año], ['Hecho en', k.pais], ['Combustible', i.combustible], ['Norma', i.norma], ['Protocolo', nombreProto()], ...i.nombre.map((x) => [`Computadora ${x.ecu}`, x.nombre]), ...i.cal.map((x) => [`Calibración ${x.ecu}`, x.ids.join(', ')]), ...i.cvn.map((x) => [`Verificación de calibración ${x.ecu}`, x.ids.join(', ')])];
      const v = vivo.valores, km = (x) => `${num(convertir(x, 'km')[0], 0)} ${convertir(0, 'km')[1]}`;
      if (v.odometro != null) f.push(['Odómetro en la computadora', km(v.odometro)]);
      if (v.km_borrado != null) f.push(['Desde el último borrado', km(v.km_borrado)]);
      vaciar(c, h('table', f.filter((x) => x[1]).map(([a, b]) => h('tr', h('td.suave', a), h('td', String(b))))), i.uso.length ? h('div', { estilo: 'margin-top:20px' }, h('h2', 'Cuántas veces ha corrido cada monitor'), h('table', i.uso.map((u) => h('tr', h('td', u.nombre), h('td.n', u.posibles != null ? `${num(u.veces)} de ${num(u.posibles)}` : num(u.veces)))))) : null);
    }).catch(fallo(c));
    return vivo.pedir('veh', ['odometro', 'km_borrado']);
  },

  viaje(z) {
    const c = h('div'); z.append(c);
    const pinta = () => {
      const d = viaje.d;
      if (!d || d.s < 1) { vaciar(c, h('div.vacia', h('p', conectado() ? 'Empieza a contar cuando el motor esté encendido.' : 'Conéctate al carro y maneja: aquí se va sumando el viaje.'))); return; }
      const [km, uk] = convertir(d.km, 'km'), [r, ur] = convertir(d.l > 0.01 ? d.km / d.l : null, 'km/L'), [l, ul] = convertir(d.l, 'L'), [mx, uv] = convertir(d.max, 'km/h'), prom = convertir(d.s ? d.km / (d.s / 3600) : 0, 'km/h')[0], t = (s) => (s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min` : `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`);
      const x = (a, b) => h('div', h('b', a), h('span', b));
      vaciar(c, h('div.datos', x(`${num(km, 1)} ${uk}`, 'Distancia'), x(r == null ? '—' : `${num(r, 1)} ${ur}`, 'Rendimiento'), x(`${num(l, 2)} ${ul}`, 'Gasolina'), x(`$${num(d.l * AJUSTES.gasolina, 2)}`, 'Costo'), x(t(d.s), 'Tiempo'), x(t(d.quieto), 'Parado con motor encendido'), x(`${num(prom)} ${uv}`, 'Velocidad promedio'), x(`${num(mx)} ${uv}`, 'Velocidad máxima')),
        h('p.suave.chico', { estilo: 'margin:12px 0' }, `Desde ${fecha(d.inicio)}. La gasolina se calcula con el aire que entra al motor; puede variar un 5 a 10 % contra la bomba.`), h('button.boton', { alTocar: () => { viaje.reiniciar(); pinta(); } }, 'Empezar otro viaje'));
    };
    pinta();
    const s = vivo.pedir('viaje', ['velocidad', 'rpm', 'gasto']); let u = 0;
    const q = S.al('valores', () => { if (Date.now() - u > 900) { u = Date.now(); pinta(); } });
    return () => { s(); q(); };
  },

  aceleracion(z) {
    const vel = h('b.val', { estilo: 'font-size:88px' }, '0'), est = h('p', { 'aria-live': 'polite' }, 'Detente por completo para empezar.'), tab = h('table');
    let prev = null, t0 = null, dist = 0, m = {}, mejor = leer('mejor', {});
    const METAS = [['0 a 60 km/h', 60], ['0 a 100 km/h', 100], ['80 a 120 km/h', 120]];
    const pinta = () => vaciar(tab, h('tr', h('th', 'Prueba'), h('th', 'Ahora'), h('th', 'Mejor de este carro')), [...METAS.map((x) => x[0]), '1/8 de milla (201 m)', '1/4 de milla (402 m)'].map((n) => h('tr', h('td', n), h('td.n', m[n] ? `${num(m[n], 2)} s` : '—'), h('td.n', mejor[S.carro.id]?.[n] ? `${num(mejor[S.carro.id][n], 2)} s` : '—'))));
    const gana = (n, s) => { m[n] = s; const g = (mejor[S.carro.id] ||= {}); if (!g[n] || s < g[n]) { g[n] = s; if (!S.demo) localStorage.setItem('sonda.mejor', JSON.stringify(mejor)); } pinta(); };
    z.append(h('div.centro', h('div.lectura', { estilo: 'justify-content:center' }, vel, h('span.un', 'km/h')), est), tab, h('p.suave.chico', 'Hazla en un lugar cerrado y sin gente. La precisión depende de la velocidad de lectura del escáner: con un clon, cuenta con ±0.3 s.'));
    pinta();
    const s = vivo.pedir('ace', ['velocidad']); let u80 = null;
    const q = S.al('valores', (v) => {
      const x = v.velocidad, t = performance.now(); if (x == null) return;
      vel.textContent = num(x);
      if (prev && x === prev.x && t - prev.t < 400 && x !== 0) return;
      if (x === 0) { if (t0 == null || Object.keys(m).length) { est.textContent = 'Listo. Acelera cuando quieras.'; } t0 = null; dist = 0; u80 = null; prev = { x, t }; return; }
      if (prev) {
        if (prev.x === 0 && t0 == null) { t0 = prev.t + (t - prev.t) * 0.5; m = {}; est.textContent = 'Midiendo'; pinta(); }
        if (t0 != null) {
          const cruce = (k) => (prev.x < k && x >= k ? prev.t + ((k - prev.x) / (x - prev.x)) * (t - prev.t) : null);
          const d0 = dist; dist += (((x + prev.x) / 2) / 3.6) * ((t - prev.t) / 1000);
          for (const [n, k] of METAS.slice(0, 2)) { const c = cruce(k); if (c && !m[n]) gana(n, (c - t0) / 1000); }
          if (cruce(80)) u80 = cruce(80); const c120 = cruce(120); if (c120 && u80 && !m[METAS[2][0]]) gana(METAS[2][0], (c120 - u80) / 1000);
          for (const [n, k] of [['1/8 de milla (201 m)', 201.17], ['1/4 de milla (402 m)', 402.34]]) if (!m[n] && dist >= k) gana(n, (prev.t + ((k - d0) / (dist - d0)) * (t - prev.t) - t0) / 1000);
        }
      }
      prev = { x, t };
    });
    return () => { s(); q(); };
  },

  grabaciones(z) {
    const l = h('div.lista'); z.append(l);
    const pinta = async () => { const g = (await bdTodos('registros')).sort((a, b) => b.id - a.id); vaciar(l, g.map((r) => h('button', { alTocar: () => ver(r) }, h('span.t', h('b', r.nombre), h('span', `${fecha(r.id)}, ${num(r.dura / 1000)} s: ${r.senales.map((s) => s.nombre.toLowerCase()).join(', ')}`)), icono('adelante', 18)))); if (!g.length) vaciar(l, h('div.vacia', { estilo: 'display:block' }, h('p', 'Graba desde En vivo › Gráficas mientras el carro hace la falla y luego revísala con calma.'), h('button.boton', { alTocar: () => ir('vivo') }, 'Ir a En vivo'))); };
    const ver = (r) => {
      const c = carriles(r.senales.map((s) => s.id), { alto: 120, alMarcar: () => dib() }), dat = Object.fromEntries(r.senales.map((s, i) => [s.id, r.muestras.map((m) => [m[0], m[i + 1]])]));
      const dib = () => c.pinta((id) => dat[id], [0, r.dura]);
      const x = hoja(r.nombre, h('p.suave', `${fecha(r.id)}. Toca para leer un momento.`), c.el, h('div.acciones', h('button.boton.principal', { alTocar: () => compartir(`Grabacion ${new Date(r.id).toISOString().slice(0, 16).replace(/[:T]/g, '-')}.csv`, 'text/csv', '\ufeff' + [['Segundos', ...r.senales.map((s) => `${s.nombre} (${s.unidad})`)].map((t) => `"${t}"`).join(','), ...r.muestras.map((m) => [m[0] / 1000, ...m.slice(1).map((v) => (v == null ? '' : Math.round(v * 1000) / 1000))].join(','))].join('\r\n')) }, 'Exportar a Excel'), h('button.boton', { alTocar: () => compartir(`VCM ${new Date(r.id).toISOString().slice(0, 16).replace(/[:T]/g, '-')}.csv`, 'text/csv', paraVcm(r)) }, 'Para VCM Scanner'), h('button.boton', { alTocar: async () => { await bdBorrar('registros', r.id); x.cerrar(); pinta(); } }, 'Borrar')));
      requestAnimationFrame(dib);
    };
    pinta();
  },

  historial(z) {
    const l = h('div'); z.append(l);
    bdTodos('revisiones').then((g) => {
      if (!g.length) { vaciar(l, h('div.vacia', h('p', 'Cada revisión completa se guarda aquí, separada por carro.'))); return; }
      const por = Map.groupBy ? Map.groupBy(g.sort((a, b) => b.id - a.id), (r) => r.carro.id) : g.reduce((m, r) => m.set(r.carro.id, [...(m.get(r.carro.id) || []), r]), new Map());
      vaciar(l, [...por.values()].map((rs) => h('div', { estilo: 'margin-bottom:22px' }, h('h2', { estilo: 'margin-bottom:8px' }, rs[0].nombre), h('div.lista', rs.map((r) => h('button', { alTocar: () => verRevision(r) }, h('span.foco', { clase: r.resumen.nivel }), h('span.t', h('b', r.resumen.texto), h('span', fecha(r.id) + (r.demo ? ', simulado' : ''))), icono('adelante', 18)))))));
    });
  },

  adaptador(z) {
    const autoprueba = () => {
      const d = h('div', { estilo: 'margin-top:20px' }), b = h('button.boton', { alTocar: async () => {
        b.disabled = true; b.textContent = 'Revisando…';
        const l = await tarea(() => S.elm.crudo('SDT', 8000)).then(leerAutoprueba).catch(() => null); b.disabled = false; b.textContent = 'Revisar otra vez';
        vaciar(d, h('h2', 'Cómo quedó armado'), l ? h('table', l.map(([n, t, x]) => h('tr', h('td', t), h('td', { clase: n }, x)))) : h('p', 'No contestó. Desconéctalo, vuelve a conectarlo e inténtalo de nuevo.'), b);
      } }, 'Revisar cómo quedó armado');
      d.append(b); return d;
    };
    const c = h('div', h('p', 'Probando qué comandos entiende…')); z.append(c);
    tarea(async () => { const e = S.elm; e.cap.lista = null; await e.examinar(); const t = []; for (let i = 0; i < 6; i++) { await e.pedir([1, 0x0c], { ms: 100 }).catch(() => {}); t.push(e.ultimoTiempo); } return t.sort((a, b) => a - b)[3]; }).then((ms) => {
      const k = S.elm.cap, T = { profesional: ['bien', S.elm.propio ? 'Tu adaptador Sonda' : 'Adaptador profesional', S.elm.propio ? 'Entiende todo lo que esta app le pide y es el más rápido para grabar. Lee la red principal del carro (CAN).' : 'Entiende todo lo que esta app le pide. En Ford, Mazda y GM también busca módulos en su segunda red.'], completo: ['bien', 'Buen adaptador', 'Entiende todos los comandos que hacen falta para leer módulos.'], intermedio: ['aviso', 'Clon con limitaciones', 'Sirve para lo que hace esta app. Los módulos fuera del motor se leen con un método alterno, más lento, y no entra a subdirecciones de Toyota y BMW.'], basico: ['grave', 'Clon muy limitado', 'Lee bien motor y transmisión, pero no puede oír a los demás módulos (ABS, bolsas de aire, carrocería). Para esos hace falta otro adaptador.'] }[k.nivel];
      vaciar(c, h('div.veredicto', { clase: T[0] }, h('div.sello', icono(T[0] === 'bien' ? 'bien' : 'aviso', 30)), h('div', h('h1', T[1]), h('p.suave', T[2]))),
        h('table', { estilo: 'margin-top:18px' }, h('tr', h('td', 'Dice ser'), h('td', S.elm.propio || (S.elm.stn ? `${S.elm.version}, chip ${S.elm.stn}` : S.elm.version))), h('tr', h('td', 'Tarda en contestar'), h('td', `${num(ms)} ms por pregunta`)), k.lista.map((p) => h('tr', h('td', p.nombre), h('td', { clase: p.ok ? 'bien' : 'aviso' }, p.ok ? 'Sí' : 'No lo entiende')))),
        S.elm.propio ? autoprueba() : null,
        k.dice >= 2 && !S.elm.stn && !S.elm.propio ? h('p.suave', { estilo: 'margin-top:14px' }, 'Los que dicen "v2.1" casi siempre son clones: el chip original de esa versión es raro y caro.') : null,
        S.demo ? null : h('button.boton', { estilo: 'margin:16px 10px 0 0', alTocar: () => { const { tipo, dir, nombre } = S.dir; olvidarEscaner(); ir('inicio'); conectar(tipo, dir, nombre); } }, 'Volver a conocer este escáner'),
        h('button.boton', { estilo: 'margin-top:16px', alTocar: () => compartir('Prueba de escaner.txt', 'text/plain', [`${S.elm.version} ${S.elm.stn || ''}`, `Nivel: ${k.nivel}`, `${ms} ms`, ...k.lista.map((p) => `${p.cmd} ${p.ok ? 'OK' : '?'}`), JSON.stringify(S.elm.perfil), '', ...S.elm.bitacora.slice(-120).map((b) => `${b.cmd} -> ${b.r.replace(/\n/g, ' | ')}`)].join('\n')) }, icono('compartir', 20), 'Compartir resultado'));
    }).catch(fallo(c));
  },

  explorar(z) {
    const vieja = S.elm.esClase2 && S.carro.grupo === 'gm';
    if (!S.elm.esCan && !vieja) { z.append(h('p', 'Solo funciona en carros con red CAN y en GM anteriores a CAN.')); return; }
    const ms = S.modulos?.length ? S.modulos : vieja ? [{ nombre: 'Motor (PCM)', cab: '6C10F1', rx: '10', bits: 0 }] : [S.elm.bits === 11 ? { nombre: 'Motor', cab: '7E0', rx: '7E8', bits: 11 } : { nombre: 'Motor', cab: '18DA10F1', rx: '18DAF110', bits: 29 }];
    const sm = h('select', ms.map((m, i) => h('option', { value: i }, m.nombre))), sr = h('select', [...(vieja ? ['11', '12', '19', '13', '10', '14', '16'] : []), 'F1', '10', '11', '20', '02', '01', '03', '04', '12', '13', '16', '19', '1E', '22', '24', '30', '40', '80', 'DD', 'D1', 'DE'].filter((x, i, a) => a.indexOf(x) === i).map((p) => h('option', { value: p }, `${p}00 a ${p}FF${p === 'F1' ? ' (identificación)' : ''}`))), tab = h('table'), t = h('p.suave', ' ');
    let corre = false; const vistos = new Map();
    const b = h('button.boton.principal', { alTocar: async () => {
      if (corre) { corre = false; return; }
      corre = true; b.textContent = 'Detener'; vaciar(tab); vistos.clear();
      const m = ms[+sm.value], p = parseInt(sr.value, 16); let mudo = 0;
      try {
        for (let i = 0; i < 256 && corre && conectado(); i++) {
          t.textContent = `${i + 1} de 256, ${vistos.size} contestaron`;
          const r = await tarea(() => S.elm.pedir(vieja ? [0x22, p, i, 1] : [0x22, p, i], { cab: m.cab, rx: m.rx, sub: m.sub, red: m.red, ms: 80 }), 1).catch((e) => { if (['cerrado', 'tiempo'].includes(e.id)) throw e; return null; });
          if (!r) { if (++mudo > 12 && !vistos.size) { t.textContent = 'Este módulo no acepta este tipo de lectura.'; break; } continue; } mudo = 0;
          const x = r.find((y) => y.bytes[0] === 0x62); if (!x) continue;
          const d = x.bytes.slice(3), tx = aTexto(d); vistos.set(i, d);
          tab.append(h('tr', h('td.n', hex(p) + hex(i)), h('td', aHex(d).replace(/(..)/g, '$1 ')), h('td', tx.length >= 4 && tx.length >= d.length * 0.7 ? tx : d.length <= 2 ? `= ${d.reduce((a, y) => a * 256 + y, 0)}` : '')));
        }
      } catch (e) { avisar(mensajeDe(e), 'grave'); }
      await S.elm?.tarea(() => S.elm.aCasa(), 1).catch(() => {});
      corre = false; b.textContent = 'Buscar';
    } }, 'Buscar');
    z.append(h('p', 'Pregunta por 256 datos seguidos y muestra los que el módulo contesta. Solo lee. Para saber qué es cada uno, repite moviendo algo (acelerador, puerta, temperatura) y fíjate cuál cambia.'), h('div.par', h('label.campo', h('span', 'Módulo'), sm), h('label.campo', h('span', 'Rango'), sr)), b, t, tab);
    return () => { corre = false; };
  },

  registro(z) {
    const l = registro(), n = nivelSuave();
    poner(z, [h('div.acciones', h('button.boton.principal', { alTocar: () => compartir('Registro Sonda.txt', 'text/plain', textoRegistro()) }, icono('compartir', 20), 'Compartir registro'), n ? h('button.boton', { alTocar: () => { olvidarRitmo(); avisar('La próxima conexión irá a la velocidad normal'); ir('mas/registro', true); } }, 'Volver a la velocidad normal') : null),
      n ? h('p', `Este escáner se corta si va rápido, así que la app lo lee más despacio (nivel ${n} de 2).`) : null,
      h('div.consola', { estilo: 'max-height:none' }, l.slice(-150).reverse().filter((x) => x[0] !== ' ').join('\n') || 'Todavía no hay nada.')]);
  },

  terminal(z) {
    const con = h('div.consola', { role: 'log' }), i = h('input.entrada', { placeholder: '010C, ATRV, 22F190…', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', 'aria-label': 'Comando' });
    const linea = (c, r) => { con.append(h('b', `> ${c}\n`), `${r}\n`); con.scrollTop = 1e6; };
    const f = h('form', { estilo: 'display:flex;gap:10px', alEnviar: async (e) => {
      e.preventDefault(); const c = i.value.replace(/\s/g, '').toUpperCase(); if (!c) return; i.value = '';
      try {
        if (/^(AT|ST)/.test(c)) { if (AT_PROHIBIDOS.test(c)) throw new Error('Ese comando cambia el adaptador de forma permanente o manda datos sin control. No está permitido.'); } else if (!/^[0-9A-F]+$/.test(c)) throw new Error('Escribe un comando AT o números hexadecimales.'); else candado(aBytes(c), false, S.elm.esClase2);
        const r = await tarea(async () => { const x = await S.elm.crudo(c, 12000); if (/^(AT|ST)/.test(c)) S.elm.estado = {}; return x; }, 5);
        const n = /7F ?([0-9A-F]{2}) ?([0-9A-F]{2})/.exec(r); linea(c, r + (n && NRC[parseInt(n[2], 16)] ? `\n(${NRC[parseInt(n[2], 16)]})` : errorDe(r) === 'no-entiende' ? '\n(el adaptador no entiende este comando)' : ''));
      } catch (e2) { linea(c, mensajeDe(e2)); }
    } }, i, h('button.boton.principal', 'Enviar'));
    z.append(h('p.suave', 'Solo lectura: los comandos que escriben en el carro están bloqueados.'), con, f, h('div.acciones', h('button.boton', { alTocar: () => compartir('Bitacora.txt', 'text/plain', S.elm.bitacora.map((b) => `${new Date(b.t).toISOString().slice(11, 23)} ${b.cmd} -> ${b.r.replace(/\n/g, ' | ')} (${b.ms} ms)`).join('\n')) }, icono('compartir', 20), 'Compartir bitácora')));
    linea('ATI', S.elm.version);
  },

  ajustes(z) {
    const A = AJUSTES, sel = (k, ops, f) => { const s = h('select', ops.map(([v, t]) => h('option', { value: v, selected: A[k] === v }, t))); s.addEventListener('change', () => { guardarAjustes({ [k]: s.value }); f?.(); }); return s; };
    const ent = (k, tipo = 'text', extra = {}) => { const i = h('input', { type: tipo, valor: A[k], ...extra }); i.addEventListener('change', () => guardarAjustes({ [k]: tipo === 'number' ? +i.value || A[k] : i.value.trim() })); return i; };
    const cas = (k, t) => { const i = h('input', { type: 'checkbox', checked: A[k] }); i.addEventListener('change', () => guardarAjustes({ [k]: i.checked })); return h('label.casilla', i, t); };
    const al = h('div.lista');
    const pintaA = () => vaciar(al, A.alertas.map((a, i) => { const s = senal(a.s); return h('div', h('span.t', h('b', s?.nombre || a.s), h('span', `${a.op === '>' ? 'Más de' : 'Menos de'} ${num(convertir(a.v, s?.unidad)[0], 1)} ${convertir(0, s?.unidad)[1] ?? ''}`)), h('button.redondo', { 'aria-label': 'Quitar alerta', alTocar: () => { A.alertas.splice(i, 1); guardarAjustes({}); pintaA(); } }, icono('borrar', 20))); }));
    const nueva = () => {
      const l = conectado() ? disponibles() : ['rpm', 'velocidad', 'refrigerante', 'aceite', 'volt_ecu', 'nivel', 'iat'].map(senal), s = h('select', l.map((x) => h('option', { value: x.id }, x.nombre))), o = h('select', h('option', { value: '>' }, 'Más de'), h('option', { value: '<' }, 'Menos de')), v = h('input', { type: 'number', step: 'any', inputmode: 'decimal' });
      const x = hoja('Nueva alerta', h('label.campo', h('span', 'Dato'), s), h('div.par', { estilo: 'margin-top:14px' }, h('label.campo', h('span', 'Cuando sea'), o), h('label.campo', h('span', 'Valor en unidades métricas'), v)), h('button.boton.principal', { alTocar: () => { if (v.value === '') return; A.alertas.push({ s: s.value, op: o.value, v: +v.value }); guardarAjustes({}); pintaA(); x.cerrar(); } }, 'Guardar'));
    };
    pintaA();
    z.append(h('div.dos', h('div', h('label.campo', h('span', 'Tema'), sel('tema', [['auto', 'Automático'], ['cabina', 'Cabina, oscuro'], ['sol', 'Sol, claro']], aplicarTema)), h('label.campo', h('span', 'Unidades'), sel('unidades', [['metrico', 'Métricas: km, °C, kPa'], ['ingles', 'Inglesas: millas, °F, psi']])),
      h('div.par', { estilo: 'margin-top:18px' }, h('label.campo', h('span', 'Gasolina, precio por litro'), ent('gasolina', 'number', { step: '0.01', inputmode: 'decimal' })), h('label.campo', h('span', 'Cilindrada en litros'), ent('cilindrada', 'number', { step: '0.1', inputmode: 'decimal' }))), h('p.suave.chico', 'La cilindrada solo se usa en carros sin sensor MAF, para estimar el consumo. En los datos de cada carro puedes poner la suya.'), cas('sola', 'Conectarse sola al abrir la app'),
      h('label.campo', h('span', 'Nombre del taller, para los reportes'), ent('taller')), h('label.campo', h('span', 'Teléfono, para los reportes'), ent('telefono', 'tel'))),
    h('div', h('h2', 'Alertas mientras manejas'), al, h('button.boton', { alTocar: nueva }, icono('agregar', 20), 'Agregar alerta'), cas('voz', 'Decir la alerta en voz alta'), cas('vibrar', 'Vibrar'), h('h2', { estilo: 'margin-top:26px' }, 'Tus datos'), h('p.suave', 'Carros, revisiones, grabaciones, tableros y ajustes. Guarda un respaldo en Drive o en tu correo de vez en cuando: si pierdes la tableta o desinstalas la app, es la única forma de recuperarlos.'), h('div.acciones', h('button.boton', { alTocar: guardarRespaldo }, icono('compartir', 20), 'Guardar respaldo'), h('button.boton', { alTocar: restaurar }, 'Restaurar')), h('button.boton.liga', { alTocar: async () => { if (await confirmar('Borrar todos los datos', 'Se borran carros, revisiones, grabaciones y ajustes de este teléfono.', 'Borrar todo', true)) { localStorage.clear(); indexedDB.deleteDatabase('sonda'); location.reload(); } } }, 'Borrar todos los datos de la app'))));
  },

  acerca(z) {
    z.append(h('h1', `Sonda ${VERSION}`), h('p', 'Lee el motor y los módulos de los carros con un escáner ELM327 o STN. Todo se queda en tu equipo: no hay cuentas. Solo sale a internet si tú tocas "Buscar versión nueva" o "Buscar en internet".'), h('button.boton', { alTocar: buscarVersion }, 'Buscar versión nueva'),
      h('div.nota.info', h('h3', 'Lo que no hace, a propósito'), h('p', 'No programa llaves, no codifica ni reprograma módulos, no mueve actuadores. Con un adaptador clon, una escritura cortada a la mitad puede dejar un módulo inservible.')),
      h('div', h('h2', 'Créditos'), h('ul', { estilo: 'padding-left:20px;margin-top:8px' }, h('li', 'Señales por modelo: OBDb y sus colaboradores (github.com/OBDb), licencia CC BY-SA 4.0. Se tradujeron los nombres y se agruparon por marca.'), h('li', 'Códigos genéricos: OBDex, CC0.'), h('li', 'Códigos por marca: dtc-database de Waleed Judah, licencia MIT.'), h('li', 'Direcciones de módulos: opendbc de comma.ai, licencia MIT.'), h('li', 'General Motors de antes de 2008: números y escalas verificados con el proyecto abierto PcmHammer (github.com/LegacyNsfw/PcmHacks).'), h('li', 'Tipografía: Barlow, de Jeremy Tribby, licencia OFL.'))),
      h('p.suave.chico', 'Los nombres traducidos por reglas pueden sonar raros; por eso siempre se muestra el original. Los datos de cada marca los confirmaron dueños de carros reales, no los fabricantes.'));
  },
};
