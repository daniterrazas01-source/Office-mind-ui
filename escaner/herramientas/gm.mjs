// Datos de General Motors que no vienen en las bases abiertas.
//
// CLASE2: datos propios (modo 22) de las computadoras de motor con J1850 VPW: camionetas y autos V8 de 1999 a 2007, Camaro LS1.
//   Números y escalas verificados contra PcmHammer (github.com/LegacyNsfw/PcmHacks), que los usa en carros reales, y cruzados con los
//   que OBDb confirma en modelos más nuevos: GM conservó la misma numeración.
// CODIGOS: códigos C de ABS, 4x4, suspensión y llantas como los define GM. La norma general les dio después otro significado a varios.
//   Definiciones cruzadas entre varias listas públicas de servicio; los que no coinciden entre sí se dejaron fuera.

const n = (cmd, nombre, original, len, u, op = {}) => ({ cmd, nombre, original, len, u, ...op });
const cil = (cmds, nombre, original, len, desde) => cmds.map((c, i) => n(c, `${nombre}, cilindro ${desde + i}`, `${original}, cylinder ${desde + i}`, len, null, { x: len === 16 ? 1000 : 255 }));
const PCM = [
  n('115C', 'Presión de aceite del motor', 'Engine oil pressure', 8, 'kilopascal', { m: 4.326, a: -110.3, i: 0, x: 700 }),
  n('119F', 'Vida del aceite', 'Engine oil life remaining', 8, 'percent', { d: 2.55, x: 100 }),
  n('1940', 'Temperatura del aceite de la transmisión', 'Transmission fluid temperature', 8, 'celsius', { a: -40, x: 215 }),
  n('199A', 'Marcha actual', 'Current gear', 8, null, { x: 8 }),
  n('11A6', 'Retardo por detonación', 'Knock retard', 8, 'degrees', { m: 0.0879, x: 22 }),
  n('125E', 'Conteo de detonaciones', 'Knock count', 8, null, { x: 255 }),
  ...cil(['1201', '1202', '1203', '1204'], 'Fallas de encendido ahora', 'Misfires, current', 8, 1), ...cil(['11EA', '11EB', '11EC', '11ED'], 'Fallas de encendido ahora', 'Misfires, current', 8, 5),
  ...cil(['1205', '1206', '1207', '1208'], 'Fallas de encendido guardadas', 'Misfires, history', 16, 1), ...cil(['11F8', '11F9', '11FA', '11FB'], 'Fallas de encendido guardadas', 'Misfires, history', 16, 5),
  n('120A', 'Ajuste corto de combustible, banco 1', 'Short term fuel trim, bank 1', 8, 'percent', { d: 1.28, a: -100, i: -100, x: 99 }),
  n('120B', 'Ajuste largo de combustible, banco 1', 'Long term fuel trim, bank 1', 8, 'percent', { d: 1.28, a: -100, i: -100, x: 99 }),
  n('120C', 'Ajuste corto de combustible, banco 2', 'Short term fuel trim, bank 2', 8, 'percent', { d: 1.28, a: -100, i: -100, x: 99 }),
  n('123A', 'Ajuste largo de combustible, banco 2', 'Long term fuel trim, bank 2', 8, 'percent', { d: 1.28, a: -100, i: -100, x: 99 }),
  n('125A', 'Tiempo de inyección, banco izquierdo', 'Injector pulse width, left bank', 16, 'milliseconds', { d: 65.535, x: 25 }),
  n('125B', 'Tiempo de inyección, banco derecho', 'Injector pulse width, right bank', 16, 'milliseconds', { d: 65.535, x: 25 }),
  n('1192', 'RPM de ralentí que pide la computadora', 'Desired idle speed', 8, 'rpm', { m: 12.5, x: 3000 }),
  n('1179', 'Válvula de ralentí (IAC), posición', 'Idle air control position', 8, null, { x: 255 }),
  n('12F7', 'Válvula de ralentí (IAC), posición pedida', 'Desired idle air control position', 8, null, { x: 255 }),
  n('12B0', 'Pedal del acelerador', 'Accelerator pedal position', 8, 'percent', { d: 1.11, x: 100 }),
  n('1336', 'Par que pide la computadora', 'Torque request', 16, 'newtonMeters', { m: 0.02646484375, x: 1700 }),
  n('1337', 'Par que entrega el motor', 'Torque delivered', 16, 'newtonMeters', { m: 0.02646484375, x: 1700 }),
  n('1141', 'Voltaje de encendido', 'Ignition 1 voltage', 8, 'volts', { d: 10, x: 20 }),
  n('114D', 'Carga del alternador', 'Generator F-terminal', 8, 'percent', { d: 2.55, x: 100 }),
  n('1144', 'Presión alta del aire acondicionado', 'A/C high side pressure', 8, 'kilopascal', { m: 12.6385, a: -103.1, i: 0, x: 3100 }),
  n('12F3', 'Porcentaje de etanol', 'Ethanol content', 8, 'percent', { d: 2.55, x: 100 }),
  n('12C5', 'Nivel de combustible', 'Fuel level', 8, 'percent', { d: 2.55, x: 100 }),
  n('132A', 'Gasolina en el tanque', 'Fuel tank level remaining', 16, 'liters', { d: 64, x: 150 }),
  n('114E', 'Sensor de presión del tanque', 'Fuel tank pressure sensor', 8, 'volts', { d: 51, x: 5 }),
  n('1170', 'Purga EVAP', 'EVAP purge solenoid command', 8, 'percent', { d: 2.55, x: 100 }),
  n('1171', 'EGR, ciclo de trabajo', 'EGR duty cycle', 8, 'percent', { d: 2.55, x: 100 }),
  n('116F', 'Temperatura del refrigerante al arrancar', 'Start-up coolant temperature', 8, 'celsius', { a: -40, x: 215 }),
  n('11A3', 'Temperatura calculada del catalizador', 'Calculated catalyst temperature', 8, 'celsius', { m: 2050, d: 256, x: 1100 }),
  n('11A1', 'Tiempo con el motor encendido', 'Engine run time', 16, 'minutes', { d: 60, x: 1092 }),
  n('1234', 'Distancia desde el borrado de códigos', 'Distance since codes cleared', 16, 'kilometers', { m: 5, x: 327675 }),
];
const BITS = [
  ['1103', [[0, 'Potencia reducida', 'Reduced engine power', { 0: 'Normal', 1: 'Reducida' }], [2, 'Nivel de aceite', 'Engine oil level switch', { 0: 'Normal', 1: 'Bajo' }]]],
  ['1104', [[3, 'Control de crucero', 'Cruise control active', { 0: 'Apagado', 1: 'Activo' }], [5, 'Código nuevo desde que se encendió', 'DTC set this ignition', { 0: 'No', 1: 'Sí' }]]],
  ['1105', [[7, 'Control de mezcla', 'Loop status', { 0: 'Cerrado', 1: 'Abierto' }]]],
];

