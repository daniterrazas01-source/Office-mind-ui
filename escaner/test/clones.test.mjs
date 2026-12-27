// Las mañas de los clones reales. Salieron de un Kia Forte 2018 con un ELM327 mini, donde la revisión
// terminaba pero los datos en vivo no se sostenían.
import { describe, test as prueba } from 'node:test';
import assert from 'node:assert/strict';
import { Elm } from '../app/motor/elm.js';
import { Obd } from '../app/motor/obd.js';
import { ElmSimulado, Carro, CARROS } from '../app/motor/simulador.js';
import { Modulos } from '../app/motor/modulos.js';
import fs from 'node:fs';

// Casi todo es esperar relojes de verdad: van todas al mismo tiempo.
const test = (n, f) => prueba(n, { concurrency: true }, f);
describe('Clones', { concurrency: true }, () => {

const VIVOS = [0x0c, 0x0d, 0x05, 0x42, 0x04, 0x11, 0x2f, 0x10, 0x0f, 0x0b];
async function conectar(op, id = 'forte') {
  const sim = new ElmSimulado(new Carro(CARROS[id]), { clon: true, dice: 'ELM327 v2.1', ...op });
  const elm = new Elm(sim);
  await elm.iniciar(); await elm.conectarCarro();
  const obd = new Obd(elm);
  await obd.soportados();
  return { sim, elm, obd };
}
const bien = (v) => v.rpm > 600 && v.rpm < 7000 && v.refrigerante > 50 && v.volt_ecu > 13;

test('Dos computadoras contestando a la vez no lo ahogan', async () => {
  const { obd } = await conectar({ ahoga: 60000 });
  const t = Date.now();
  for (let i = 0; i < 20; i++) assert.ok(bien(Obd.valores(await obd.leer(VIVOS))));
  assert.ok(Date.now() - t < 6000);
});
test('Aguanta datos en vivo seguidos: le da respiro al clon', async () => {
  const { sim, obd } = await conectar({ aguante: 12 });
  for (let i = 0; i < 25; i++) assert.ok(bien(Obd.valores(await obd.leer(VIVOS))));
  assert.ok(!sim.cerrado, 'el clon tiró el Bluetooth');
});
test('Si se reinicia solo, la app lo vuelve a configurar', async () => {
  const { obd } = await conectar({ reinicia: 9 });
  let ok = 0;
  for (let i = 0; i < 30; i++) if (bien(Obd.valores(await obd.leer(VIVOS).catch(() => new Map())))) ok++;
  assert.ok(ok >= 25, `solo ${ok} de 30 vueltas buenas`);
});
test('Si una respuesta llega tarde, no se cruza con la siguiente', async () => {
  const { sim, elm, obd } = await conectar({});
  const r = sim.escribir.bind(sim); let una = true;
  sim.escribir = (t) => { if (una && /^010C/.test(t)) { una = false; setTimeout(() => sim.alRecibir('7E804410C0FA0\r\r>'), 260); return; } r(t); };
  await assert.rejects(elm.crudo('010C1', 200), { id: 'tiempo' });
  assert.match(await elm.crudo('ATI'), /ELM327/);
  assert.match(await elm.crudo('ATRV'), /V/);
  assert.ok(bien(Obd.valores(await obd.leer(VIVOS))));
});
test('Si deja de contestar del todo, cierra el enlace para reconectar en vez de quedarse esperando', async () => {
  const { sim, elm } = await conectar({});
  sim.escribir = () => {};
  let cerro = false; elm.alCerrar = () => { cerro = true; };
  await assert.rejects(elm.crudo('ATRV', 100), { id: 'tiempo' });
  await assert.rejects(elm.crudo('ATRV', 100), { id: 'cerrado' });
  assert.ok(cerro);
});
test('Examinar el adaptador no lo deja atorado en subdirecciones', async () => {
  const { elm, obd } = await conectar({ clon: false, ceaPegado: true });
  await elm.tarea(() => elm.examinar());
  assert.equal(elm.cap.cea, false);
  assert.ok(bien(Obd.valores(await obd.leer(VIVOS))));
});

// ── El caso real: "OK" a los filtros y después sordo (registro del Kia Forte, versión 1.2) ──
const kia = JSON.parse(fs.readFileSync(new URL('../app/datos/senales/hyundai.json', import.meta.url)));
const REAL = { clon: false, dice: 'ELM327 v2.1', sordo: true };

test('Clon sordo: lee datos en vivo y nunca le manda el filtro que lo ensordece', async () => {
  const { sim, elm, obd } = await conectar(REAL);
  assert.ok(obd.pids.size > 20, `solo ${obd.pids.size} datos`);
  assert.ok(bien(Obd.valores(await obd.leer(VIVOS))));
  assert.deepEqual((await obd.codigos()).guardados, []);
  assert.equal(await obd.vin(), CARROS.forte.vin);
  assert.equal(elm.bitacora.filter((b) => /^ATC[FM][0-9A-F]{3}/.test(b.cmd)).length, 0);

});
test('Clon sordo que sí conoce ATCRA: encuentra todos los módulos y el motor sigue vivo', async () => {
  const { elm, obd } = await conectar(REAL);
  elm.pausa = 0;
  const m = new Modulos(elm, 'hyundai');
  const r = await m.escanear({ senales: kia });
  assert.equal(r.length, CARROS.forte.modulos.length, r.map((x) => x.nombre).join(', '));
  assert.deepEqual(r.find((x) => x.cab === '7D1').codigos.map((c) => c.codigo), ['C1201']);
  assert.ok(bien(Obd.valores(await obd.leer(VIVOS))));
  assert.equal(elm.perfil.filtro, 'cra');
});
test('Clon sordo que tampoco conoce ATCRA: da motor y transmisión, y sabe que no pudo oír lo demás', async () => {
  const { elm, obd } = await conectar({ ...REAL, sinCra: true });
  elm.pausa = 0;
  const m = new Modulos(elm, 'hyundai');
  const r = await m.escanear({ senales: kia });
  assert.deepEqual(r.map((x) => x.cab), ['7E0', '7E1']);
  assert.ok(m.sordos > 5);
  assert.ok(bien(Obd.valores(await obd.leer(VIVOS))));
});
test('Lo que lo traba una vez no se vuelve a intentar', async () => {
  let perfil = {};
  const car = new Carro(CARROS.forte);
  const nuevo = async () => { const sim = new ElmSimulado(car, { dice: 'ELM327 v1.5', sordo: true, traba: 1 }); const elm = new Elm(sim); elm.perfil = { ...perfil }; elm.alPerfil = (p) => { perfil = { ...p }; }; await elm.iniciar(); await elm.conectarCarro(); return elm; };
  const a = await nuevo();
  await assert.rejects(a.examinar(), { id: 'cerrado' });
  assert.equal(perfil.cfcm, false);
  const b = await nuevo();
  await b.examinar();
  assert.equal(b.perfil.filtro, 'cra');
  assert.equal(b.bitacora.filter((x) => /^ATCM/.test(x.cmd)).length, 0);
});
test('Si queda sordo sin remedio lo dice, en vez de decir que no hay fallas', async () => {
  const sim = new ElmSimulado(new Carro(CARROS.forte), { dice: 'ELM327 v2.1' });
  const r = sim.responder.bind(sim); let n = 0;
  sim.responder = (c) => (c === '0100' && ++n > 1 ? 'NO DATA' : r(c));
  const elm = new Elm(sim); await elm.iniciar();
  await assert.rejects(elm.conectarCarro(), { id: 'sordo' });
});

// ── Segundo registro del Kia Forte (versión 1.3): ya oye, pero con 3 datos juntos se queda mudo ──
const REAL2 = { clon: false, dice: 'ELM327 v2.1', sordo: true, craNulo: true, mudo4: 'digito' };
const TODOS = [0x0c, 0x0d, 0x05, 0x04, 0x11, 0x0b, 0x0f, 0x0e, 0x06, 0x07, 0x2f, 0x33, 0x46, 0x42, 0x10, 0x43, 0x5c, 0x5e];

test('Clon que se queda mudo con 3 datos juntos: en vivo completo y sin una sola pregunta tragada', async () => {
  const { sim, obd } = await conectar(REAL2);
  const t = Date.now();
  for (let i = 0; i < 6; i++) { const m = await obd.leer(TODOS); assert.equal(m.size, TODOS.length); assert.ok(bien(Obd.valores(m))); }
  assert.equal(sim.tragadas || 0, 0);
  assert.ok(Date.now() - t < 4000, `tardó ${Date.now() - t} ms`);
});
test('Uno que presume ser 1.5 y tiene la misma maña: la descubre una vez al conectar y no la repite', async () => {
  const { sim, elm, obd } = await conectar({ ...REAL2, dice: 'ELM327 v1.5' });
  assert.equal(sim.tragadas, 1);
  assert.equal(elm.perfil.trio, false);
  for (let i = 0; i < 4; i++) assert.equal((await obd.leer(TODOS)).size, TODOS.length);
  assert.equal(sim.tragadas, 1);
});
test('Un dato que lo deja mudo se aparta y los demás siguen', async () => {
  const { sim, obd } = await conectar({ ...REAL2, mudoPid: 0x2f });
  for (let i = 0; i < 6; i++) await obd.leer(TODOS);
  const antes = sim.tragadas;
  for (let i = 0; i < 4; i++) { const m = await obd.leer(TODOS); assert.equal(m.size, TODOS.length - 1); }
  assert.equal(sim.tragadas, antes);
  assert.ok(antes <= 4, `se tragó ${antes}`);
});
const escanea = async (elm) => { elm.pausa = 0; const m = new Modulos(elm, 'hyundai'); return { m, r: await m.escanear({ senales: kia }) }; };
test('Clon del Kia: sin forma normal de filtrar, da motor y transmisión y cuenta lo que no pudo oír', async () => {
  const { elm, obd } = await conectar(REAL2);
  const { m, r } = await escanea(elm);
  assert.deepEqual(r.map((x) => x.cab), ['7E0', '7E1']);
  assert.ok(m.sordos > 5);
  assert.equal(elm.cap.nivel, 'basico');
  assert.ok(bien(Obd.valores(await obd.leer(VIVOS))));
});
for (const [maña, modo] of [['libre', 'libre'], ['craSuma', 'suma']]) test(`Clon del Kia que en realidad sí los oye (${maña}): los encuentra sin arriesgar nada`, async () => {
  const { sim, elm, obd } = await conectar({ ...REAL2, craNulo: false, sinCra: false, [maña]: true });
  const { m, r } = await escanea(elm);
  assert.equal(elm.perfil.filtro, modo);
  assert.equal(r.length, CARROS.forte.modulos.length, r.map((x) => x.nombre).join(', '));
  assert.equal(m.sordos, 0);
  assert.deepEqual(r.find((x) => x.cab === '7D1').codigos.map((c) => c.codigo), ['C1201']);
  assert.ok(bien(Obd.valores(await obd.leer(VIVOS))));
  assert.equal(sim.tragadas || 0, 0);
});
test('Otras formas, a petición: encuentra la que funciona y el siguiente escaneo ya los ve a todos', async () => {
  const { elm, obd } = await conectar({ ...REAL2, cfSolo: true });
  const { m } = await escanea(elm);
  assert.ok(m.sordos > 5);
  const o = await m.otrasFormas();
  assert.equal(o.encontrada, true); assert.equal(elm.perfil.filtro, 'cf');
  const { r } = await escanea(elm);
  assert.equal(r.length, CARROS.forte.modulos.length);
  assert.ok(bien(Obd.valores(await obd.leer(VIVOS))));
});
test('Otras formas, si ninguna sirve: lo dice, no las repite y el motor sigue vivo', async () => {
  const { elm, obd } = await conectar(REAL2);
  const { m } = await escanea(elm);
  const a = await m.otrasFormas();
  assert.equal(a.encontrada, false);
  const n = elm.bitacora.length;
  await m.otrasFormas();
  assert.ok(elm.bitacora.length - n < 5);
  assert.ok(bien(Obd.valores(await obd.leer(VIVOS))));
});
test('Si se traga todas las preguntas de 4 bytes, los módulos se leen igual y ninguna se repite', async () => {
  const { sim, elm } = await conectar({ ...REAL2, craNulo: false, sinCra: false, craSuma: true, mudo4: 'siempre' }, 'versa');
  elm.pausa = 0;
  const m = new Modulos(elm, 'nissan');
  const r = await m.escanear({});
  assert.equal(r.length, CARROS.versa.modulos.length);
  assert.ok(sim.tragadas <= 2, `se tragó ${sim.tragadas}`);
});

// ── Que un tropiezo no lo deje lento para siempre ──
test('Un tropiezo suelto del Bluetooth no enseña nada: sigue pidiendo los datos de dos en dos', async () => {
  const { sim, elm, obd } = await conectar(REAL2);
  await obd.leer([0x0c, 0x0d]);
  const r = sim.escribir.bind(sim); let faltan = 1;
  sim.escribir = (t) => { if (faltan && /^010D0C/.test(t)) { faltan--; return; } r(t); };
  await obd.leer([0x0c, 0x0d]);
  assert.equal(obd.sueltos.size, 0); assert.notEqual(elm.perfil.par, false);
  assert.equal((await obd.leer([0x0c, 0x0d])).size, 2);
  assert.ok(sim.enviados.at(-1).startsWith('010D0C'));
});
test('Pero si a esa pregunta le falla tres veces seguidas, sí se aparta', async () => {
  const { sim, obd } = await conectar(REAL2);
  await obd.leer([0x0c, 0x0d]);
  const r = sim.escribir.bind(sim);
  sim.escribir = (t) => { if (/^010D0C/.test(t)) return; r(t); };
  for (let i = 0; i < 3; i++) await obd.leer([0x0c, 0x0d]);
  assert.deepEqual([...obd.sueltos].sort(), [0x0c, 0x0d]);
  assert.equal((await obd.leer([0x0c, 0x0d])).size, 2);
});
test('Un "no" de una prueba inofensiva se repite una vez en otra conexión; el segundo ya es definitivo', async () => {
  const otra = async (perfil) => { const elm = new Elm(new ElmSimulado(new Carro(CARROS.forte), { dice: 'ELM327 v2.1' })); elm.perfil = { ...perfil }; await elm.iniciar(); await elm.conectarCarro(); return elm.perfil; };
  assert.equal((await otra({ contar: false, espera: false })).contar, true);
  assert.equal((await otra({ contar: false, 'otra.contar': true })).contar, false);
});
test('Si se traba al hablarle a una sola computadora, a la siguiente ya no se le manda y sí conecta', async () => {
  let perfil = {};
  const con = async () => { const sim = new ElmSimulado(new Carro(CARROS.forte), { dice: 'ELM327 v2.1', trabaCon: 'ATSH7E0' }), elm = new Elm(sim); elm.perfil = { ...perfil }; elm.alPerfil = (p) => { perfil = { ...p }; }; await elm.iniciar(); await elm.conectarCarro(); const obd = new Obd(elm); await obd.soportados(); return { elm, obd }; };
  await assert.rejects(con(), { id: 'cerrado' });
  const { elm, obd } = await con();
  assert.equal(elm.directo, false); assert.ok(bien(Obd.valores(await obd.leer(VIVOS))));
});
test('Conocer al escáner justo después de hablarle a un módulo que no existe no lo califica mal', async () => {
  const { elm } = await conectar({ clon: false, dice: 'ELM327 v1.5' }); elm.pausa = 0;
  await elm.pedir('22F190', { cab: '7E7', rx: '7EF', ms: 60 }).catch(() => {});
  const c = await elm.examinar();
  assert.deepEqual(c.lista.filter((x) => !x.ok).map((x) => x.nombre), []); assert.equal(c.nivel, 'completo');
});
test('Saber si trae la red vieja de GM y Ford no lo deja sordo', async () => {
  const { elm, obd } = await conectar(REAL2);
  const r = await elm.probarJ1850();
  assert.deepEqual(Object.keys(r), ['vpw', 'pwm']); assert.equal(elm.proto, 6);
  assert.ok(bien(Obd.valores(await obd.leer(VIVOS))));
});
test('Empieza por el protocolo que ya funcionó, y si el carro es otro lo busca', async () => {
  const con = async (previo) => { const elm = new Elm(new ElmSimulado(new Carro(CARROS.forte), { dice: 'ELM327 v2.1' })); await elm.iniciar(); await elm.conectarCarro(() => {}, previo); return elm; };
  const a = await con(6); assert.equal(a.proto, 6); assert.ok(!a.bitacora.some((b) => b.cmd === 'ATSP0'));
  assert.equal((await con(7)).proto, 6); assert.equal((await con(null)).proto, 6);
});
test('A un clon "v2" que miente nunca se le manda solo el filtro que lo traba; al que es sincero sí', async () => {
  const a = await conectar(REAL2); a.elm.pausa = 0; await a.elm.examinar();
  assert.equal(a.elm.bitacora.filter((b) => /^ATC[FM][0-9A-F]{3}/.test(b.cmd)).length, 0);
  const b = await conectar({ clon: true }); b.elm.pausa = 0; await b.elm.examinar();
  assert.equal(b.elm.perfil.filtro, 'cfcm');
});
});
