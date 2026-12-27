// General Motors: la red vieja (Clase 2, 2000 a 2007), GMLAN (2007 en adelante) y los de 29 bits (2020 en adelante).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Elm } from '../app/motor/elm.js';
import { Obd } from '../app/motor/obd.js';
import { Modulos } from '../app/motor/modulos.js';
import { Senales } from '../app/motor/senales.js';
import { ElmSimulado, Carro, CARROS } from '../app/motor/simulador.js';
import { cargar, explicar } from '../app/motor/dtc.js';
import { guiaDe } from '../app/motor/guias.js';
import { modeloGm, nodo } from '../app/motor/gm.js';
import { leerVin } from '../app/motor/vin.js';

const datos = (n) => JSON.parse(fs.readFileSync(new URL('../app/datos/' + n, import.meta.url)));
await cargar(async (n) => datos(n));
async function conectar(id, op, cambios = {}) {
  const car = new Carro({ ...CARROS[id], ...cambios }), sim = new ElmSimulado(car, op), elm = new Elm(sim);
  await elm.iniciar(); elm.pausa = 0;
  await elm.conectarCarro();
  const obd = new Obd(elm); await obd.soportados();
  return { car, sim, elm, obd };
}
const vive = async (obd) => assert.ok(Obd.valores(await obd.leer([0x0c, 0x0d, 0x05])).rpm > 600, 'el motor dejó de contestar');

test('Silverado 2004: conecta por J1850, lee el motor y le dice cuántas respuestas espera para que sea rápido', async () => {
  const { elm, obd, sim } = await conectar('silverado04');
  assert.equal(elm.proto, 2); assert.equal(elm.esClase2, true); assert.equal(elm.esCan, false);
  await vive(obd);
  assert.ok(sim.enviados.includes('010C1'), 'pregunta sin decir cuántas respuestas');
  assert.equal(await obd.vin(), CARROS.silverado04.vin);
  assert.deepEqual((await obd.codigos()).guardados.map((c) => c.codigo), ['P0327']);
});
test('Silverado 2004 sin VIN por la vía normal: lo saca de los bloques de GM', async () => {
  const { obd } = await conectar('silverado04', {}, { sinVin: true });
  assert.equal(await obd.vin(), CARROS.silverado04.vin);
});
test('Silverado 2004: encuentra todos los módulos con sus códigos, y el motor sigue contestando', async () => {
  const { elm, obd, sim } = await conectar('silverado04');
  const m = new Modulos(elm, 'gm'), r = await m.escanear({});
  assert.equal(r.length, CARROS.silverado04.modulos.length, r.map((x) => x.nombre).join(', '));
  const de = (rx) => r.find((x) => x.rx === rx);
  assert.equal(de('28').nombre, 'Frenos ABS (EBCM)');
  assert.deepEqual(de('28').codigos.map((c) => c.codigo), ['C0265', 'U1064']);
  assert.equal(de('28').codigos[0].activo, true); assert.equal(de('28').codigos[0].mil, true); assert.equal(de('28').codigos[1].activo, false);
  assert.deepEqual(de('1A').codigos.map((c) => c.codigo), ['C0327']);
  assert.equal(de('40').codigos.length, 0); assert.equal(de('40').error, undefined);
  assert.ok(de('C0').error, 'el que no deja leer lo tiene que decir');
  await vive(obd);
  // Nada que no sea leer.
  for (const c of sim.enviados) assert.ok(/^(0[1-9A]|19|22|3C)/.test(c), c);
});
test('Silverado 2004: borrar códigos de un módulo solo con permiso', async () => {
  const { car, elm } = await conectar('silverado04');
  const m = new Modulos(elm, 'gm'), r = await m.escanear({}), abs = r.find((x) => x.rx === '28');
  await assert.rejects(elm.pedir('14', { cab: abs.cab, rx: abs.rx }), /confirmación/);
  assert.equal(car.modulos.find((x) => x.rx === '28').dtc.length, 2);
  assert.equal((await m.borrar(abs)).ok, true);
  assert.deepEqual((await m.codigos(abs)).codigos, []);
  assert.equal(car.modulos.find((x) => x.rx === '1A').dtc.length, 1, 'borró otro módulo');
});
test('Silverado 2004: reconoce un radio que viene de otra camioneta', async () => {
  const { elm } = await conectar('silverado04');
  const m = new Modulos(elm, 'gm');
  const v = async (rx) => (await m.identidad({ cab: `6C${rx}F1`, rx, bits: 0 })).find((x) => x.did === '90')?.valor;
  assert.equal(await v('80'), '1GCEK14T04Z999999');
  assert.equal(await v('40'), CARROS.silverado04.vin);
  assert.equal((await m.identidad({ cab: '6C10F1', rx: '10', bits: 0 })).find((x) => x.nombre === 'Sistema operativo').valor, '12619148');
});
test('Silverado 2004: datos propios del motor y la transmisión', async () => {
  const { elm, obd } = await conectar('silverado04');
  const d = datos('senales/gm_clase2.json'), s = new Senales(elm, d), h = new Map();
  await s.descubrir(s.lista(-1, 2004, 'marca'), { hallado: (c, r) => r.valores.forEach((x) => h.set(x.nombre, x)) });
  const t = h.get('Temperatura del aceite de la transmisión');
  assert.ok(t.valor > 40 && t.valor < 100, `${t.valor}`); assert.equal(t.unidad, '°C');
  assert.ok(h.get('Presión de aceite del motor').valor > 150);
  assert.equal(Math.round(h.get('Vida del aceite').valor), 42);
  assert.equal(h.get('Fallas de encendido guardadas, cilindro 2').valor, 3);
  assert.equal(h.get('Nivel de aceite').valor, 'Bajo'); assert.equal(h.get('Potencia reducida').valor, 'Normal');
  await vive(obd);
});
test('La red vieja solo se escanea en GM', async () => {
  const { elm } = await conectar('silverado04');
  assert.equal(Modulos.alcanza(elm, 'chrysler'), false);
  await assert.rejects(new Modulos(elm, 'chrysler').escanear({}), { id: 'viejo' });
});

