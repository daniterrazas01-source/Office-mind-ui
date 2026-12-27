// El datalog: que los números sean los del carro, con su hora exacta, y que aguante lo que pasa en una pista.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Elm } from '../app/motor/elm.js';
import { Obd } from '../app/motor/obd.js';
import { Carro, CARROS, ElmSimulado } from '../app/motor/simulador.js';
import { Datalog, canalPid, canalMarca, canalSensor, canalNitro, SENSORES, valorSensor, voltsDe } from '../app/motor/datalog.js';
import { Registro, aTexto, EJES } from '../app/motor/registro.js';
import { Chip } from '../adaptador/prueba/chip.mjs';

const datos = (n) => JSON.parse(fs.readFileSync(new URL('../app/datos/' + n, import.meta.url)));
const gm = datos('senales/gm.json');
const crudo = (v) => v / (0.000125 * 25 / 15);
const cmd = (c, b = 0, l = 16) => ({ h: '7E0', r: '7E8', c, s: [{ n: 0, b, l }] }), NOM = { nombres: [['Prueba', 'Test']] };
const b16 = (n) => [(n >> 8) & 255, n & 255];

async function pista(id = 'camaro', { op = {}, dids = {}, motor = {}, ...resto } = {}) {
  const car = new Carro(CARROS[id]); Object.assign(car.modulos[0], { paquetes: id === 'camaro' || id === 'silverado', rx5: '5E8' }, motor); car.modulos[0].dids = { ...car.modulos[0].dids, ...dids };
  const chip = new Chip(car, op), elm = new Elm(chip); await elm.iniciar(); await elm.conectarCarro();
  const obd = new Obd(elm); await obd.soportados(); const avisos = [];
  const dl = new Datalog(elm, obd, { gm: ['camaro', 'silverado', 'tahoe'].includes(id), alAvisar: (t) => avisos.push(t), ...resto });
  return { car, chip, elm, obd, dl, avisos };
}
const TODOS = ['rpm', 'map', 'avance', 'tps', 'velocidad', 'maf', 'carga', 'lambda_ped', 'ajc1', 'ajl1', 'refrigerante', 'iat', 'volt_ecu', 'pedal_d', 'carga_abs', 'nivel', 'ambiente', 'aceite', 'purga', 'baro'];

test('GM: la computadora manda los paquetes sola, a la hora exacta, y le gana al ritmo de los registros del VCM Scanner', async () => {
  // Este dato es el reloj del carro: así se comprueba que cada lectura quede con la hora en que de veras se midió.
  let chip0; const x = await pista('camaro', { dids: { 4444: () => b16(Math.round(chip0.reloj.t / 1000) & 0xffff) }, op: { sensores: (c, t) => crudo(c ? 2 : 0.5 + (4 * (900 - t)) / 1600) } }); chip0 = x.chip;
  const reg = await x.dl.correr([...TODOS.map((p) => canalPid(p)), canalMarca('knock', gm, gm.cmds.find((c) => c.h === '7E0' && c.c === '2211A6')), canalMarca('reloj', NOM, cmd('224444')), canalSensor(0, SENSORES.botella), canalSensor(1, SENSORES.aem), canalNitro()]);
  const cero = x.chip.reloj.t / 1000; await x.chip.corre(10000); await x.dl.alto();
  assert.ok(x.dl.plan.paquetes >= 4 && x.dl.plan.paquetes <= 8);
  for (const id of ['rpm', 'map', 'avance', 'tps', 'knock', 'maf', 'reloj']) assert.ok(reg.ritmo(id) > 35, `${id} ${reg.ritmo(id)}`);
  for (const id of ['entrada1', 'entrada2']) assert.ok(reg.ritmo(id) > 95, `${id} ${reg.ritmo(id)}`);
  const i = reg.lugar.get('reloj'), dif = reg.t[i].map((t, k) => t * 1000 - ((reg.v[i][k] - (Math.round(cero) & 0xffff) + 65536) % 65536)), c = dif[0];
  assert.ok(dif.every((d) => Math.abs(d - c) < 2.5), `la hora se mueve hasta ${Math.max(...dif.map((d) => Math.abs(d - c)))} ms`);
  assert.ok(Math.abs(reg.en('entrada2', 5) - (7.3125 + 2.375 * 2)) < 0.02);
  assert.ok(Math.abs(reg.en('refrigerante', 5) - 92) < 3); assert.equal(x.dl.salud.malas, 0); assert.equal(x.chip.ruidos, 0);
  // Al terminar deja de mandar, y Sonda sigue como si nada.
  x.chip.avanza(30); assert.equal(x.chip.ecus[0].horario.length, 0, 'la computadora se quedó mandando');
  assert.ok(Obd.valores(await x.obd.leer([0x0c])).rpm > 500);
});

