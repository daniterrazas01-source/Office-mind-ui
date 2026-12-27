// El programa compilado para el ESP32, corriendo en el emulador oficial de Espressif, contra un carro de mentira y manejado por Sonda.
// A diferencia de las otras pruebas aquí todo es a tiempo real y corre el binario de verdad: el procesador, las tareas y el controlador CAN.
// Lo único que no se imita es el Bluetooth (se le habla por el cable USB) y las entradas eléctricas.
//
// Uso: node adaptador/prueba/emulador.mjs qemu-system-xtensa programa.merged.bin puente_can.so [carro]
//   programa: compilado con -DSIN_BLUETOOTH · puente_can.so: ver puente_can.c
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { Elm } from '../../app/motor/elm.js';
import { Obd } from '../../app/motor/obd.js';
import { Modulos } from '../../app/motor/modulos.js';
import { Carro, CARROS } from '../../app/motor/simulador.js';
import { cargar } from '../../app/motor/dtc.js';
import { leerVin } from '../../app/motor/vin.js';
import { Datalog, canalPid } from '../../app/motor/datalog.js';
import { Computadora } from './chip.mjs';

const [qemu, bin, puente, id = 'camaro'] = process.argv.slice(2);
const datos = (n) => JSON.parse(fs.readFileSync(new URL('../../app/datos/' + n, import.meta.url)));
await cargar(async (n) => datos(n));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emu-')), sCan = path.join(dir, 'can'), sTexto = path.join(dir, 'texto'), flash = path.join(dir, 'flash.bin');
fs.copyFileSync(bin, flash);
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

// ── El carro ──
const car = new Carro(CARROS[id]); if (/camaro|silverado/.test(id)) Object.assign(car.modulos[0], { paquetes: true, rx5: '5E8' });
let cable = null; const t0 = performance.now(); let semilla = 7;
const red = {
  carro: car, preguntas: [], abandonos: 0, azar: () => { semilla = (semilla * 1103515245 + 12345) & 0x7fffffff; return semilla >> 8; },
  reloj: { get t() { return (performance.now() - t0) * 1000; }, en: (us, fn) => setTimeout(fn, us / 1000), quita: (x) => clearTimeout(x) },
  delCarro(i, d) { if (!cable || car.apagado) return; const n = typeof i === 'string' ? parseInt(i, 16) : i, b = Buffer.alloc(16); b.writeUInt32LE((n | (n > 0x7ff ? 0x80000000 : 0)) >>> 0, 0); b[4] = 8; for (let k = 0; k < 8; k++) b[8 + k] = d[k] ?? 0; cable.write(b); },
};
const ecus = car.modulos.filter((m) => !m.red).map((m) => new Computadora(red, m)), enviadas = [];
net.createServer((c) => {
  cable = c; let r = Buffer.alloc(0); c.on('error', () => {});
  c.on('data', (b) => { r = Buffer.concat([r, b]); for (; r.length >= 16; r = r.subarray(16)) {
    const n = r.readUInt32LE(0), ext = !!(n & 0x80000000), cab = (n & 0x1fffffff).toString(16).toUpperCase().padStart(ext ? 8 : 3, '0'), d = [...r.subarray(8, 8 + r[4])], general = cab === '7DF' || cab === '18DB33F1'; enviadas.push(cab);
    for (const e of ecus) if (general ? (e.m.bits || 11) === (ext ? 29 : 11) : e.m.cab === cab) { if (e.m.sub != null) { if (d[0] === e.m.sub) e.llega(d.slice(1), general); } else e.llega(d, general); }
  } });
}).listen(sCan);
await espera(100);
setInterval(() => red.delCarro(0x0c9, [1, 2, 3, 4, 5, 6, 7, 8]), 12); setInterval(() => red.delCarro(0x1e9, [1, 2, 3, 4, 5, 6, 7, 8]), 20);

