// Ficha de un código de falla y renglón de lista: se usan en Códigos, Módulos y reportes.
import { h, hoja, icono, num, convertir } from './base.js';
import { S } from './sesion.js';
import { explicar } from '../motor/dtc.js';
import { guiaDe, MANEJAR } from '../motor/guias.js';
import { GRUPOS } from '../motor/vin.js';
import { SENALES } from '../motor/pids.js';
import { abrirWeb } from './nativo.js';

const estado = (c) => (c.activo ? 'Presente ahora' : c.pendiente ? 'Pendiente' : c.permanente ? 'Permanente' : 'Guardado');
export function renglonDtc(c, grupo = S.carro?.grupo) {
  const x = explicar(c.codigo, grupo);
  const sub = [estado(c), c.tipo].filter(Boolean).join(', ');
  return h('button', { alTocar: () => fichaDtc(c, grupo) }, h('span.dtc', { clase: c.pendiente ? 'aviso' : c.activo || c.mil ? 'grave' : '' }, c.codigo), h('span.t', h('b', x.titulo), h('span', sub)), icono('adelante', 18));
}
export function fichaDtc(c, grupo = S.carro?.grupo, cuadro = null) {
  const x = explicar(c.codigo, grupo), g = guiaDe(c.codigo, grupo);
  const f = cuadro || (S.cuadro?.codigo === c.codigo ? S.cuadro : null);
  hoja(c.codigo + (c.sub ? `-${c.sub.toString(16).toUpperCase().padStart(2, '0')}` : ''),
    h('div', h('h1', x.titulo), h('p.suave', { estilo: 'margin-top:4px' }, [x.area || x.sistema, c.tipo && `tipo de falla: ${c.tipo}`].filter(Boolean).join(', '))),
    x.nota ? h('div.nota.info', h('p', x.nota)) : null,
    x.pistas?.length ? h('div.nota.info', h('h3', 'En otras marcas significa'), h('ul', x.pistas.slice(0, 5).map(([m, t]) => h('li', `${GRUPOS[m]}: ${t}`)))) : null,
    g ? [h('p', g.que),
      g.manejar ? h('div.nota', { clase: { si: 'bien', poco: 'aviso', no: 'grave' }[g.manejar] }, h('h3', MANEJAR[g.manejar]), g.nota ? h('p', g.nota) : null) : null,
      h('div', h('h3', 'Qué revisar, en este orden'), h('ol', { estilo: 'padding-left:22px;margin-top:6px' }, g.revisar.map((r) => h('li', { estilo: 'margin:5px 0' }, r)))),
      g.app ? h('div.nota.info', h('h3', 'Cómo comprobarlo con esta app'), h('p', g.app)) : null]
      : x.limp ? h('div.nota.aviso', h('p', 'Puede poner el carro en modo de emergencia, con poca fuerza.')) : null,
    x.piezas.length ? h('div', h('h3', 'Piezas relacionadas'), h('ul', { estilo: 'padding-left:20px;margin-top:6px' }, x.piezas.map((p) => h('li', p)))) : null,
    f ? tablaCuadro(f) : null,
    x.relacionados.length ? h('div', h('h3', 'Códigos relacionados'), h('div.acciones', { estilo: 'margin-top:8px' }, x.relacionados.map((r) => h('button.boton', { alTocar: () => fichaDtc({ codigo: r }, grupo) }, r)))) : null,
    x.original ? h('p.suave.chico', `Nombre original: ${x.original}`) : null,
    h('button.boton', { alTocar: () => abrirWeb('https://www.google.com/search?q=' + encodeURIComponent([c.codigo, S.carro?.marca, S.carro?.modelo?.replace(S.carro.marca || '', '').trim(), S.carro?.año].filter(Boolean).join(' '))) }, icono('buscar', 20), 'Buscar en internet'));
}
export function tablaCuadro(f) {
  return h('div', h('h3', 'Cómo iba el carro cuando falló'), h('table', { estilo: 'margin-top:6px' }, Object.entries(f.valores).map(([id, v]) => { const s = SENALES[id], [x, u] = convertir(v, s.unidad); return h('tr', h('td', s.nombre), h('td.n', `${num(x, s.dec)} ${u}`)); }), f.lazo ? h('tr', h('td', 'Control de mezcla'), h('td', f.lazo)) : null));
}
