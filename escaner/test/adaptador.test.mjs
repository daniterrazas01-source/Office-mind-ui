// El adaptador casero: el mismo programa que se graba en el chip, contra la app y contra carros de mentira trama por trama.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Elm } from '../app/motor/elm.js';
import { Obd } from '../app/motor/obd.js';
import { Modulos } from '../app/motor/modulos.js';
import { Senales } from '../app/motor/senales.js';
import { Carro, CARROS } from '../app/motor/simulador.js';
import { cargar } from '../app/motor/dtc.js';
import { leerVin } from '../app/motor/vin.js';
import { Chip } from '../adaptador/prueba/chip.mjs';

const datos = (n) => JSON.parse(fs.readFileSync(new URL('../app/datos/' + n, import.meta.url)));
await cargar(async (n) => datos(n));
const CAN = Object.keys(CARROS).filter((id) => !CARROS[id].viejo);

async function conectar(id, op = {}, cambios = {}) {
  const car = new Carro({ ...CARROS[id], ...cambios }), chip = new Chip(car, op), elm = new Elm(chip);
  await elm.iniciar(); await elm.conectarCarro();
  const obd = new Obd(elm); await obd.soportados();
  return { car, chip, elm, obd };
}

test('Sonda lo reconoce y no lo trata como clon', async () => {
  const { elm, chip } = await conectar('forte');
  assert.match(elm.propio, /^SONDA/); assert.equal(elm.fuerte, true); assert.equal(elm.pausa, 0); assert.equal(elm.juntos, 6);
  const c = await elm.examinar();
  assert.equal(c.nivel, 'profesional'); assert.equal(c.clon, false);
  assert.equal(chip.ruidos, 0, 'mandó algo a la velocidad equivocada');
});

for (const id of CAN) test(`Arranque, lectura y códigos: ${CARROS[id].nombre}`, async () => {
  const { elm, obd, chip } = await conectar(id);
  assert.ok((await elm.voltaje()) > 13);
  const v = Obd.valores(await obd.leer([0x0c, 0x0d, 0x05, 0x10, 0x06, 0x07, 0x42]));
  assert.ok(v.rpm > 600 && v.rpm < 7000, `rpm ${v.rpm}`); assert.ok(v.refrigerante > 50); assert.ok(Math.abs(v.volt_ecu - 14.1) < 0.2);
  assert.deepEqual((await obd.codigos()).guardados.map((x) => x.codigo), CARROS[id].codigos);
  assert.equal(await obd.vin(), CARROS[id].vin);
  assert.equal(chip.ruidos, 0); assert.equal(chip.abandonos, 0, 'dejó a una computadora esperando permiso');
});

for (const id of CAN) test(`Módulos: ${CARROS[id].nombre}`, async () => {
  const { elm, chip } = await conectar(id);
  const g = leerVin(CARROS[id].vin).grupo;
  const r = await new Modulos(elm, g).escanear({ senales: datos(`senales/${g}.json`) });
  // En los GM nuevos el motor contesta por dos caminos (7E0 y 14DA11F1): se muestra una sola vez.
  const def = CARROS[id].modulos.filter((m) => !m.red && m.cab !== '14DA11F1');
  for (const d of def) {
    const x = r.find((y) => (y.rx === d.rx || y.cab === d.cab) && (y.sub ?? null) === (d.sub ?? null));
    assert.ok(x, `falta ${d.cab}`);
    assert.deepEqual(x.codigos.map((c) => c.codigo).sort(), d.dtc.map((c) => c[0]).sort(), `${x.nombre} ${d.cab}`);
  }
  assert.equal(r.length, def.length, r.map((x) => x.nombre).join(', '));
  assert.equal(chip.abandonos, 0);
});

// ── Lo que puede salir mal ────────────────────────────────────────────
/** Sin la app de por medio: manda texto y regresa lo que conteste el chip. */
const solo = async (chip, t) => { let r = ''; chip.alRecibir = (s) => { r += s; }; chip.escribir(t); await null; return r + chip.toma(); };
const di = async (elm, c) => (await elm.crudo(c)).replace(/\n/g, '|');

