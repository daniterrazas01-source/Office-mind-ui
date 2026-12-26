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