test('GM: un dato que trae más bytes de los que dice la lista no recorre a los demás, y el que no existe no estorba', async () => {
  const x = await pista('camaro', { dids: { 5001: () => [7, 99, 98], 5002: () => b16(1234), 5003: () => [55] } });
  const reg = await x.dl.correr([canalMarca('largo', NOM, cmd('225001', 0, 8)), canalMarca('dos', NOM, cmd('225002')), canalMarca('nada', NOM, cmd('225009', 0, 8)), canalMarca('uno', NOM, cmd('225003', 0, 8)), canalPid('rpm')]);
  await x.chip.corre(2000); await x.dl.alto();
  assert.equal(reg.en('largo', 1), 7); assert.equal(reg.en('dos', 1), 1234); assert.equal(reg.en('uno', 1), 55); assert.ok(reg.en('rpm', 1) > 500);
  assert.equal(reg.tiene('nada'), false); assert.ok(x.avisos.some((a) => /no lo contesta/.test(a)), x.avisos.join());
});

test('GM: si la computadora se apaga y prende a media corrida, los paquetes se arman otra vez solos', async () => {
  const x = await pista(); const reg = await x.dl.correr([canalPid('rpm'), canalPid('map')]); await x.chip.corre(3000);
  x.car.apagado = true; x.chip.ecus[0].paquetes.clear(); x.chip.ecus[0].horario = []; await x.chip.corre(4000);
  x.car.apagado = false; await x.chip.corre(4000); await x.dl.alto();
  const t = reg.t[reg.lugar.get('rpm')], hueco = Math.max(...t.slice(1).map((y, k) => y - t[k]));
  assert.ok(hueco > 3.9 && hueco < 6.5, `hueco de ${hueco} s`); assert.ok(t.at(-1) > 10.8);
  assert.equal(reg.en('rpm', 5), null, 'inventó datos mientras estaba apagada');
});

test('GM sin modo rápido: pregunta de seis en seis y no se queja', async () => {
  const x = await pista('camaro', { motor: { paquetes: false } });
  const reg = await x.dl.correr([...TODOS.map((p) => canalPid(p)), canalMarca('knock', gm, gm.cmds.find((c) => c.h === '7E0' && c.c === '2211A6'))]); await x.chip.corre(5000); await x.dl.alto();
  assert.equal(x.dl.plan.paquetes, 0); for (const id of ['rpm', 'map', 'avance', 'knock']) assert.ok(reg.ritmo(id) > 25, `${id} ${reg.ritmo(id)}`);
  assert.ok(reg.ritmo('refrigerante') > 0.7 && reg.ritmo('refrigerante') < 1.3, `refrigerante ${reg.ritmo('refrigerante')} ${x.dl.plan.plazas.map((p) => p.cada)}`);
});

