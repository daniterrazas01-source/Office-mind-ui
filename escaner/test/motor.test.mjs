import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Elm, ErrorElm } from '../app/motor/elm.js';
import { Obd, leerPruebas } from '../app/motor/obd.js';
import { Modulos, candidatos, MAPA } from '../app/motor/modulos.js';
import { ElmSimulado, Carro, CARROS } from '../app/motor/simulador.js';
import { armar, tramas, errorDe } from '../app/motor/isotp.js';
import { revisar } from '../app/motor/seguridad.js';
import { leerVin, GRUPOS } from '../app/motor/vin.js';
import { deUds, deKwp, cargar, explicar, buscar, aCodigo } from '../app/motor/dtc.js';
import { Senales, valorDe, formula, deTorque, destino } from '../app/motor/senales.js';
import { SENALES } from '../app/motor/pids.js';

const datos = (n) => JSON.parse(fs.readFileSync(new URL('../app/datos/' + n, import.meta.url)));
await cargar(async (n) => datos(n));

async function conectar(id, op) {
  const sim = new ElmSimulado(new Carro(CARROS[id]), op);
  const elm = new Elm(sim);
  await elm.iniciar();
  elm.pausa = 0; // Aquí se prueba la lógica; el respiro para los clones se prueba en clones.test.mjs
  await elm.conectarCarro();
  return { sim, elm, obd: new Obd(elm) };
}

test('ISO-TP: junta un mensaje largo de dos computadoras mezcladas', () => {
  const t = '7E8101462F190324154\n7E9037F2231\n7E8213142555248\n7E8224530464331\n7E8233233343536';
  const m = armar(tramas(t, 11));
  assert.equal(m.length, 2);
  assert.equal(m[0].completa, true);
  assert.equal(m[0].bytes.length, 20);
  assert.deepEqual(m[1].bytes, [0x7f, 0x22, 0x31]);
});
test('ISO-TP: si se pierde un cuadro, avisa incompleto en vez de inventar datos', () => {
  const m = armar(tramas('7E8101462F190324154\n7E8224530464331', 11));
  assert.equal(m[0].completa, false);
  assert.equal(m[0].bytes.length, 6);
});
test('Errores del ELM327', () => {
  assert.equal(errorDe('SEARCHING...\nUNABLE TO CONNECT'), 'sin-conexion');
  assert.equal(errorDe('NO DATA'), 'sin-datos');
  assert.equal(errorDe('?'), 'no-entiende');
  assert.equal(errorDe('7E8 03 41 05 5A'), null);
});

test('Candado: nada que modifique el carro sale de la app', () => {
  for (const s of [0x08, 0x11, 0x23, 0x27, 0x28, 0x2e, 0x2f, 0x30, 0x31, 0x34, 0x35, 0x36, 0x37, 0x3b, 0x3d, 0x85]) assert.throws(() => revisar([s, 0]), /no lo manda/);
  assert.throws(() => revisar([0x10, 0x02]), /no lo manda/);
  assert.throws(() => revisar([0x04]), /confirmación/);
  assert.throws(() => revisar([0x14, 0xff, 0xff, 0xff]), /confirmación/);
  assert.ok(revisar([0x14, 0xff, 0xff, 0xff], true));
  for (const s of [1, 2, 3, 6, 7, 9, 0x0a, 0x19, 0x22, 0x3e]) assert.ok(revisar([s, 1]));
});

for (const id of Object.keys(CARROS)) test(`Arranque y lectura básica: ${CARROS[id].nombre}`, async () => {
  const { elm, obd } = await conectar(id);
  assert.ok((await elm.voltaje()) > 13);
  const p = await obd.soportados();
  assert.ok(p.has(0x0c) && p.has(0x5e) !== undefined);
  const v = Obd.valores(await obd.leer([0x0c, 0x0d, 0x05, 0x10, 0x06, 0x07, 0x42]));
  assert.ok(v.rpm > 600 && v.rpm < 7000, `rpm ${v.rpm}`);
  assert.ok(v.refrigerante > 50 && v.refrigerante < 100);
  assert.ok(Math.abs(v.volt_ecu - 14.1) < 0.2);
  const c = await obd.codigos();
  assert.deepEqual(c.guardados.map((x) => x.codigo), CARROS[id].codigos);
  assert.equal(await obd.vin(), CARROS[id].vin);
  assert.equal((await obd.monitores()).mil, !!CARROS[id].mil);
});

