import { h, vaciar, confirmar, avisar, icono } from './base.js';
import { S, conectado, leerCodigos } from './sesion.js';
import { renglonDtc, tablaCuadro, fichaDtc } from './codigo.js';
import { buscar, explicar } from '../motor/dtc.js';
import { mensajeDe } from '../motor/elm.js';
import { sinConexion, ir } from './app.js';
import { unir } from './revision.js';

export function codigos(z) {
  const caja = h('div');
  z.append(caja, buscador());
  const pinta = () => {
    if (!conectado()) { vaciar(caja); sinConexion(caja, 'Aquí se leen y borran los códigos del motor. El buscador de abajo sirve sin conexión.'); return; }
    const c = S.codigos;
    if (!c || S.errorCodigos) { vaciar(caja, S.errorCodigos ? [h('div.nota.aviso', h('h3', 'No se pudieron leer los códigos'), h('p', S.errorCodigos)), h('button.boton.principal', { estilo: 'margin-top:14px', alTocar: async (e) => { e.currentTarget.disabled = true; S.errorCodigos = null; await relee(); } }, 'Intentar de nuevo')] : h('p', 'Leyendo códigos…')); return; }
    const l = unir(c);
    vaciar(caja,
      l.length ? [h('h1', l.length === 1 ? 'Un código en el motor' : `${l.length} códigos en el motor`), h('div.lista', { estilo: 'margin-top:12px' }, l.map((x) => renglonDtc(x)))] : h('div.veredicto.bien', h('div.sello', icono('bien', 30)), h('div', h('h1', 'Sin códigos en el motor'), h('p.suave', 'Otros módulos pueden tener los suyos.'))),
      S.cuadro && l.some((x) => x.codigo === S.cuadro.codigo) ? h('div', { estilo: 'margin-top:18px' }, tablaCuadro(S.cuadro)) : null,
      h('div.acciones', { estilo: 'margin-top:18px' }, h('button.boton', { alTocar: async (e) => { e.currentTarget.disabled = true; await relee(); } }, 'Leer de nuevo'), h('button.boton', { alTocar: () => ir('modulos') }, 'Ver otros módulos'), l.length || c.mon?.mil ? h('button.boton.peligro', { alTocar: borrar }, icono('borrar', 20), 'Borrar códigos') : null),
      c.permanentes.length ? h('p.suave.chico', { estilo: 'margin-top:12px' }, 'Los permanentes no se borran con escáner: se quitan solos cuando el carro comprueba que la falla ya no está.') : null);
  };
  const relee = async () => { try { await leerCodigos(); if (S.codigos.guardados.length) S.cuadro = await S.elm.tarea(() => S.obd.cuadroCongelado(), 3).catch(() => null); pinta(); } catch (e) { avisar(mensajeDe(e), 'grave'); } };
  const borrar = async () => {
    if (!(await confirmar('Borrar los códigos del motor', ['Se apaga Check Engine y se pierde la foto del momento de la falla. Si no arreglaste la causa, va a volver.', 'También se reinician los monitores: necesitas manejar varios días antes de poder verificar.', 'Hazlo con la llave en ON y el motor apagado.'], 'Borrar códigos', true))) return;
    try { await S.elm.tarea(() => S.obd.borrar(), 5); S.cuadro = null; await leerCodigos(); avisar(S.codigos.guardados.length ? 'La falla sigue presente: el código volvió de inmediato' : 'Códigos borrados', S.codigos.guardados.length ? 'aviso' : 'info'); pinta(); } catch (e) { avisar(mensajeDe(e), 'grave'); }
  };
  pinta();
  if (conectado() && S.codigos?.guardados.length && !S.cuadro) S.elm.tarea(() => S.obd.cuadroCongelado(), 2).then((f) => { S.cuadro = f; pinta(); }).catch(() => {});
  const q = [S.al('codigos', pinta), S.al('estado', pinta)];
  return () => q.forEach((f) => f());
}
function buscador() {
  const i = h('input.entrada', { type: 'search', placeholder: 'P0301, termostato, bolsa de aire…', 'aria-label': 'Buscar un código', autocomplete: 'off', autocapitalize: 'characters' }), l = h('div.lista');
  i.addEventListener('input', () => vaciar(l, buscar(i.value, S.carro?.grupo, 40).map((c) => h('button', { alTocar: () => fichaDtc({ codigo: c }) }, h('span.dtc', c), h('span.t', h('b', explicar(c, S.carro?.grupo).titulo)), icono('adelante', 18)))));
  return h('div', { estilo: 'margin-top:28px' }, h('h2', { estilo: 'margin-bottom:8px' }, 'Buscar un código'), i, l);
}