test('Otras marcas: junta los datos propios que la computadora acepte juntos, y si no acepta va de uno en uno', async () => {
  for (const junta of [true, false]) {
    const car = { dids: { A001: () => b16(1000), A002: () => [20], A003: () => [3, 3, 3, 3], A004: () => b16(4000) } };
    const x = await pista('f150', car), ecu = x.chip.ecus[0], uds = x.car.uds.bind(x.car);
    if (junta) x.car.uds = (m, b) => { if (b[0] !== 0x22 || b.length < 5) return uds(m, b); const r = []; for (let i = 1; i < b.length; i += 2) { const y = uds(m, [0x22, b[i], b[i + 1]]); if (y[0] === 0x7f) return y; r.push(...y.slice(1)); } return [0x62, ...r]; };
    else x.car.uds = (m, b) => (b[0] === 0x22 && b.length !== 3 ? [0x7f, 0x22, 0x13] : uds(m, b));
    const reg = await x.dl.correr([canalPid('rpm'), canalMarca('a', NOM, cmd('22A001')), canalMarca('b', NOM, cmd('22A002', 0, 8)), canalMarca('c', NOM, cmd('22A003', 24, 8)), canalMarca('d', NOM, cmd('22A004'))]);
    await x.chip.corre(3000); await x.dl.alto();
    assert.equal(x.dl.plan.plazas.filter((p) => p.q[0] === 0x22).length, junta ? 2 : 4); assert.ok(ecu);
    assert.deepEqual(['a', 'b', 'c', 'd'].map((k) => reg.en(k, 2)), [1000, 20, 3, 4000]);
  }
});

test('Bluetooth lento o con basura: cuenta lo perdido y nunca guarda un número inventado', async () => {
  const x = await pista('camaro', { dids: { 5002: () => b16(1234) } }), reg = await x.dl.correr([canalMarca('fijo', NOM, cmd('225002')), canalPid('rpm')]);
  for (let i = 0; i < 40; i++) { x.chip.avanza(50); let s = x.chip.toma(); if (i % 4 === 1) s = s.slice(0, 20) + s.slice(23); if (i % 4 === 2) s = s.replace(/4/, '7'); x.chip.alRecibir(s); }
  x.chip.llena = true; await x.chip.corre(500); x.chip.llena = false; await x.chip.corre(1500); await x.dl.alto();
  assert.ok(x.dl.salud.malas >= 10, `malas ${x.dl.salud.malas}`); assert.ok(x.dl.salud.perdidas > 10, `perdidas ${x.dl.salud.perdidas}`);
  assert.ok(reg.v[0].every((v) => v === 1234)); assert.ok(reg.v[1].every((v) => v > 500 && v < 7000));
});

test('Una corrida de media hora: el reloj del chip da la vuelta y los segundos siguen derechos', async () => {
  const x = await pista('forte', { op: { tramas: [] } }), reg = await x.dl.correr([canalPid('refrigerante', 5000)]);
  for (let i = 0; i < 35; i++) await x.chip.corre(60000, 5000); await x.dl.alto();
  assert.ok(Math.abs(reg.dura - 2095) < 10, `${reg.dura}`); const t = reg.t[0]; assert.ok(t.every((v, i) => !i || (v - t[i - 1] > 4 && v - t[i - 1] < 6)));
});

test('Si se corta el Bluetooth a media corrida, lo grabado se conserva', async () => {
  let cerro = 0; const x = await pista('forte', { alCerrar: () => cerro++ }), reg = await x.dl.correr([canalPid('rpm'), canalPid('map')]); await x.chip.corre(2000);
  x.elm.cerrar(); await x.dl.alto(); assert.equal(cerro, 1); assert.equal(x.dl.corriendo, false); assert.ok(reg.t[0].length > 100);
});