test('Cuadro congelado, modo 06 y uso de monitores', async () => {
  const { obd } = await conectar('f150');
  await obd.soportados();
  const f = await obd.cuadroCongelado();
  assert.equal(f.codigo, 'P0303');
  assert.ok(f.valores.rpm > 1000);
  const p = await obd.pruebas();
  const c3 = p.find((x) => x.cilindro === 3), c1 = p.find((x) => x.cilindro === 1);
  assert.equal(c3.valor, 94);
  assert.equal(c1.valor, 0);
  const i = await obd.informacion();
  assert.deepEqual(i.cal[0].ids, ['FL3A-14C204-AXC']);
  assert.equal(i.uso[0].veces, 812);
});
test('Modo 06: marca como reprobada la prueba fuera de límites', () => {
  const [x] = leerPruebas([0x21, 0x81, 0x20, 0, 231, 0, 0, 0, 160]);
  assert.equal(x.paso, false);
  assert.match(x.monitor, /Catalizador, banco 1/);
});
test('Borrar códigos solo con permiso y de verdad los borra', async () => {
  const { elm, obd } = await conectar('silverado');
  await assert.rejects(elm.pedir([4]), /confirmación/);
  await obd.borrar();
  assert.equal((await obd.codigos()).guardados.length, 0);
});

const ESPERADOS = { corolla: 9, f150: 10, jetta: 8, silverado: 6, versa: 6, cherokee: 6 };
for (const [id, n] of Object.entries(ESPERADOS)) for (const clon of [false, true]) test(`Módulos: ${CARROS[id].nombre}${clon ? ' con adaptador clon' : ''}`, async () => {
  const { elm, sim } = await conectar(id, { clon, dice: clon ? 'ELM327 v2.1' : 'ELM327 v1.5' });
  const g = leerVin(CARROS[id].vin).grupo;
  const r = await new Modulos(elm, g).escanear({ senales: datos(`senales/${g}.json`) });
  // El clon no puede entrar a subdirecciones (ATCEA): pierde solo esas.
  // La segunda red solo la alcanza un adaptador STN.
  const def = CARROS[id].modulos.filter((m) => !m.red && (!clon || m.sub == null));
  assert.equal(r.length, def.length, r.map((x) => x.nombre).join(', '));
  if (!clon) assert.equal(r.length, n);
  for (const d of def) {
    const x = r.find((y) => y.rx === d.rx && (y.sub ?? null) === (d.sub ?? null));
    assert.ok(x, `falta ${d.cab}`);
    assert.deepEqual(x.codigos.map((c) => c.codigo).sort(), d.dtc.map((c) => c[0]).sort(), `${x.nombre} ${d.cab}`);
  }
  assert.equal(elm.bits, CARROS[id].bits || 11);
  for (const c of sim.enviados) assert.ok(!/^(0?2?2E|27|31|34|11)/.test(c) || /^0[1-9]/.test(c), c);
});
test('Clon: detecta que miente y baja de nivel', async () => {
  const a = await conectar('versa', { clon: true, dice: 'ELM327 v2.1' });
  const c = await a.elm.examinar();
  assert.equal(c.flujo, false);
  assert.equal(c.clon, true);
  assert.equal(c.nivel, 'intermedio');
  const b = await conectar('versa', { stn: true, dice: 'ELM327 v1.4b' });
  assert.equal((await b.elm.examinar()).nivel, 'profesional');
});
test('Identidad de un módulo', async () => {
  const { elm } = await conectar('jetta');
  const m = new Modulos(elm, 'vag');
  const c = await m.presente({ cab: '713', rx: '77D', bits: 11, filtro: ['700', '700'] });
  const i = await m.identidad(c);
  assert.equal(i.find((x) => x.did === 'F187').valor, '5Q0614517BA');
});
test('Un módulo protegido no se borra y lo dice', async () => {
  const { elm } = await conectar('cherokee');
  const m = new Modulos(elm, 'chrysler');
  const r = await m.borrar({ cab: '18DA28F1', rx: '18DAF128' });
  assert.equal(r.ok, false); assert.equal(r.protegido, true);
  assert.equal((await m.borrar({ cab: '18DA40F1', rx: '18DAF140' })).ok, true);
});
test('Carro anterior a CAN: explica por qué no hay más módulos', async () => {
  const { elm } = await conectar('corsa');
  await assert.rejects(new Modulos(elm, 'gm').escanear({}), /protocolo anterior a CAN/);
});
test('Carro apagado: mensaje claro', async () => {
  const c = new Carro(CARROS.versa); c.apagado = true;
  const elm = new Elm(new ElmSimulado(c));
  await elm.iniciar();
  await assert.rejects(elm.conectarCarro(), (e) => e instanceof ErrorElm && e.id === 'sin-conexion');
});
test('Se corta la conexión: todo lo pendiente termina con error', async () => {
  const { elm, sim } = await conectar('versa', { retardo: 5 });
  const a = elm.tarea(() => elm.pedir([1, 0x0c])), b = elm.tarea(() => elm.pedir([1, 0x0d]));
  const espera = Promise.all([assert.rejects(a, { id: 'cerrado' }), assert.rejects(b, { id: 'cerrado' })]);
  sim.alCerrar();
  await espera;
});