test('Candado del chip: aunque la app se equivoque, no sale nada que modifique el carro ni que se haga pasar por otra computadora', async () => {
  const { elm, chip } = await conectar('camaro');
  await elm.at('ATSH7E0'); const antes = chip.enviadas.length;
  for (const s of ['08', '11', '23', '27', '28', '2E', '2F', '30', '31', '34', '35', '36', '37', '3B', '3D', '85', '1002', '1003', 'AE', 'FF']) assert.equal(await di(elm, s + (s.length === 2 ? '0101' : '')), '?', s);
  // Direcciones de las computadoras del carro (aceleración, frenos, dirección): ni con una pregunta permitida.
  for (const c of ['000', '0C9', '1E9', '2F9', '3D1', '4C1', '5E8']) { await elm.at('ATSH' + c); assert.equal(await di(elm, '0100'), '?', c); }
  // A mano (ATCAF0) tampoco: ni en una trama, ni escondido en el principio o la continuación de un mensaje largo.
  await elm.at('ATSH7E0'); await elm.at('ATCAF0');
  for (const f of ['0227010000000000', '100A2E1234000000', '2101020304050607', '0431010000000000']) assert.equal(await di(elm, f), '?', f);
  await elm.at('ATCAF1');
  for (const c of ['SDP01,7E0,7E8,0000,2E123401', 'SDP01,0C9,,0000,010C', 'SDP01,7E0,7E8,0000,04', 'SDM7E0,3101FF00', 'SDF7E0,14FFFFFF']) assert.equal(await di(elm, c), 'NO PERMITIDO', c);
  assert.equal(chip.enviadas.length, antes, 'algo salió a la red');
  await elm.at('ATSH7E0'); assert.match(await di(elm, '010C1'), /410C/, 'y sigue sirviendo');
});

test('Texto basura: ni se traba ni manda nada prohibido', async () => {
  const chip = new Chip(new Carro(CARROS.camaro)), permitido = /^(101|24.|25.|6..|7..)$|^1[48]DA..F[0-9A-F]$|^18DB..F[0-9A-F]$|^1[78]FC....$|^1DD0....$/;
  const LECTURA = new Set([1, 2, 3, 4, 5, 6, 7, 9, 0x0a, 0x10, 0x12, 0x13, 0x14, 0x17, 0x18, 0x19, 0x1a, 0x20, 0x21, 0x22, 0x2a, 0x2c, 0x3e, 0xa9, 0xaa]);
  let s = 12345; const al = (n) => { s = (s * 1103515245 + 12345) & 0x7fffffff; return (s >> 8) % n; };
  const trozos = ['AT', 'SP', 'SH', '7E0', '0', '1', '6', '7', 'CAF', 'CEA', 'FCSH', 'FCSD', 'FCSM1', 'CRA', 'CF', 'CM', 'X', 'ST', 'SD', 'P', 'M', 'R', 'O', 'F', ',', '01', '0C', '22', '2E', '31', '27', '10', '3E', 'FF', 'Z', ' ', '\r', '\r', '\r', '\n', '\0', 'ñ', '18DA10F1', 'MA', 'T', 'A', 'N1'];
  for (let i = 0; i < 6000; i++) {
    let t = ''; for (let k = 1 + al(7); k; k--) t += trozos[al(trozos.length)];
    chip.escribir(t + (al(3) ? '\r' : '')); chip.toma();
    if (al(4) === 0) chip.delCarro(['7E8', '7E9', '18DAF110', '5E8', '641', '123'][al(6)], Array.from({ length: al(9) }, () => al(256)));
    chip.avanza(al(40)); if (al(50) === 0) { chip.escribir(' '); chip.escribir('ATZ\r'); }
  }
  for (const { id, d } of chip.enviadas) {
    assert.match(id, permitido, id);
    const ok = [0, 1].some((i) => { const k = d[i] >> 4; return k === 3 || k === 2 || (k === 0 && ((d[i] & 15) === 0 || LECTURA.has(d[i + 1]))) || (k === 1 && LECTURA.has(d[i + 2])); });
    assert.ok(ok, `${id} ${d.map((x) => x.toString(16)).join(' ')}`);
  }
  assert.ok(chip.enviadas.length > 150, `solo salieron ${chip.enviadas.length}`);
  await solo(chip, ' '); await solo(chip, 'ATZ\r'); assert.match(await solo(chip, 'ATI\r'), /ELM327 v1\.5/, 'quedó trabado');
});