test('Con el escáner azul también graba, más lento, y avisa que los sensores externos necesitan el adaptador propio', async () => {
  const elm = new Elm(new ElmSimulado(new Carro(CARROS.forte), { clon: true, dice: 'ELM327 v2.1', retardo: 4 })); await elm.iniciar(); elm.pausa = 0; await elm.conectarCarro();
  const obd = new Obd(elm); await obd.soportados(); const avisos = [], dl = new Datalog(elm, obd, { alAvisar: (t) => avisos.push(t) });
  const reg = await dl.correr([canalPid('rpm'), canalPid('map'), canalPid('tps'), canalSensor(0, SENSORES.botella), canalNitro()]);
  await new Promise((r) => setTimeout(r, 600)); await dl.alto();
  assert.equal(avisos.length, 2); assert.deepEqual(reg.canales.map((c) => c.id), ['rpm', 'map', 'tps']); for (const c of reg.canales) assert.ok(reg.tiene(c.id), c.id);
});

test('Sensores: conectados dan su valor; desconectados o en corto, nada', () => {
  const s = SENSORES.botella, v = (x) => valorSensor(s, voltsDe(crudo(x)));
  assert.ok(Math.abs(v(0.5)) < 0.5); assert.ok(Math.abs(v(2.5) - 800) < 0.5); assert.ok(Math.abs(v(4.5) - 1600) < 0.5); assert.equal(v(0), null); assert.equal(v(5), null);
  assert.ok(Math.abs(valorSensor(SENSORES.aem, 3.09) - 14.65) < 0.01); assert.ok(Math.abs(voltsDe(crudo(2), 1.01) - 2.02) < 1e-6);
});