// ── El chip ──
const q = spawn(qemu, ['-nographic', '-M', 'esp32', '-m', '4M', '-drive', `file=${flash},if=mtd,format=raw`, '-object', 'can-bus,id=red', '-object', 'can-host-socketcan,id=h0,if=vcan0,canbus=red', '-global', 'driver=esp32.twai,property=canbus,value=red', '-global', 'driver=timer.esp32.timg,property=wdt_disable,value=true', '-monitor', 'none', '-serial', `unix:${sTexto},server=on,wait=off`], { env: { ...process.env, LD_PRELOAD: puente, PUENTE_CAN: sCan }, stdio: ['ignore', 'pipe', 'pipe'] });
q.stderr.on('data', (b) => process.stderr.write('[emulador] ' + b));
const acaba = (n) => { q.kill('SIGKILL'); fs.rmSync(dir, { recursive: true, force: true }); process.exit(n); };
q.on('exit', (c) => { console.error('el emulador se cerró', c); process.exit(1); });
for (let i = 0; !fs.existsSync(sTexto) && i < 50; i++) await espera(100);
let arranque = ''; const u = net.connect(sTexto); u.on('error', () => {});
const t = { escribir: (s) => u.write(s, 'latin1'), cerrar: () => u.end() };
u.on('data', (b) => { const s = b.toString('latin1'); if (t.alRecibir) t.alRecibir(s); else arranque += s; });
for (let i = 0; i < 80 && !/>/.test(arranque); i++) { await espera(250); if (i > 6) u.write('ATI\r'); }
console.log('arrancó en', Math.round(performance.now() - t0), 'ms (con el emulador);', /ELM327 v1.5/.test(arranque) ? 'contesta' : 'NO CONTESTA\n' + arranque.slice(-1500));
if (!/ELM327/.test(arranque)) acaba(1);
await espera(300);

// ── Sonda ──
let mal = 0; const ve = (n, ok, x = '') => { if (!ok) mal++; console.log(ok ? 'bien ' : 'MAL  ', n, x); };
try {
  const elm = new Elm(t); await elm.iniciar(); ve('Sonda reconoce el adaptador', !!elm.propio, elm.propio);
  console.log((await elm.crudo('SDT', 8000)).replace(/^/gm, '       '));
  await elm.conectarCarro(); const obd = new Obd(elm); await obd.soportados(); ve('encuentra la red', elm.proto === (car.bits === 29 ? 7 : 6), `protocolo ${elm.proto}`);
  const a = performance.now(); for (let i = 0; i < 40; i++) await obd.leer([0x0c, 0x0d, 0x0b, 0x0e, 0x11, 0x10]); const ms = (performance.now() - a) / 40;
  ve('lee en vivo', Obd.valores(await obd.leer([0x0c])).rpm > 500, `${ms.toFixed(1)} ms por pregunta de 6 datos`);
  ve('VIN', (await obd.vin()) === car.vin); ve('códigos', JSON.stringify((await obd.codigos()).guardados.map((x) => x.codigo)) === JSON.stringify(CARROS[id].codigos));
  const g = leerVin(car.vin).grupo, r = await new Modulos(elm, g).escanear({ senales: datos(`senales/${g}.json`) }), def = car.modulos.filter((m) => !m.red && m.cab !== '14DA11F1');
  ve('módulos', r.length === def.length, `${r.length} de ${def.length}`);
  const dl = new Datalog(elm, obd, { gm: g === 'gm' }), reg = await dl.correr(['rpm', 'map', 'avance', 'tps', 'velocidad', 'maf', 'carga', 'lambda_ped', 'ajc1', 'ajl1', 'refrigerante', 'iat', 'volt_ecu', 'pedal_d', 'carga_abs', 'nivel', 'ambiente', 'aceite'].map((x) => canalPid(x)));
  await espera(8000); await dl.alto();
  ve('datalog', reg.ritmo('rpm') > 15 && reg.tiene('aceite'), `RPM ${reg.ritmo('rpm').toFixed(1)} por segundo, ${dl.plan.paquetes} paquetes de GM, renglones dañados ${dl.salud.malas}, perdidos ${dl.salud.perdidas}, tramas ${dl.salud.tramas}/s`);
  ve('sigue bien después', Obd.valores(await obd.leer([0x0c])).rpm > 500); ve('ninguna computadora se quedó esperando', red.abandonos === 0, String(red.abandonos));
  car.apagado = true; const b = performance.now(); const x = await elm.crudo('0100', 8000); ve('carro apagado', /NO DATA|CAN ERROR/.test(x), `${x} en ${Math.round(performance.now() - b)} ms`); car.apagado = false; ve('y al prenderlo vuelve', await elm.oye());
} catch (e) { mal++; console.log('MAL  ', e.stack); }
console.log(mal ? `${mal} mal` : 'todo bien'); acaba(mal ? 1 : 0);
