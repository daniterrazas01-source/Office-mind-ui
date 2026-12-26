// Las mañas de los clones reales. Salieron de un Kia Forte 2018 con un ELM327 mini, donde la revisión
// terminaba pero los datos en vivo no se sostenían.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Elm } from '../app/motor/elm.js';
import { Obd } from '../app/motor/obd.js';
import { ElmSimulado, Carro, CARROS } from '../app/motor/simulador.js';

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
import { Modulos } from '../app/motor/modulos.js';
import fs from 'node:fs';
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