test('Velocidad de la red: la averigua oyendo, sin hacer ruido; y si el carro está callado, preguntando', async () => {
  const lento = await conectar('forte', { kbps: 250 });
  assert.equal(lento.elm.proto, 8); assert.equal(lento.chip.ruidos, 0, 'le habló a la velocidad equivocada');
  const callado = await conectar('forte', { callada: true });
  assert.equal(callado.elm.proto, 6); assert.equal(callado.chip.ruidos, 0);
  // Aunque la app insista en una velocidad que no es, primero oye y se niega.
  assert.ok(await lento.elm.at('ATSP6')); assert.equal(await di(lento.elm, '0100'), 'CAN ERROR'); assert.equal(lento.chip.ruidos, 0);
});
test('Carro apagado: avisa que no hay carro en vez de quedarse esperando', async () => {
  const car = new Carro(CARROS.forte); car.apagado = true;
  const chip = new Chip(car), elm = new Elm(chip); await elm.iniciar();
  await assert.rejects(elm.conectarCarro(), (e) => e.id === 'sin-conexion');
  car.apagado = false; await elm.conectarCarro(); assert.equal(elm.proto, 6);
});
test('Mensajes largos: respeta lo que la computadora pide entre pedazo y pedazo, y espera a la que pide tiempo', async () => {
  const car = new Carro(CARROS.camaro); Object.assign(car.modulos[0], { bloque: 1, separa: 20, paquetes: true, rx5: '5E8', tardado: { ms: 900 } });
  const chip = new Chip(car), elm = new Elm(chip); await elm.iniciar(); await elm.conectarCarro();
  car.modulos[0].tardado.ya = false; // la siguiente la contesta con "dame tiempo" y luego la respuesta
  const m = await elm.pedir([0x2c, 0xfe, 0, 0x0c, 0, 0x0d, 0, 0x0e, 0, 0x11], { cab: '7E0', rx: '7E8', ms: 200 });
  assert.deepEqual(m[0].bytes, [0x6c, 0xfe]);
  const cf = chip.enviadas.filter((x) => x.id === '7E0' && x.d[0] >> 4 === 2); assert.equal(cf.length, 1); assert.deepEqual(cf[0].d.slice(0, 5), [0x21, 0, 0x0e, 0, 0x11]);
});
test('Una tecla interrumpe y el chip queda listo para lo que sigue', async () => {
  const { chip, elm } = await conectar('forte'); await elm.at('ATSH7A5');
  const b = [...'0100\r'].map((c) => c.charCodeAt(0)); new Uint8Array(chip.x.memory.buffer, chip.x.mem(), 5).set(b); chip.x.texto(5, chip.us); chip.toma();
  assert.match(await solo(chip, ' '), /STOPPED/); assert.match(await solo(chip, 'ATI\r'), /ELM327/);
});
test('Autoprueba: dice en palabras si le llega corriente y si oye al carro', async () => {
  const { elm } = await conectar('silverado'); const r = await di(elm, 'SDT');
  assert.match(r, /BATERIA 14\.\d\|CAN 500: \d\d mensajes\|CAN 250: 0 mensajes, hay ruido\|LECTOR SI\|NITRO 0/);
  assert.match(await di(elm, '010C1'), /410C/, 'después de la autoprueba sigue leyendo');
});
