// Prueba completa: ejercita todo lo que la app sabe hacer con este carro y este escáner, mide qué tan rápido contesta y deja
// un informe para compartir. Sirve para arreglar a distancia: lo que falle queda escrito con la respuesta exacta.
import { h, vaciar, avisar, num, guardar, leer } from './base.js';
import { S, vivo, conEnlace, escanearModulos, nombreCarro, nombreProto } from './sesion.js';
import { Modulos } from '../motor/modulos.js';
import { PIDS } from '../motor/pids.js';
import { hex, aHex } from '../motor/isotp.js';
import { mensajeDe } from '../motor/elm.js';
import { descubrirMarca } from './propias.js';
import { notaFaltan } from './modulos.js';
import { compartir } from './nativo.js';
import { registrar, textoRegistro, VERSION } from './registro.js';

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const media = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0);

async function correr(paso, seguir) {
  const L = [], di = (t = '') => L.push(t), res = [];
  const parte = async (titulo, f) => {
    if (!seguir()) return;
    paso(titulo); di(); di(`== ${titulo}`);
    try { await f(); } catch (e) { di(`ERROR: ${mensajeDe(e)}`); if (e.id === 'cerrado' && !S.elm) throw e; }
  };
  const uno = (f) => conEnlace((elm, obd) => elm.tarea(() => f(elm, obd), 3));
  di(`Prueba completa, Sonda ${VERSION}, ${new Date().toISOString().slice(0, 16)}`);
  di(`${nombreCarro()}, ${nombreProto()}, ${S.elm.version} ${S.elm.stn || S.elm.propio || ''}, ${S.volt ?? '?'} V`);

  await parte('Lo que entrega el carro', async () => {
    for (const [e, s] of S.obd.porEcu) di(`${e}: ${[...s].map((p) => hex(p)).join(' ')}`);
    res.push(`${S.obd.pids.size} datos en vivo, ${S.obd.porEcu.size === 1 ? 'una computadora' : S.obd.porEcu.size + ' computadoras'}`);
  });
  await parte('Velocidad', async () => {
    const par = [0x0c, 0x0d].filter((p) => S.obd.pids.has(p));
    if (!par.length) { di('Sin RPM ni velocidad'); return; }
    let mejor = 0;
    for (const pausa of S.elm.fuerte ? [0] : [25, 10, 0]) {
      if (!seguir()) return;
      const t = [], antes = S.elm.mudos, p0 = performance.now();
      // De corrido y sin soltar el turno: si no, los datos en vivo se meten en medio y la medida sale mal.
      await conEnlace((elm, obd) => elm.tarea(async () => { elm.pausa = pausa; for (let i = 0; i < 30; i++) { const a = performance.now(), m = await obd.leer(par); if (m.size) t.push(performance.now() - a); } }, 0));
      const s = (performance.now() - p0) / 1000;
      mejor = Math.max(mejor, t.length / s);
      di(`respiro ${pausa} ms: ${(t.length / s).toFixed(1)} preguntas por segundo, cada una ${media(t).toFixed(0)} ms (de ${Math.min(...t).toFixed(0)} a ${Math.max(...t).toFixed(0)}), ${30 - t.length} perdidas, ${S.elm.mudos - antes} silencios`);
    }
    res.push(`Hasta ${num(mejor, 0)} preguntas por segundo`);
  });
  await parte('Cada dato por separado', async () => {
    let ok = 0;
    for (const p of [...S.obd.pids.keys()].filter((x) => PIDS[x])) {
      if (!seguir()) return;
      const a = performance.now(), m = await uno((_, obd) => obd.leer([p])), b = m.get(p);
      if (b) ok++;
      di(`${hex(p)} ${b ? aHex(b) : '(nada)'} ${(performance.now() - a).toFixed(0)} ms`);
    }
    res.push(`${ok} datos comprobados uno por uno`);
  });
  await parte('Todos juntos, 10 segundos', async () => {
    const ids = [...S.obd.pids.keys()].flatMap((p) => (PIDS[p]?.slice(1) || []).map((x) => x[0]));
    const quita = vivo.pedir('prueba', ids), antes = S.elm.mudos;
    await dormir(10000); quita();
    di(`${vivo.ritmo.toFixed(1)} datos por segundo, RPM ${vivo.rpmHz.toFixed(1)} veces por segundo, ${S.elm ? S.elm.mudos - antes : '?'} silencios, respiro ${S.elm?.pausa}`);
  });
  await parte('El tablero, 8 segundos', async () => {
    const quita = vivo.pedir('prueba', ['rpm', 'velocidad', 'refrigerante', 'volt_ecu', 'carga', 'tps', 'rinde', 'caballos']);
    await dormir(8000); quita();
    di(`${vivo.ritmo.toFixed(1)} datos por segundo, RPM ${vivo.rpmHz.toFixed(1)} veces por segundo`);
    res.push(`En el tablero las RPM cambian ${num(vivo.rpmHz, 0)} veces por segundo`);
  });
  await parte('Servicios', async () => {
    for (const [s, n] of [['03', 'guardados'], ['07', 'pendientes'], ['0A', 'permanentes'], ['0101', 'monitores'], ['020200', 'cuadro congelado'], ['0600', 'pruebas internas'], ['0904', 'calibración'], ['0906', 'verificación'], ['090A', 'nombre'], ['0908', 'uso de monitores']]) {
      if (!seguir()) return;
      const r = await uno((elm) => elm.pedir(s, { ms: 400 }).catch((e) => { if (e.id === 'cerrado') throw e; return e.id; }));
      di(`${s} ${n}: ${typeof r === 'string' ? `(${r})` : r.map((m) => `${m.ecu} ${aHex(m.bytes).slice(0, 80)}${m.completa ? '' : ` INCOMPLETO de ${m.total}`}`).join(' | ')}`);
    }
    const p = await uno((_, obd) => obd.pruebas());
    di(`${p.length} resultados de pruebas internas, ${p.filter((x) => !x.paso).length} fuera de rango`);
    res.push(`${p.length} pruebas internas leídas`);
  });
  await parte('Placa de datos', async () => {
    const m = new Modulos(S.elm, S.carro.grupo || 'generico');
    for (const e of S.obd.porEcu.keys()) {
      const cab = e.length === 3 ? hex(parseInt(e, 16) - 8, 3) : `18DA${e.slice(6)}F1`;
      const r = await uno((elm) => { m.elm = elm; return m.identidad({ cab, rx: e }); });
      di(`${cab}: ${r.filter((x) => x.did !== 'F190' && x.did !== '90').map((x) => `${x.did}=${x.valor}`).join(', ') || '(nada)'}`);
    }
  });
  if (S.senales) await parte('Datos propios de la marca', async () => {
    await descubrirMarca({ seguir, avance: (a) => paso('Datos propios de la marca', a.hechos / a.total) });
    di(`${vivo.halladas.size} datos: ${[...new Set([...vivo.halladas.values()].map((x) => x.fuente))].join(' ')}`);
    res.push(`${vivo.halladas.size} datos propios de la marca`);
  });
  await parte('Módulos', async () => {
    const r = await escanearModulos({ seguir, avance: (a) => paso(a.previo || 'Módulos', a.hechos / a.total) });
    for (const m of r) di(`${m.cab} ${m.nombre}: ${m.error ? `no dejó leer (${m.error})` : `${m.codigos.length} códigos ${m.codigos.map((c) => c.codigo).join(' ')}`}`);
    di(`${S.modSordos} direcciones sin poder oírse`);
    res.push(`${r.length} módulos contestaron${S.modSordos ? `, ${S.modSordos} no se pudieron oír` : ''}`);
  });
  // Los GM y Ford de antes de 2008 usan otra red. Se puede saber aquí mismo si el escáner la trae, sin tener uno a la mano.
  if (S.elm?.esCan && !S.demo) await parte('Red J1850 (GM y Ford hasta 2007)', async () => {
    const r = await S.elm.tarea(() => S.elm.probarJ1850(), 3); // Una sola vez: si lo traba, no hay que insistir.
    for (const k of ['vpw', 'pwm']) di(`${k.toUpperCase()}: ${r[k].replace(/\n/g, ' | ')}`);
    // Un error al hablar sí prueba que le falta la pieza. Que no haya error no prueba que la tenga.
    res.push(/FB ?ERROR|BUS ?(ERROR|BUSY)|\?|no contestó/i.test(r.vpw) ? 'No trae la red de los GM de antes de 2008 (J1850): para esos hace falta otro escáner' : 'Red de los GM de antes de 2008 (J1850): no dio error, puede que sí la traiga. Falta probar en uno');
  });
  di(); di(`Lo que sabe hacer: ${JSON.stringify(S.elm?.perfil)}`);
  if (S.obd) di(`Aparte: solos ${[...S.obd.sueltos].map((p) => hex(p)).join(' ') || '-'}, sin dígito ${[...S.obd.sinDigito].map((p) => hex(p)).join(' ') || '-'}, malos ${[...S.obd.malos].map((p) => hex(p)).join(' ') || '-'}`);
  registrar('Prueba completa', res.join('; '));
  return { texto: L.join('\n'), res };
}