const gm = datos('senales/gm.json');
test('Camaro 2012: encuentra los nueve módulos, aunque uno viva en una dirección rara, y cada uno dice qué es', async () => {
  const { elm, obd, sim } = await conectar('camaro');
  const m = new Modulos(elm, 'gm'), r = await m.escanear({ senales: gm, año: 2012 });
  assert.equal(r.length, CARROS.camaro.modulos.length, r.map((x) => x.nombre).join(', '));
  const de = (cab) => r.find((x) => x.cab === cab);
  assert.equal(de('25B').nombre, 'Clima (módulo 99)'); assert.equal(de('243').nombre, 'Frenos ABS (EBCM)');
  assert.deepEqual(de('243').codigos.map((c) => [c.codigo, c.activo]), [['C0050', true]]);
  assert.deepEqual(de('241').codigos.map((c) => [c.codigo, c.activo]), [['B3055', false]]);
  assert.equal((await m.identidad(de('241'))).find((x) => x.did === 'CB').valor, '22854052');
  assert.ok(!sim.enviados.some((c) => /^14/.test(c)));
  await vive(obd);
});
test('Camaro 2012 con un clon como el del Kia: motor y transmisión sí, y cuenta los que no oyó', async () => {
  const { elm, obd } = await conectar('camaro', { dice: 'ELM327 v2.1', sordo: true, craNulo: true, mudo4: 'digito' });
  const m = new Modulos(elm, 'gm'), r = await m.escanear({ senales: gm, año: 2012 });
  assert.deepEqual(r.map((x) => x.cab), ['7E0', '7E2']);
  assert.ok(m.sordos > 20);
  assert.equal(elm.bitacora.filter((b) => /^ATC[FM][0-9A-F]{3}/.test(b.cmd)).length, 0, 'mandó el filtro que deja sordos a los v2');
  await vive(obd);
});
for (const op of [{}, { dice: 'ELM327 v2.1' }]) test(`Tahoe 2023: contesta por la numeración nueva de 29 bits, sin repetir el motor (${op.dice || 'v1.5'})`, async () => {
  const { elm, obd } = await conectar('tahoe', op);
  const r = await new Modulos(elm, 'gm').escanear({ senales: gm, año: 2023 });
  assert.deepEqual(r.map((x) => x.cab).sort(), ['14DA18F1', '14DA28F1', '14DA40F1', '14DA58F1', '14DA60F1', '7E0'], r.map((x) => x.nombre).join(', '));
  assert.deepEqual(r.find((x) => x.cab === '14DA40F1').codigos.map((c) => c.codigo), ['B1325']);
  assert.equal(elm.bits, 11);
  await vive(obd);
});

