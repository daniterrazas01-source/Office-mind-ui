import { h, poner, vaciar, icono, avisar, hoja, num, leer, pedirDatos, bdTodos, fecha } from './base.js';
import { S, conectar, desconectar, otraVez, nombreCarro, nombreProto, elegirCarro } from './sesion.js';
import { conector } from './medidores.js';
import * as nativo from './nativo.js';
import { PROTOCOLOS } from '../motor/elm.js';
import { CARROS } from '../motor/simulador.js';
import { GRUPOS } from '../motor/vin.js';
import { ir } from './app.js';
import { textoRegistro } from './registro.js';
import { revisar, verRevision } from './revision.js';

export function inicio(z) {
  const caja = h('div.dos');
  z.append(caja);
  const pinta = () => {
    // Cuando la app busca el escáner por su cuenta no tapa la pantalla: se puede ver el historial o elegir otro.
    if (S.estado === 'desconectado' || (S.estado === 'adaptador' && S.sola)) vaciar(caja, suelto());
    else if (S.estado === 'listo') vaciar(caja, enCarro());
    else vaciar(caja, buscando());
  };
  pinta();
  const quita = [S.al('estado', pinta), S.al('carro', pinta), S.al('codigos', pinta)];
  return () => quita.forEach((f) => f());
}

const leyenda = (...x) => h('div.leyenda', x.map(([c, t]) => h('span', h('i', { clase: c }), t)));

function suelto() {
  const u = leer('ultimo', null);
  const lista = h('div.lista');
  const llenar = () => {
    if (!nativo.esApp) return;
    if (!nativo.permisoBt()) { vaciar(lista, h('p', 'Permite usar el Bluetooth para ver tu escáner.')); return; }
    const l = nativo.listaBt();
    const pareceObd = (n) => /obd|elm|v-?link|vgate|icar|konnwei|carista|scan|stn/i.test(n || '');
    l.sort((a, b) => pareceObd(b.nombre) - pareceObd(a.nombre));
    vaciar(lista, l.map((d) => h('button', { alTocar: () => conectar(d.ble ? 'ble' : 'bt', d.dir, d.nombre) }, icono('bt'), h('span.t', h('b', d.nombre || d.dir), h('span', pareceObd(d.nombre) ? 'Parece un escáner OBD2' : 'Bluetooth vinculado')), icono('adelante', 18))), l.length ? null : h('p', 'Todavía no hay dispositivos vinculados.'));
  };
  llenar();
  const quita = nativo.eventos.al('permiso', llenar);
  setTimeout(() => { if (!lista.isConnected) quita(); }, 60000);
  return [
    h('div.centro', conector({ latido: S.sola && S.estado === 'adaptador' }), h('h1', { estilo: 'margin-top:14px' }, S.error ? 'No se pudo conectar' : S.sola && S.estado === 'adaptador' ? 'Buscando tu escáner' : 'Conecta el escáner al carro'),
      S.error ? [h('div.nota.grave', { estilo: 'text-align:left' }, h('p', S.error), S.cortado ? h('ul', h('li', 'Cierra Torque por completo (Forzar detención): si abre en segundo plano, le quita la conexión'), h('li', 'Desconecta el escáner del carro 10 segundos y vuélvelo a poner'), h('li', 'Acerca la tableta: estos escáneres tienen poco alcance')) : null), h('button.boton', { estilo: 'margin-top:12px', alTocar: () => nativo.compartir('Registro Sonda.txt', 'text/plain', textoRegistro()) }, icono('compartir', 20), 'Compartir registro')] : h('p.suave', 'Enchúfalo debajo del volante y pon la llave en ON. Vincúlalo en el Bluetooth del teléfono con el PIN 1234 o 0000.')),
    h('div',
      otraApp(),
      S.sola && S.estado === 'adaptador' ? h('button.boton.grande', { alTocar: desconectar }, 'Dejar de buscar') : u && nativo.esApp ? h('button.boton.principal.grande', { alTocar: () => conectar(u.tipo, u.dir, u.nombre) }, icono('bt'), `Conectar con ${u.nombre}`) : null,
      nativo.esApp ? [lista, h('div.acciones', h('button.boton', { alTocar: buscar }, icono('buscar', 20), 'Buscar escáner'), h('button.boton', { alTocar: () => nativo.ajustesBt() }, 'Vincular uno nuevo'), h('button.boton', { alTocar: wifi }, 'Es WiFi'))] : null,
      nativo.puede.serial ? h('button.boton.principal.grande', { alTocar: () => conectar('serial', null, 'el escáner') }, icono('bt'), 'Conectar escáner') : null,
      h('button.boton', { clase: nativo.esApp || nativo.puede.serial ? '' : 'principal grande', alTocar: demo }, 'Probar con un carro simulado'),
      historial()),
  ];
}
function buscando() {
  const mal = S.estado === 'sin-carro';
  return [h('div', conector({ alim: S.estado !== 'adaptador', latido: !mal }), h('h1', { estilo: 'text-align:center;margin-top:14px' }, mal ? 'El carro no contesta' : S.paso || 'Conectando'),
    mal ? h('div.nota.aviso', h('p', S.error), h('ul', h('li', 'Llave en ON o motor encendido'), h('li', 'El escáner hasta el fondo del conector'), h('li', S.volt != null && S.volt < 6 ? 'No le llega corriente al escáner: revisa el fusible del encendedor' : `Al escáner le llegan ${num(S.volt, 1)} V`), S.elm && !S.elm.stn ? h('li', 'Si es Chevrolet, GMC, Cadillac, Buick, Pontiac o Ford de antes de 2008: usan una red vieja (J1850) que muchos escáneres azules chicos no traen, aunque digan que sí') : null)) : null),
  h('div', h('div.acciones', mal ? h('button.boton.principal', { alTocar: () => otraVez() }, 'Intentar de nuevo') : null, h('button.boton', { alTocar: desconectar }, mal ? 'Desconectar' : 'Cancelar')))];
}
function enCarro() {
  const c = S.codigos, car = S.carro;
  const pins = PROTOCOLOS[S.elm.protoCarro]?.[2] || [];
  const total = c ? new Set([...c.guardados, ...c.pendientes].map((x) => x.codigo)).size : null;
  const faltan = c?.mon ? c.mon.lista.filter((m) => !m.listo).length : null;
  const volt = h('b', S.volt == null ? '—' : `${num(S.volt, 1)} V`);
  const q = S.al('valores', () => { if (!volt.isConnected) return q(); volt.textContent = S.volt == null ? '—' : `${num(S.volt, 1)} V`; });
  return [
    h('div', conector({ activos: pins, alim: true, extra: !!S.elm.stn }), leyenda(['u', nombreProto()], ['a', 'Corriente y tierra'], ...(S.elm.stn ? [] : [['f', 'Fuera del alcance de este escáner']])),
      h('button.boton.principal.grande', { alTocar: revisar }, 'Revisión completa'),
      h('p.suave.chico', 'Lee todos los módulos, las pruebas internas y los monitores, y te dice qué atender primero. Tarda de 1 a 3 minutos.')),
    h('div',
      h('div.datos', h('div', volt, h('span', 'Voltaje')), h('button', { alTocar: () => ir('codigos') }, h('b', { clase: total ? 'grave' : total === 0 ? 'bien' : '' }, total == null ? '…' : String(total)), h('span', total === 1 ? 'Código del motor' : 'Códigos del motor')),
        h('div', h('b', { clase: c?.mon?.mil ? 'grave' : '' }, c?.mon ? (c.mon.mil ? 'Prendido' : 'Apagado') : '…'), h('span', 'Check Engine')), h('button', { alTocar: () => ir('mas/monitores') }, h('b', faltan == null ? '…' : faltan === 0 ? 'Listo' : faltan === 1 ? 'Falta 1' : `Faltan ${faltan}`), h('span', 'Para verificación'))),
      h('div.lista', h('button', { alTocar: fichaCarro }, h('span.t', h('b', nombreCarro()), h('span', car.vin ? `VIN ${car.vin}` : 'Este carro no entrega su VIN')), h('span.suave', 'Cambiar')),
        !car.grupo ? h('div.nota.aviso', { estilo: 'display:block' }, h('p', 'Elige la marca para poder leer sus módulos y datos propios.')) : null),
      historial(car.id),
      h('button.boton.liga', { alTocar: desconectar }, S.demo ? 'Salir de la demostración' : 'Desconectar')),
  ];
}