export function pruebaCompleta(z) {
  let activa = true, corre = false;
  const t = h('h2'), barra = h('i'), av = h('div', { hidden: true }, t, h('div.avance', { estilo: 'margin-top:10px' }, barra)), sal = h('div'), bot = h('div.acciones');
  const mandar = (x) => compartir('Prueba completa Sonda.txt', 'text/plain', `${x}\n\n\n==== Registro\n${textoRegistro()}`);
  const muestra = (r) => vaciar(sal, h('h2', { estilo: 'margin-bottom:8px' }, 'Resultado'), h('ul', { estilo: 'padding-left:20px' }, r.res.map((x) => h('li', x))), notaFaltan(() => { if (activa) muestra(r); }));
  const PASOS = 10;
  const empezar = async () => {
    corre = true; av.hidden = false; vaciar(sal); vaciar(bot, h('button.boton', { alTocar: () => { corre = false; } }, 'Detener'));
    let n = 0, ult = '';
    const paso = (titulo, f = 0) => { if (titulo !== ult) { ult = titulo; n = Math.min(PASOS, n + 1); } t.textContent = titulo; barra.style.transform = `scaleX(${Math.min(1, (n - 1 + f) / PASOS)})`; };
    try {
      const r = await correr(paso, () => corre && activa && S.estado === 'listo');
      guardar('ultimaPrueba', r);
      if (activa) { muestra(r); avisar('Prueba terminada'); }
    } catch (e) { avisar(mensajeDe(e), 'grave'); }
    corre = false; if (activa) { av.hidden = true; botones(); }
  };
  const botones = () => { const u = leer('ultimaPrueba', null); vaciar(bot, h('button.boton.principal', { alTocar: empezar }, u ? 'Hacerla otra vez' : 'Empezar'), u ? h('button.boton', { alTocar: () => mandar(leer('ultimaPrueba').texto) }, 'Compartir informe') : null); };
  z.append(h('p', 'Prueba todo lo que esta app sabe hacer con tu escáner y este carro, y mide qué tan rápido contesta. Tarda uno o dos minutos. Hazla con el motor encendido y el carro parado.'), bot, av, sal);
  botones();
  return () => { activa = false; };
}