// ── Lo que hace el tuner con el registro ──────────────────────────────
const inventado = () => {
  const r = new Registro([{ id: 'rpm', nombre: 'RPM del motor', unidad: 'rpm' }, { id: 'map', nombre: 'MAP', unidad: 'kPa' }, { id: 'tps', nombre: 'TPS', unidad: '%' }, { id: 'afr', nombre: 'Mezcla real, AEM', unidad: 'AFR', dec: 2 }, { id: 'nitro', nombre: 'Nitro', unidad: '', escalon: true, bordes: true }, { id: 'refrigerante', nombre: 'Refrigerante', unidad: '°C' }], { inicio: new Date(2026, 11, 27, 15, 4, 5).getTime() });
  for (let i = 0; i <= 200; i++) { const t = i / 20; r.agrega('rpm', t, 2000 + t * 500); r.agrega('map', t, t < 5 ? 40 : 100); r.agrega('tps', t, t < 5 ? 20 : 84); r.agrega('afr', t + 0.01, t < 7 ? 14 : 12); }
  r.agrega('refrigerante', 0, 90); r.agrega('nitro', 0, 0);
  // Un progresivo: la válvula pulsa 10 veces por segundo, abierta el 40 %.
  for (let k = 0; k < 20; k++) { r.agrega('nitro', 7 + k * 0.1, 1); r.agrega('nitro', 7.04 + k * 0.1, 0); }
  return r;
};
test('Tabla para el editor: promedia por casilla, descarta las que tienen pocas lecturas y sale lista para pegar', () => {
  const r = inventado(); assert.ok(r.calcula({ id: 'error', nombre: 'Error de mezcla', unidad: '%' }, ['afr'], (a) => (a / 13 - 1) * 100));
  const t = r.tabla({ x: 'rpm', y: 'map', z: 'error', ejeX: [2000, 3000, 4000, 5000, 6000, 7000], ejeY: [40, 100], minimo: 5 });
  assert.ok(Math.abs(t.valores[0][1] - (14 / 13 - 1) * 100) < 1e-6); assert.equal(t.valores[1][0], null); assert.ok(Math.abs(t.valores[1][5] - (12 / 13 - 1) * 100) < 1e-6);
  assert.ok(t.lecturas.flat().reduce((a, b) => a + b, 0) >= 195);
  const txt = aTexto(t, { factor: 0.5 }).split('\r\n'); assert.equal(txt.length, 2); assert.equal(txt[0].split('\t')[1], '3.85'); assert.equal(txt[1].split('\t')[0], '');
  assert.equal(r.tabla({ x: 'rpm', y: 'map', z: 'error', ejeX: EJES.rpm, ejeY: EJES.map1, filtro: (s) => r.en('tps', s) > 75, que: 'lecturas' }).valores.slice(0, 15).flat().filter(Boolean).length, 0);
});
test('Nitro: junta los pulsos de un progresivo en un solo tiro y dice qué hizo el motor mientras', () => {
  const [n, ...otros] = inventado().nitro(); assert.equal(otros.length, 0);
  assert.ok(Math.abs(n.inicio - 7) < 1e-9 && Math.abs(n.dura - 1.94) < 1e-6 && n.pulsos === 20 && Math.abs(n.apertura - 41.2) < 0.5);
  assert.ok(Math.abs(n.canales.afr.antes - 14) < 0.01 && n.canales.afr.min === 12); assert.ok(n.canales.rpm.max > n.canales.rpm.min);
  assert.deepEqual(inventado().aFondo().map(([a, b]) => [+a.toFixed(2), +b.toFixed(2)]), [[5, 10]]);
});
test('CSV del VCM Scanner: mismo acomodo que sus exportaciones, y al abrirlo regresan los mismos números', () => {
  const r = inventado(), txt = r.csvVcm(0.05), L = txt.split('\r\n');
  assert.deepEqual(L.slice(0, 5), ['HP Tuners CSV Log File', 'Version: 1.0', '', '[Log Information]', 'Creation Time: 12/27/2026 3:04:05 PM']);
  const i = L.indexOf('[Channel Information]'); assert.equal(L[i + 1], '0,12,11,17,31001,31002,5'); assert.equal(L[i + 2], 'Offset,Engine RPM (SAE),Intake Manifold Absolute Pressure (SAE),Throttle Position (SAE),Mezcla real  AEM,Nitro,Engine Coolant Temp (SAE)'); assert.equal(L[i + 3], 's,rpm,psi,%,AFR,,°F'); assert.equal(L[i + 5], '[Channel Data]');
  const n = L[i + 1].split(',').length; for (const l of L.slice(i + 6, -1)) assert.equal(l.split(',').length, n);
  const v = Registro.deCsv(txt); for (const t of [1, 4, 6, 9]) for (const id of ['rpm', 'map', 'refrigerante']) assert.ok(Math.abs(v.en(id, t) - r.en(id, t)) < 0.05, `${id} en ${t}: ${v.en(id, t)} y ${r.en(id, t)}`);
  const s = Registro.deCsv(r.csv()); assert.equal(s.canales[0].nombre, 'RPM del motor'); assert.equal(s.canales[0].unidad, 'rpm'); assert.ok(Math.abs(s.en('c0', 4) - 4000) < 1);
  assert.throws(() => Registro.deCsv('hola,mundo\n1,2'), /No reconozco/);
});
test('Abre un registro del VCM Scanner con un canal del usuario que trae comas en el nombre', () => {
  const v = Registro.deCsv(['HP Tuners CSV Log File', 'Version: 1.0', '', '[Log Information]', 'Creation Time: 7/11/2021 7:40:04 PM', 'Notes: ', '', '[Channel Information]', '0,12,31001,5', 'Offset,Engine RPM (SAE),AEM EQ -> AEM 30-(0300,2340,5130),Engine Coolant Temp (SAE)', 's,rpm,,°F', '', '[Channel Data]', '1.148,800,10.9,95', '1.204,900,∞,95', '1.270,1000,11.1,95'].join('\n'));
  assert.equal(v.canales[1].nombre, 'AEM EQ -> AEM 30-(0300,2340,5130)'); assert.equal(v.en('refrigerante', 1.2), 35); assert.equal(v.en('rpm', 1.27), 1000); assert.deepEqual(v.v[1], [10.9, 11.1]);
});
