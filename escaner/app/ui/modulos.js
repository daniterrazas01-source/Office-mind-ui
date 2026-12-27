import { h, vaciar, confirmar, avisar, hoja, icono } from './base.js';
import { S, conectado, escanearModulos, otrasFormas, hayModulos } from './sesion.js';
import { notaSordos } from './revision.js';
import { Modulos, NOMBRE_RED } from '../motor/modulos.js';
import { mensajeDe, FORMAS_RARAS } from '../motor/elm.js';
import { renglonDtc } from './codigo.js';
import { sinConexion } from './app.js';
import { fichaCarro } from './inicio.js';
import { GRUPOS } from '../motor/vin.js';

let corriendo = false;
/** Aviso de los módulos que el escáner no pudo oír, con lo que todavía se puede intentar. */
export function notaFaltan(alTerminar) {
  if (!S.modSordos) return null;
  const quedan = S.elm && !S.elm.fuerte && FORMAS_RARAS.some((f) => S.elm.perfil['forma.' + f] === undefined);
  const barra = h('i'), av = h('div.avance', { hidden: true, estilo: 'margin-top:12px' }, barra);
  const probar = async (e) => {
    const b = e.currentTarget; b.disabled = true; b.textContent = 'Probando'; av.hidden = false;
    try {
      const si = await otrasFormas((a) => { barra.style.transform = `scaleX(${a.hechos / a.total})`; });
      avisar(si ? '¡Encontré una forma! Vuelvo a escanear.' : 'Ninguna forma funcionó con este escáner.', si ? 'info' : 'aviso');
      alTerminar(si);
    } catch (x) { avisar(mensajeDe(x), 'grave'); alTerminar(false); }
  };
  return h('div.nota.aviso', { estilo: 'margin-top:16px' }, h('h3', 'Faltan módulos por revisar'), h('p', notaSordos(S.modSordos)),
    quedan ? [h('p', { estilo: 'margin-top:8px' }, 'Hay otras formas de intentar oírlos. Al carro no le hacen nada, pero pueden trabar el escáner. Si pasa, desconéctalo del carro 5 segundos y vuélvelo a conectar.'), av, h('button.boton', { estilo: 'margin-top:12px', alTocar: probar }, 'Probar otras formas')]
      : h('p', { estilo: 'margin-top:8px' }, 'Ya se probaron todas las formas conocidas con este escáner. Para esos módulos hace falta otro adaptador.'));
}
export function modulos(z) {
  if (!conectado()) return sinConexion(z, 'Aquí se leen los códigos de ABS, bolsas de aire, transmisión, carrocería y todos los módulos que contesten.');
  if (!hayModulos()) { const vpw = S.elm.esClase2 && !S.carro.grupo; z.append(h('div.vacia', h('p', vpw ? 'Este carro usa la red J1850. Si es Chevrolet, GMC, Cadillac, Buick o Pontiac, elige la marca y se pueden leer todos sus módulos.' : 'Este carro usa un protocolo anterior a CAN. Con este escáner solo se alcanza la computadora del motor.'), vpw ? h('button.boton.principal', { alTocar: fichaCarro }, 'Elegir marca') : null)); const q = S.al('carro', () => { if (z.isConnected && hayModulos()) { vaciar(z); q(); modulos(z); } }); return () => q(); }
  const barra = h('i'), txt = h('p.suave.chico', { estilo: 'margin-top:6px' }), av = h('div', { hidden: !corriendo }, h('div.avance', barra), txt), l = h('div.lista'), bot = h('div.acciones'), nota = h('div');
  z.append(h('p', S.carro.grupo ? `Se usan las direcciones de ${GRUPOS[S.carro.grupo]}.` : 'Sin marca elegida solo se prueban las direcciones comunes.'), bot, av, l, nota);
  const mod = () => new Modulos(S.elm, S.carro.grupo || 'generico');
  const fila = (m, leyendo) => {
    const n = m.codigos?.length;
    return h('button', { alTocar: () => !leyendo && ficha(m), 'data-m': m.cab + (m.sub ?? '') + (m.red ?? '') }, h('span.foco', { clase: leyendo ? '' : m.error ? 'aviso' : n ? 'grave' : 'bien' }), h('span.t', h('b', m.nombre), h('span', leyendo ? 'Leyendo…' : m.error ? `Contesta, pero no dejó leer códigos: ${m.error}` : n ? `${n === 1 ? '1 código' : `${n} códigos`}: ${m.codigos.slice(0, 3).map((c) => c.codigo).join(', ')}` : 'Sin códigos')), icono('adelante', 18));
  };
  const pinta = () => {
    vaciar(bot, corriendo ? h('button.boton', { alTocar: () => { corriendo = false; } }, 'Detener') : [h('button.boton.principal', { alTocar: () => correr(false) }, S.modulos ? 'Escanear de nuevo' : 'Escanear módulos'), h('button.boton', { alTocar: () => correr(true) }, 'Barrido completo'), S.carro.grupo ? null : h('button.boton', { alTocar: fichaCarro }, 'Elegir marca'), S.modulos?.some((m) => m.codigos.length) ? h('button.boton.peligro', { alTocar: () => borrar(S.modulos.filter((m) => m.codigos.length)) }, icono('borrar', 20), 'Borrar todos') : null]);
    if (!corriendo) { av.hidden = true; vaciar(l, [...(S.modulos || [])].sort((a, b) => b.codigos.length - a.codigos.length).map((m) => fila(m))); }
    vaciar(nota, !corriendo && S.modulos ? notaFaltan((si) => { if (z.isConnected) { if (si) correr(false); else pinta(); } }) : null, !corriendo && S.modulos ? h('p.suave.chico', { estilo: 'margin-top:14px' }, `Contestaron ${S.modulos.length} módulos. ${S.elm.cap.cea === false ? 'Tu escáner es un clon que no puede entrar a subdirecciones, así que algunos módulos de Toyota y BMW no aparecen. ' : ''}${S.elm.stn || !S.elm.esCan ? '' : S.carro.grupo === 'ford' ? 'Ford tiene otra red en los pines 3 y 11 (puertas, clima, audio) que este escáner no alcanza.' : S.carro.grupo === 'gm' ? 'GM tiene otra red de un solo cable en el pin 1 que este escáner no alcanza.' : ''}`) : !corriendo ? h('p.suave', { estilo: 'margin-top:14px' }, 'El escaneo normal prueba las direcciones conocidas de la marca. El barrido completo prueba todas; tarda varios minutos y sirve cuando falta un módulo.') : null);
  };
  const correr = async (completo) => {
    corriendo = true; S.modulos = null; vaciar(l); av.hidden = false; pinta();
    try {
      await escanearModulos({ completo, seguir: () => corriendo && !!S.elm, avance: (a) => { barra.style.transform = `scaleX(${a.hechos / a.total})`; txt.textContent = a.previo || a.nombre ? a.previo || `${a.hechos} de ${a.total}: ${a.nombre.replace('?', '')}` : ''; }, hallado: (m, fase) => { const f = fila(m, fase === 'encontrado'), v = l.querySelector(`[data-m="${m.cab + (m.sub ?? '') + (m.red ?? '')}"]`); if (v) v.replaceWith(f); else l.append(f); } });
      if (!S.modulos.length) avisar('Ningún módulo contestó. Pon la llave en ON.', 'aviso');
    } catch (e) { avisar(mensajeDe(e), 'grave'); }
    corriendo = false; if (z.isConnected) pinta();
  };
  const borrar = async (lista) => {
    const srs = lista.some((m) => /bolsas/i.test(m.nombre));
    if (!(await confirmar(lista.length === 1 ? `Borrar los códigos de ${lista[0].nombre}` : `Borrar los códigos de ${lista.length} módulos`, ['Anota los códigos antes: después de borrarlos no se recuperan. Si la falla sigue ahí, vuelven.', srs ? 'Incluye bolsas de aire. Borrar el código no arregla el sistema: si la falla sigue, podrían no activarse.' : null, 'Llave en ON y motor apagado.'].filter(Boolean), 'Borrar códigos', true))) return;
    const no = [];
    for (const m of lista) {
      try {
        const x = mod();
        const r = await S.elm.tarea(() => x.borrar(m), 4);
        if (!r.ok) { no.push(`${m.nombre}: ${r.motivo}`); if (r.protegido) m.protegido = true; continue; }
        Object.assign(m, await S.elm.tarea(() => x.codigos(m), 4));
      } catch (e) { no.push(`${m.nombre}: ${mensajeDe(e)}`); }
    }
    await S.elm?.tarea(() => S.elm.aCasa(), 4).catch(() => {});
    pinta();
    if (no.length) hoja('No se pudieron borrar todos', h('ul', { estilo: 'padding-left:20px' }, no.map((t) => h('li', t))), lista.some((m) => m.protegido) ? h('p', 'Los modelos recientes de Chrysler, Jeep, Dodge, Ram y otras marcas bloquean el borrado con un módulo de seguridad. Se necesita un adaptador y una cuenta autorizada.') : null); else avisar('Códigos borrados');
  };
  const ficha = (m) => {
    const id = h('div', h('p.suave', 'Leyendo su placa de datos…'));
    hoja(m.nombre, m.codigos.length ? h('div.lista', m.codigos.map((c) => renglonDtc(c))) : h('p', m.error ? `No dejó leer códigos: ${m.error}.` : 'Sin códigos.'), m.incompleto ? h('div.nota.aviso', h('p', 'La respuesta llegó cortada: puede haber más códigos. Es un límite de los adaptadores clon.')) : null, id,
      h('p.suave.chico', `${m.red ? `Está en la ${NOMBRE_RED[m.red]}. ` : ''}Dirección ${m.cab}${m.sub != null ? ` / ${m.sub.toString(16).toUpperCase().padStart(2, '0')}` : ''}, contesta en ${m.rx}`),
      m.codigos.length ? h('button.boton.peligro', { alTocar: () => borrar([m]) }, icono('borrar', 20), 'Borrar los códigos de este módulo') : null);
    if (corriendo) { vaciar(id); return; }
    S.elm.tarea(async () => { try { return await mod().identidad(m); } finally { await S.elm.aCasa(); } }, 2).then((r) => {
      const v = r.find((x) => x.did === 'F190' || x.did === '90')?.valor, otro = v?.length === 17 && S.carro.vin && v !== S.carro.vin;
      vaciar(id, r.length ? h('table', r.map((x) => h('tr', h('td', x.nombre), h('td', x.valor)))) : h('p.suave', 'No entrega su placa de datos.'), otro ? h('div.nota.aviso', { estilo: 'margin-top:14px' }, h('h3', 'Este módulo viene de otro carro'), h('p', `Trae guardado el VIN ${v}, distinto al de la computadora del motor. Es señal de pieza usada o reemplazada.`)) : null);
    }).catch((e) => vaciar(id, h('p.suave', mensajeDe(e))));
  };
  pinta();
  const q = S.al('estado', () => { if (!conectado()) { vaciar(z); sinConexion(z); q(); } });
  return () => q();
}