test('VIN: marca, año, país', () => {
  const casos = [['2T1BURHE0FC123456', 'toyota', 2015, 'Canadá'], ['1FTEW1EP0GFA12345', 'ford', 2016, 'Estados Unidos'], ['3VWDB7AJ7HM123456', 'vag', 2017, 'México'], ['3GCUKREC0EG123456', 'gm', 2014, 'México'], ['3N1CN7AD0JK123456', 'nissan', 2018, 'México'], ['1C4RJFAG0GC123456', 'chrysler', 2016, 'Estados Unidos'], ['3G1SF21X74S123456', 'gm', 2004, 'México'], ['1HGCM82633A004352', 'honda', 2003, 'Estados Unidos']];
  for (const [v, g, a, p] of casos) { const r = leerVin(v); assert.deepEqual([r.grupo, r.año, r.pais], [g, a, p], v); }
  assert.equal(leerVin('1HGCM82633A004352').digitoOk, true);
  assert.equal(leerVin('ABC'), null);
});

test('Códigos: formatos UDS, KWP y VAG', () => {
  assert.equal(aCodigo(0x04, 0x20), 'P0420'); assert.equal(aCodigo(0xc1, 0x00), 'U0100'); assert.equal(aCodigo(0x91, 0x23), 'B1123'); assert.equal(aCodigo(0x52, 0x01), 'C1201');
  const u = deUds([0x59, 2, 0xff, 0x04, 0x20, 0x00, 0xaf, 0x91, 0x23, 0x13, 0x04, 0x01, 0x00, 0x00, 0x50]);
  assert.equal(u.length, 2); assert.equal(u[0].activo, true); assert.equal(u[0].mil, true); assert.equal(u[1].tipo, 'circuito abierto'); assert.equal(u[1].pendiente, true);
  const k = deKwp([0x58, 2, 0x02, 0x14, 0x60, 0x40, 0xab, 0x20], true);
  assert.equal(k[0].codigo, '00532'); assert.equal(k[1].codigo, 'P0171');
});
test('Textos en español para genéricos y de marca', () => {
  assert.match(explicar('P0420').titulo, /Catalizador/);
  assert.match(explicar('P0303').titulo, /cilindro 3/);
  assert.equal(explicar('P1000', 'ford').generico, false);
  assert.ok(explicar('P1000', 'ford').original);
  assert.ok(buscar('p030').includes('P0301'));
  assert.ok(buscar('termostato').includes('P0128'));
});