test('Códigos de GM: los de red dicen qué módulo falta y los de ABS y 4x4 no se confunden con la norma general', () => {
  assert.equal(explicar('U1064', 'gm').titulo, 'Sin comunicación con: Carrocería (BCM)');
  assert.equal(explicar('U1040', 'gm').titulo, 'Sin comunicación con: Frenos ABS (EBCM)');
  assert.equal(explicar('U1026', 'gm').titulo, 'Sin comunicación con: Caja de transferencia 4x4');
  assert.equal(explicar('U1160', 'gm').titulo, 'Sin comunicación con: Puerta del conductor');
  assert.match(explicar('U1000', 'gm').titulo, /red que une/);
  assert.match(explicar('C0550', 'gm').titulo, /interna del módulo/); assert.doesNotMatch(explicar('C0550', 'gm').titulo, /vacío/);
  assert.match(explicar('C0045', 'gm').titulo, /trasera izquierda/); assert.match(explicar('C0588', 'gm').titulo, /trasero izquierdo: circuito en alto/);
  assert.ok(explicar('B0022', 'gm').nota, 'las bolsas de aire dependen del año');
  assert.match(explicar('P0420', 'gm').titulo, /Catalizador/);
  // En otra marca esos mismos códigos conservan su significado.
  assert.notEqual(explicar('C0550', 'ford').titulo, explicar('C0550', 'gm').titulo);
  assert.match(guiaDe('C0327', 'gm').que, /4x4/); assert.doesNotMatch(guiaDe('C0327', 'toyota')?.que || '', /4x4/);
});
test('Numeración de módulos', () => {
  assert.equal(nodo(0x58), 'Bolsas de aire (SDM)'); assert.equal(nodo(0x39), 'Suspensión (módulo 39)'); assert.equal(nodo(0xa6), 'Puertas, asientos y llave (módulo A6)');
});
test('VIN: reconoce a todo el grupo', () => {
  for (const [v, m] of [['5GRGN23U44H123456', 'Hummer'], ['6G2VX12G74L123456', 'Pontiac'], ['2CNDL73F656123456', 'Chevrolet'], ['1GAHG39U941123456', 'Chevrolet'], ['1G8ZH528X1Z123456', 'Saturn'], ['1G3NL52E33C123456', 'Oldsmobile'], ['1GYEK63N74R123456', 'Cadillac'], ['1G4HP52K344123456', 'Buick'], ['1GKEK13Z44J123456', 'GMC'], ['3G1SF21X74S123456', 'Chevrolet'], ['KL1TD52634B123456', 'Chevrolet']]) assert.deepEqual([leerVin(v).grupo, leerVin(v).marca], ['gm', m], v);
  assert.equal(leerVin('5Y2SL65866Z123456').grupo, 'toyota');
});
test('Modelo por VIN: solo cuando no hay duda', () => {
  for (const [v, m] of [['2G1FP22K022123456', 'Chevrolet Camaro'], ['2G1FB1E39C9123456', 'Chevrolet Camaro'], ['1G1FB1RX5G0123456', 'Chevrolet Camaro'], ['1G1FY6S05K4123456', 'Chevrolet Bolt EV'], ['1G1YY22G845123456', 'Chevrolet Corvette'], ['1GCEK19T44E123456', 'Chevrolet Silverado 1500'], ['3GCUKREC0EG123456', 'Chevrolet Silverado 1500'], ['1GCHK23U94F123456', 'Chevrolet Silverado 2500'], ['1GNEK13T54J123456', 'Chevrolet Tahoe'], ['1GNSKBKC1FR123456', 'Chevrolet Tahoe'], ['1GNSKNKD2PR123456', 'Chevrolet Tahoe'], ['1GNSKCKD0MR123456', null], ['1GCGTBE30F1123456', 'Chevrolet Colorado'], ['1GTEK19T33E123456', 'GMC Sierra 1500'], ['1GNDT13S442123456', 'Chevrolet Trailblazer'], ['1GCFG15X641123456', 'Chevrolet Express']])
    assert.equal(modeloGm(v, leerVin(v).año), m, `${v} ${leerVin(v).año}`);
});

test('El knock de GM usa la escala correcta: 100 crudo son 8.8 grados, no 22', async () => {
  const { valorDe } = await import('../app/motor/senales.js');
  const lee = (h, c, ...b) => { const s = datos('senales/gm.json').cmds.find((x) => x.h === h && x.c === c).s[0]; return [valorDe(s, b), s.u]; };
  for (const h of ['7E0', 'DA11']) {
    assert.deepEqual(lee(h, '2211A6', 100), [8.7891, 'degrees']);
    assert.deepEqual(lee(h, '2212D9', 50), [8.7891, 'degrees'], 'el total coincide con el otro en el mismo carro');
    assert.deepEqual(lee(h, '22119F', 255), [100, 'percent']);
    assert.deepEqual(lee(h, '22125D', 128), [0, undefined]);
  }
  assert.equal(lee('DA11', '2220AC', 0x06, 0xcd)[0], lee('DA11', '2220AD', 0x06, 0xcd)[0], 'los cilindros van en la misma escala');
});