function historial(id) {
  const z = h('div');
  bdTodos('revisiones').then((l) => {
    l = l.filter((r) => !id || r.carro.id === id).sort((a, b) => b.id - a.id);
    if (!l.length) return;
    poner(z, [h('h2', { estilo: 'margin-bottom:8px' }, id ? 'Revisiones de este carro' : 'Revisiones guardadas'), h('div.lista', l.slice(0, 6).map((r) => h('button', { alTocar: () => verRevision(r) }, h('span.foco', { clase: r.resumen.nivel }), h('span.t', h('b', r.nombre), h('span', `${fecha(r.id)}, ${r.resumen.texto.toLowerCase()}`)), icono('adelante', 18)))), l.length > 6 ? h('button.boton.liga', { alTocar: () => ir('mas/historial') }, 'Ver todas') : null]);
  }).catch(() => {});
  return z;
}

function buscar() {
  const lista = h('div.lista'), txt = h('p.suave', 'Buscando escáneres cerca…'), vistos = new Set();
  const x = hoja('Buscar escáner', txt, lista, h('p.suave.chico', 'Los de Bluetooth 4.0 o BLE aparecen aquí aunque no se puedan vincular en los ajustes del teléfono.'));
  const quita = [nativo.eventos.al('encontrado', (d) => { if (vistos.has(d.dir) || !d.nombre) return; vistos.add(d.dir); lista.append(h('button', { alTocar: () => { fin(); x.cerrar(); conectar(d.ble ? 'ble' : 'bt', d.dir, d.nombre); } }, icono('bt'), h('span.t', h('b', d.nombre), h('span', d.ble ? 'Bluetooth BLE' : 'Bluetooth clásico')))); }), nativo.eventos.al('busqueda', () => { txt.textContent = vistos.size ? 'Toca tu escáner.' : 'No apareció ninguno. Revisa que esté enchufado y con luz.'; })];
  const fin = () => { quita.forEach((f) => f()); nativo.buscarBt(false); };
  const o = new MutationObserver(() => { if (!lista.isConnected) { o.disconnect(); fin(); } }); o.observe(document.body, { childList: true });
  nativo.buscarBt(true);
}
function wifi() {
  const u = leer('ultimo', {}), i = h('input', { valor: u.tipo === 'wifi' ? u.dir : '192.168.0.10:35000', inputmode: 'url', autocomplete: 'off' });
  const x = hoja('Escáner WiFi', h('p', 'Primero conecta el teléfono a la red WiFi del escáner. Se llama WiFi_OBDII o algo parecido.'), h('label.campo', h('span', 'Dirección y puerto'), i), h('button.boton.principal', { alTocar: () => { x.cerrar(); conectar('wifi', i.value.trim(), 'el escáner WiFi'); } }, 'Conectar'));
}
/** Aviso si hay otra app de OBD2 que pueda estar ocupando el escáner. */
export function otraApp() {
  const l = nativo.otrasApps();
  return l.length ? h('div.nota.aviso', { estilo: 'text-align:left' }, h('h3', `Tienes ${l.map((a) => a.nombre).join(' y ')}`), h('p', 'Si está abierta por detrás, le quita el Bluetooth a Sonda. Ciérrala con Forzar detención.'), h('div.acciones', { estilo: 'margin-top:8px' }, l.map((a) => h('button.boton', { alTocar: () => nativo.ajustesApp(a.paquete) }, `Abrir ajustes de ${a.nombre}`)))) : null;
}
export function demo() {
  const x = hoja('Carros simulados', h('p.suave', 'Los datos son inventados. Sirven para conocer la app sin estar en el carro.'), h('div.lista', Object.entries(CARROS).map(([id, c]) => h('button', { alTocar: () => { x.cerrar(); conectar('demo', id, c.nombre); } }, h('span.t', h('b', c.nombre), h('span', c.codigos.length ? `Con ${c.codigos.join(', ')}` : 'Sin códigos en el motor')), icono('adelante', 18)))));
}