test('Señales profundas: bits, signo, escala y dirección', () => {
  assert.equal(valorDe({ b: 0, l: 16, d: 256, a: -40, u: 'celsius' }, [0x78, 0x00]), 80);
  assert.equal(valorDe({ b: 2, l: 1, u: 'offon' }, [0x20]), 'Encendido');
  assert.equal(valorDe({ b: 0, l: 8, s: 1 }, [0xff]), -1);
  assert.equal(valorDe({ b: 0, l: 24, d: 10 }, [0x0e, 0x5a, 0x32]), 94059.4);
  assert.equal(valorDe({ b: 16, l: 8 }, [1, 2]), null);
  assert.deepEqual(destino({ h: 'DA28', r: '28', p: '' }), { cab: '18DA28F1', rx: '18DAF128', sub: null, bits: 29 });
  assert.equal(destino({ h: '750', r: '758', e: '2A' }).sub, 0x2a);
});
test('Señales profundas: descubre las que el carro sí contesta', async () => {
  const { elm } = await conectar('f150');
  await elm.examinar();
  const d = datos('senales/ford.json');
  const s = new Senales(elm, d);
  const i = d.modelos.indexOf('Ford F 150');
  assert.ok(i >= 0);
  const halladas = [];
  await s.descubrir(s.lista(i, 2016, 'modelo'), { hallado: (c, r) => halladas.push(...r.valores) });
  const odo = halladas.find((x) => x.nombre === 'Odómetro');
  assert.equal(odo.valor, 94059.4); assert.equal(odo.unidad, 'km');
});
test('Ecuaciones de Torque sin eval', () => {
  assert.equal(formula('((A*256)+B)/4')([0x1a, 0xf8]), 1726);
  assert.equal(formula('A-40')([90]), 50);
  assert.equal(formula('SIGNED(A)*2')([0xff]), -2);
  assert.equal(formula('{B:3}')([0, 8]), 1);
  assert.equal(formula('10-4-3')([]), 3);
  assert.throws(() => formula('alert(1)'));
  assert.throws(() => formula('A+;B'));
  const l = deTorque('Name,ShortName,ModeAndPID,Equation,Min Value,Max Value,Units,Header\n"Trans Temp, 6R80",TFT,221E1C,((A*256)+B)/16,-40,150,C,7E1\nMalo,X,2E1234,A,0,1,,7E0');
  assert.equal(l.length, 1); assert.equal(l[0].nombre, 'Trans Temp, 6R80'); assert.equal(l[0].cab, '7E1');
});
test('Los mapas de módulos y los datos de cada marca existen y son válidos', () => {
  for (const g of Object.keys(GRUPOS)) {
    assert.ok(MAPA[g], g);
    const d = datos(`senales/${g}.json`);
    for (const c of candidatos(g, d, true)) assert.match(c.cab, /^([0-9A-F]{3}|[0-9A-F]{8})$/, `${g} ${c.cab}`);
    for (const c of d.cmds) { assert.match(c.c, /^(21|22)[0-9A-F]{2,4}$/); assert.match(destino(c).cab, /^([0-9A-F]{3}|[0-9A-F]{8})$/, JSON.stringify([g, c.h, c.p, c.t])); }
  }
  assert.ok(Object.keys(SENALES).length > 90);
});
test('Clon sin filtros CAN: el motor sigue funcionando y no repite comandos que no entiende', async () => {
  const sim = new ElmSimulado(new Carro(CARROS.versa), { clon: true });
  const r = sim.responder.bind(sim); const cuenta = {};
  sim.responder = (c) => { cuenta[c] = (cuenta[c] || 0) + 1; return /^AT(CF|CM)[0-9A-F]{3}/.test(c) ? '?' : r(c); };
  const elm = new Elm(sim);
  await elm.iniciar(); await elm.conectarCarro();
  const obd = new Obd(elm); await obd.soportados();
  for (let i = 0; i < 5; i++) assert.ok(Obd.valores(await obd.leer([0x0c, 0x0d])).rpm > 0);
  assert.ok((cuenta.ATCF7E8 || 0) <= 1, `ATCF7E8 se mandó ${cuenta.ATCF7E8} veces`);
});
test('Respuestas basura o a medias no tumban el motor', async () => {
  const { elm, obd, sim } = await conectar('versa');
  await obd.soportados();
  const r = sim.responder.bind(sim), basura = ['7E8', '\0\0>', '7E804410C1A', 'STOPPED', 'BUFFER FULL', '<RX ERROR', '7E8 ZZ', ''];
  let i = 0;
  sim.responder = (c) => (/^01/.test(c) && i < 24 ? basura[i++ % basura.length] : r(c));
  for (let k = 0; k < 40; k++) { const v = Obd.valores(await obd.leer([0x0c]).catch((e) => { assert.ok(e instanceof ErrorElm); return new Map(); })); if (v.rpm != null) assert.ok(v.rpm < 8000); }
  sim.responder = r;
  await elm.crudo('ATI');
  assert.ok(Obd.valores(await obd.leer([0x0c])).rpm > 0);
});

for (const [id, red] of [['f150', 'ms'], ['silverado', 'sw']]) test(`Adaptador STN: también encuentra la segunda red (${CARROS[id].nombre})`, async () => {
  const { elm, obd } = await conectar(id, { stn: true });
  await obd.soportados();
  const g = leerVin(CARROS[id].vin).grupo, m = new Modulos(elm, g);
  const r = await m.escanear({ senales: datos(`senales/${g}.json`) });
  assert.equal(r.length, CARROS[id].modulos.length, r.map((x) => x.nombre).join(', '));
  const x = r.find((y) => y.red === red && y.codigos.length);
  assert.ok(x);
  assert.equal(elm.redAct || null, null);
  assert.equal((await m.borrar(x)).ok, true);
  // Después de tocar la otra red, los datos del motor vuelven solos.
  assert.ok(Obd.valores(await obd.leer([0x0c])).rpm > 0);
});
test('Datos en vivo durante un escaneo que salta entre 11 y 29 bits', async () => {
  const { elm, obd } = await conectar('cherokee');
  await obd.soportados();
  let vivo = true, n = 0, malos = 0;
  const lector = (async () => { while (vivo) { const v = Obd.valores(await elm.tarea(() => obd.leer([0x0c, 0x0d]), 0)); if (v.rpm > 0) n++; else malos++; } })();
  const r = await new Modulos(elm, 'chrysler').escanear({ senales: datos('senales/chrysler.json') });
  vivo = false; await lector;
  assert.equal(r.length, 6); assert.ok(n > 5); assert.equal(malos, 0);
});