export function clase2() {
  const nombres = [], i = new Map();
  const nom = (es, en) => { const k = es + '|' + en; if (!i.has(k)) { i.set(k, nombres.length); nombres.push([es, en]); } return i.get(k); };
  const cmds = PCM.map((p) => { const s = { n: nom(p.nombre, p.original), b: 0, l: p.len }; for (const k of ['u', 'm', 'd', 'a', 'i', 'x']) if (p[k] != null) s[k] = p[k]; return { h: '6C10F1', c: '22' + p.cmd, g: 0, s: [s], ok: 1 }; });
  for (const [c, l] of BITS) cmds.push({ h: '6C10F1', c: '22' + c, g: 0, ok: 1, s: l.map(([b, es, en, t]) => ({ n: nom(es, en), b, l: 1, t })) });
  return { modelos: [], grupos: ['Engine'], nombres, cmds };
}

const RUEDA = ['delantera izquierda', 'delantera derecha', 'trasera izquierda', 'trasera derecha'], WHEEL = ['left front', 'right front', 'left rear', 'right rear'];
const AMORT = ['delantero izquierdo', 'delantero derecho', 'trasero izquierdo', 'trasero derecho'];
export const CODIGOS = {
  ...Object.fromEntries(['C0035', 'C0040', 'C0045', 'C0050'].map((c, k) => [c, [`Sensor de velocidad de la rueda ${RUEDA[k]}`, `${WHEEL[k]} wheel speed sensor circuit`]])),
  ...Object.fromEntries(['C0060', 'C0065', 'C0070', 'C0075', 'C0080', 'C0085', 'C0090', 'C0095'].map((c, k) => [c, [`Válvula ${(k % 2) + 1} del ABS, rueda ${RUEDA[k >> 1]}`, `${WHEEL[k >> 1]} ABS solenoid #${(k % 2) + 1} circuit`]])),
  ...Object.fromEntries(['C0750', 'C0755', 'C0760', 'C0765'].map((c, k) => [c, [`Sensor de presión de la llanta ${RUEDA[k]}`, `${WHEEL[k]} tire pressure sensor`]])),
  ...Object.fromEntries(['C0615', 'C0620', 'C0625', 'C0630'].map((c, k) => [c, [`Sensor de altura de la suspensión, lado ${AMORT[k]}`, `${WHEEL[k]} position sensor`]])),
  ...Object.fromEntries([577, 582, 587, 592].flatMap((b, k) => [['', 'circuito en bajo', 'low'], ['', 'circuito en alto', 'high'], ['', 'circuito abierto', 'open']].map(([, es, en], j) => [`C0${b + j}`, [`Amortiguador electrónico ${AMORT[k]}: ${es}`, `${WHEEL[k]} damper solenoid circuit ${en}`]]))),
  C0110: ['Motor de la bomba del ABS', 'Pump motor circuit'], C0121: ['Relevador de válvulas del ABS', 'Valve relay circuit'], C0161: ['Interruptor del pedal de freno (ABS)', 'ABS/TCS brake switch circuit'],
  C0186: ['Acelerómetro lateral', 'Lateral accelerometer circuit'], C0196: ['Sensor de giro del carro (yaw)', 'Yaw rate circuit'],
  C0221: ['Sensor de velocidad de la rueda delantera derecha: circuito abierto', 'Right front wheel speed sensor circuit open'], C0222: ['Rueda delantera derecha: falta la señal de velocidad', 'Right front wheel speed signal missing'], C0223: ['Rueda delantera derecha: señal de velocidad errática', 'Right front wheel speed signal erratic'],
  C0225: ['Sensor de velocidad de la rueda delantera izquierda: circuito abierto', 'Left front wheel speed sensor circuit open'], C0226: ['Rueda delantera izquierda: falta la señal de velocidad', 'Left front wheel speed signal missing'], C0227: ['Rueda delantera izquierda: señal de velocidad errática', 'Left front wheel speed signal erratic'],
  C0265: ['Relevador del módulo ABS (EBCM)', 'EBCM motor relay circuit'], C0267: ['Motor de la bomba del ABS: abierto o en corto', 'Pump motor circuit open/shorted'], C0268: ['Motor de la bomba del ABS: abierto o en corto', 'Pump motor circuit open/shorted'],
  C0290: ['El ABS perdió comunicación con la computadora del motor', 'Lost communications with PCM'],
  C0300: ['Sensor de velocidad de la flecha trasera (4x4)', 'Rear propshaft speed sensor'], C0305: ['Sensor de velocidad de la flecha delantera (4x4)', 'Front propshaft speed sensor'],
  C0306: ['Motor de la caja de transferencia: falla del circuito', 'Motor A/B circuit'], C0308: ['Motor de la caja de transferencia: circuito en bajo', 'Motor A/B circuit low'], C0309: ['Motor de la caja de transferencia: circuito en alto', 'Motor A/B circuit high'], C0310: ['Motor de la caja de transferencia: circuito abierto', 'Motor A/B circuit open'], C0315: ['Motor de la caja de transferencia: tierra abierta', 'Motor ground circuit open'],
  C0323: ['Candado de la caja de transferencia: circuito en bajo', 'Transfer case lock circuit low'], C0324: ['Candado de la caja de transferencia: circuito en alto', 'Transfer case lock circuit high'], C0327: ['Sensor de posición (encoder) del motor de la caja de transferencia', 'Encoder circuit malfunction'],
  C0367: ['Control del eje delantero (4x4)', 'Front axle control circuit'], C0374: ['Falla general del sistema 4x4', 'General system malfunction'], C0376: ['Las flechas delantera y trasera no giran como deben (4x4)', 'Front/rear shaft speed correlation'], C0379: ['Eje delantero (4x4): no acopla', 'Front axle system'], C0387: ['La caja de transferencia no pudo hacer el cambio', 'Unable to perform shift'],
  C0455: ['Sensor de posición del volante', 'Steering wheel position sensor'], C0550: ['Falla interna del módulo', 'ECU malfunction'], C0551: ['El módulo tiene mal su configuración de equipo', 'Option configuration error'], C0561: ['Sistema apagado a propósito: hay otra falla que lo causó', 'System disabled information stored'], C0563: ['Calibración del módulo dañada', 'Calibration ROM checksum error'],
  C0710: ['Señal de posición del volante', 'Steering position signal'], C0899: ['Le llega poco voltaje al módulo', 'Device voltage low'], C0900: ['Le llega demasiado voltaje al módulo', 'Device voltage high'],
};