export function fichaCarro() {
  const c = S.carro;
  const g = h('select', h('option', { value: '' }, 'Elige la marca'), Object.entries(GRUPOS).map(([k, n]) => h('option', { value: k, selected: c.grupo === k }, n)));
  const m = h('select');
  const cil = h('input', { type: 'number', valor: c.cilindrada || '', step: '0.1', min: 0.6, max: 9, inputmode: 'decimal', placeholder: 'Por ejemplo: 2.0' });
  const año = h('input', { type: 'number', valor: c.año || '', min: 1996, max: 2030, inputmode: 'numeric' }), ap = h('input', { valor: c.apodo || '', placeholder: 'Por ejemplo: camioneta de Juan' });
  const modelos = async () => {
    vaciar(m, h('option', { value: '' }, 'No sé, o no aparece'));
    if (!g.value) return;
    const d = g.value === c.grupo && S.senales?.modelos.length ? S.senales : await pedirDatos(`senales/${g.value}.json`);
    const l = d.modelos.filter((x) => !c.marca || g.value !== c.grupo || x.toLowerCase().startsWith(c.marca.toLowerCase()));
    m.append(...(l.length ? l : [...d.modelos]).sort().map((x) => h('option', { value: x, selected: x === c.modelo }, x)));
  };
  g.addEventListener('change', modelos);
  modelos();
  const x = hoja('Datos del carro', c.vin ? h('p', `VIN ${c.vin}${c.pais ? `, hecho en ${c.pais}` : ''}`) : h('p.suave', 'El carro no dio su VIN, así que hay que elegir la marca a mano.'),
    h('label.campo', h('span', 'Marca'), g), h('label.campo', h('span', 'Modelo'), m), h('div.par', { estilo: 'margin-top:14px' }, h('label.campo', h('span', 'Año'), año), h('label.campo', h('span', 'Cilindrada en litros'), cil)), h('label.campo', h('span', 'Nombre para reconocerlo'), ap),
    h('button.boton.principal', { alTocar: async () => { const nuevo = g.value || null; await elegirCarro({ grupo: nuevo, modelo: m.value || null, año: +año.value || null, cilindrada: +cil.value || null, apodo: ap.value.trim() || null, marca: nuevo === c.grupo ? c.marca : (m.value.split(' ')[0] || GRUPOS[nuevo]?.split(',')[0] || null) }); x.cerrar(); avisar('Datos guardados', 'info'); } }, 'Guardar'));
}
