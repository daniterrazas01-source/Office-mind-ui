// Datos en vivo estándar (SAE J1979, modo 01). Cada PID entrega una o varias señales.
// señal: [id, nombre, unidad, mín, máx, función(bytes), decimales]
const w = (b, i) => b[i] * 256 + b[i + 1];
const s16 = (n) => (n > 32767 ? n - 65536 : n);
const pct = (i) => (b) => b[i] * 100 / 255;
const tmp = (i) => (b) => b[i] - 40;
const adj = (i) => (b) => b[i] / 1.28 - 100;

export const PIDS = {
  0x04: [1, ['carga', 'Carga del motor', '%', 0, 100, pct(0), 0]],
  0x05: [1, ['refrigerante', 'Temperatura del refrigerante', '°C', -40, 140, tmp(0), 0]],
  0x06: [1, ['ajc1', 'Ajuste corto de combustible, banco 1', '%', -30, 30, adj(0), 1]],
  0x07: [1, ['ajl1', 'Ajuste largo de combustible, banco 1', '%', -30, 30, adj(0), 1]],
  0x08: [1, ['ajc2', 'Ajuste corto de combustible, banco 2', '%', -30, 30, adj(0), 1]],
  0x09: [1, ['ajl2', 'Ajuste largo de combustible, banco 2', '%', -30, 30, adj(0), 1]],
  0x0a: [1, ['pcomb', 'Presión de combustible', 'kPa', 0, 765, (b) => b[0] * 3, 0]],
  0x0b: [1, ['map', 'Presión del múltiple (MAP)', 'kPa', 0, 255, (b) => b[0], 0]],
  0x0c: [2, ['rpm', 'RPM del motor', 'rpm', 0, 8000, (b) => w(b, 0) / 4, 0]],
  0x0d: [1, ['velocidad', 'Velocidad', 'km/h', 0, 240, (b) => b[0], 0]],
  0x0e: [1, ['avance', 'Avance de encendido', '°', -20, 60, (b) => b[0] / 2 - 64, 1]],
  0x0f: [1, ['iat', 'Temperatura del aire de admisión', '°C', -40, 120, tmp(0), 0]],
  0x10: [2, ['maf', 'Flujo de aire (MAF)', 'g/s', 0, 300, (b) => w(b, 0) / 100, 2]],
  0x11: [1, ['tps', 'Posición del acelerador (TPS)', '%', 0, 100, pct(0), 0]],
  ...Object.fromEntries([0x14, 0x15, 0x16, 0x17, 0x18, 0x19, 0x1a, 0x1b].map((p, i) => {
    const n = `B${i < 4 ? 1 : 2}S${(i % 4) + 1}`;
    return [p, [2, [`o2v_${n}`, `Sensor de oxígeno ${n}`, 'V', 0, 1.275, (b) => b[0] / 200, 3], [`o2a_${n}`, `Ajuste por sensor ${n}`, '%', -30, 30, (b) => (b[1] === 255 ? null : b[1] / 1.28 - 100), 1]]];
  })),
  0x1f: [2, ['encendido', 'Tiempo con el motor encendido', 's', 0, 7200, (b) => w(b, 0), 0]],
  0x21: [2, ['km_mil', 'Distancia con Check Engine prendido', 'km', 0, 65535, (b) => w(b, 0), 0]],
  0x22: [2, ['riel_rel', 'Presión del riel (relativa al vacío)', 'kPa', 0, 5177, (b) => w(b, 0) * 0.079, 0]],
  0x23: [2, ['riel', 'Presión del riel de combustible', 'kPa', 0, 30000, (b) => w(b, 0) * 10, 0]],
  ...Object.fromEntries([0x24, 0x25, 0x26, 0x27, 0x28, 0x29, 0x2a, 0x2b].map((p, i) => {
    const n = `B${i < 4 ? 1 : 2}S${(i % 4) + 1}`;
    return [p, [4, [`lam_${n}`, `Lambda ${n}`, 'λ', 0.5, 1.5, (b) => w(b, 0) / 32768, 3], [`lamv_${n}`, `Voltaje lambda ${n}`, 'V', 0, 8, (b) => w(b, 2) / 8192, 2]]];
  })),
  0x2c: [1, ['egr', 'EGR pedida', '%', 0, 100, pct(0), 0]],
  0x2d: [1, ['egr_err', 'Error de EGR', '%', -100, 100, adj(0), 1]],
  0x2e: [1, ['purga', 'Purga EVAP pedida', '%', 0, 100, pct(0), 0]],
  0x2f: [1, ['nivel', 'Nivel de combustible', '%', 0, 100, pct(0), 0]],
  0x30: [1, ['calent', 'Calentamientos desde el borrado', '', 0, 255, (b) => b[0], 0]],
  0x31: [2, ['km_borrado', 'Distancia desde el borrado de códigos', 'km', 0, 65535, (b) => w(b, 0), 0]],
  0x32: [2, ['evap', 'Presión de vapores EVAP', 'Pa', -8192, 8191, (b) => s16(w(b, 0)) / 4, 0]],
  0x33: [1, ['baro', 'Presión barométrica', 'kPa', 50, 110, (b) => b[0], 0]],
  ...Object.fromEntries([0x34, 0x35, 0x36, 0x37, 0x38, 0x39, 0x3a, 0x3b].map((p, i) => {
    const n = `B${i < 4 ? 1 : 2}S${(i % 4) + 1}`;
    return [p, [4, [`lam_${n}`, `Lambda ${n}`, 'λ', 0.5, 1.5, (b) => w(b, 0) / 32768, 3], [`lama_${n}`, `Corriente lambda ${n}`, 'mA', -5, 5, (b) => w(b, 2) / 256 - 128, 2]]];
  })),
  ...Object.fromEntries([['B1S1', 0x3c], ['B2S1', 0x3d], ['B1S2', 0x3e], ['B2S2', 0x3f]].map(([n, p]) => [p, [2, [`cat_${n}`, `Temperatura del catalizador ${n}`, '°C', 0, 1000, (b) => w(b, 0) / 10 - 40, 0]]])),
  0x42: [2, ['volt_ecu', 'Voltaje en la computadora', 'V', 8, 16, (b) => w(b, 0) / 1000, 2]],
  0x43: [2, ['carga_abs', 'Carga absoluta', '%', 0, 200, (b) => w(b, 0) * 100 / 255, 0]],
  0x44: [2, ['lambda_ped', 'Lambda pedida', 'λ', 0.5, 1.5, (b) => w(b, 0) / 32768, 3]],
  0x45: [1, ['tps_rel', 'Acelerador, posición relativa', '%', 0, 100, pct(0), 0]],
  0x46: [1, ['ambiente', 'Temperatura exterior', '°C', -40, 60, tmp(0), 0]],
  0x47: [1, ['tps_b', 'Acelerador, sensor B', '%', 0, 100, pct(0), 0]],
  0x49: [1, ['pedal_d', 'Pedal del acelerador, sensor D', '%', 0, 100, pct(0), 0]],
  0x4a: [1, ['pedal_e', 'Pedal del acelerador, sensor E', '%', 0, 100, pct(0), 0]],
  0x4c: [1, ['tps_ped', 'Acelerador pedido por la computadora', '%', 0, 100, pct(0), 0]],
  0x4d: [2, ['min_mil', 'Tiempo con Check Engine prendido', 'min', 0, 65535, (b) => w(b, 0), 0]],
  0x4e: [2, ['min_borrado', 'Tiempo desde el borrado de códigos', 'min', 0, 65535, (b) => w(b, 0), 0]],
  0x52: [1, ['etanol', 'Porcentaje de etanol', '%', 0, 100, pct(0), 0]],
  0x59: [2, ['riel_abs', 'Presión absoluta del riel', 'kPa', 0, 30000, (b) => w(b, 0) * 10, 0]],
  0x5a: [1, ['pedal_rel', 'Pedal del acelerador, posición relativa', '%', 0, 100, pct(0), 0]],
  0x5b: [1, ['bat_hibrida', 'Carga de la batería híbrida', '%', 0, 100, pct(0), 0]],
  0x5c: [1, ['aceite', 'Temperatura de aceite del motor', '°C', -40, 160, tmp(0), 0]],
  0x5d: [2, ['inyeccion', 'Tiempo de inyección', '°', -210, 302, (b) => w(b, 0) / 128 - 210, 1]],
  0x5e: [2, ['consumo', 'Consumo de combustible', 'L/h', 0, 60, (b) => w(b, 0) / 20, 2]],
  0x61: [1, ['par_ped', 'Par pedido por el conductor', '%', -125, 130, (b) => b[0] - 125, 0]],
  0x62: [1, ['par', 'Par real del motor', '%', -125, 130, (b) => b[0] - 125, 0]],
  0x63: [2, ['par_ref', 'Par de referencia del motor', 'Nm', 0, 1000, (b) => w(b, 0), 0]],
  0x66: [5, ['maf_a', 'Flujo de aire, sensor A', 'g/s', 0, 300, (b) => (b[0] & 1 ? w(b, 1) / 32 : null), 1], ['maf_b', 'Flujo de aire, sensor B', 'g/s', 0, 300, (b) => (b[0] & 2 ? w(b, 3) / 32 : null), 1]],
  0x67: [3, ['refri_1', 'Refrigerante, sensor 1', '°C', -40, 140, (b) => (b[0] & 1 ? b[1] - 40 : null), 0], ['refri_2', 'Refrigerante, sensor 2', '°C', -40, 140, (b) => (b[0] & 2 ? b[2] - 40 : null), 0]],
  0x68: [7, ['iat_11', 'Aire de admisión, B1S1', '°C', -40, 120, (b) => (b[0] & 1 ? b[1] - 40 : null), 0], ['iat_12', 'Aire de admisión, B1S2', '°C', -40, 120, (b) => (b[0] & 2 ? b[2] - 40 : null), 0]],
  0x6f: [3, ['turbo_in', 'Presión de entrada del compresor', 'kPa', 0, 255, (b) => (b[0] & 1 ? b[1] : null), 0]],
  0x70: [10, ['boost_ped', 'Presión de turbo pedida', 'kPa', 0, 400, (b) => (b[0] & 1 ? w(b, 1) / 32 : null), 0], ['boost', 'Presión de turbo real', 'kPa', 0, 400, (b) => (b[0] & 2 ? w(b, 3) / 32 : null), 0]],
  0x73: [5, ['escape_1', 'Presión de escape, banco 1', 'kPa', 0, 400, (b) => (b[0] & 1 ? w(b, 1) / 100 : null), 1]],
  0x78: [9, ['egt_11', 'Gases de escape, B1S1', '°C', 0, 1000, (b) => (b[0] & 1 ? w(b, 1) / 10 - 40 : null), 0], ['egt_12', 'Gases de escape, B1S2', '°C', 0, 1000, (b) => (b[0] & 2 ? w(b, 3) / 10 - 40 : null), 0]],
  0x7a: [7, ['dpf_dif', 'DPF, presión diferencial', 'kPa', -10, 100, (b) => (b[0] & 1 ? s16(w(b, 1)) / 100 : null), 2]],
  0x7c: [9, ['dpf_in', 'DPF, temperatura de entrada', '°C', 0, 1000, (b) => (b[0] & 1 ? w(b, 1) / 10 - 40 : null), 0]],
  0x7f: [13, ['horas', 'Tiempo total del motor', 'h', 0, 20000, (b) => (b[0] & 1 ? (b[1] * 16777216 + b[2] * 65536 + b[3] * 256 + b[4]) / 3600 : null), 1]],
  0x84: [1, ['temp_mult', 'Temperatura del múltiple', '°C', -40, 200, tmp(0), 0]],
  0x8e: [1, ['par_fric', 'Par por fricción', '%', -125, 130, (b) => b[0] - 125, 0]],
  0xa4: [4, ['vel_caja', 'Relación de la transmisión', ':1', 0, 6, (b) => (b[0] & 2 ? w(b, 2) / 1000 : null), 2]],
  0xa6: [4, ['odometro', 'Odómetro', 'km', 0, 999999, (b) => (b[0] * 16777216 + b[1] * 65536 + b[2] * 256 + b[3]) / 10, 1]],
};
// Largo de datos de los PID que se piden junto a otros aunque aquí no se muestren.
export const LARGO = { 0x00: 4, 0x01: 4, 0x02: 2, 0x03: 2, 0x12: 1, 0x13: 1, 0x1c: 1, 0x1d: 1, 0x1e: 1, 0x20: 4, 0x40: 4, 0x41: 4, 0x51: 1, 0x60: 4, 0x80: 4, 0xa0: 4, 0xc0: 4 };
export const largoDe = (pid) => PIDS[pid]?.[0] ?? LARGO[pid];

export const COMBUSTIBLE = ['No disponible', 'Gasolina', 'Metanol', 'Etanol', 'Diésel', 'Gas LP', 'Gas natural', 'Propano', 'Eléctrico', 'Dual gasolina', 'Dual metanol', 'Dual etanol', 'Dual gas LP', 'Dual gas natural', 'Dual propano', 'Dual eléctrico', 'Dual eléctrico y combustión', 'Híbrido gasolina', 'Híbrido etanol', 'Híbrido diésel', 'Híbrido eléctrico', 'Híbrido mixto', 'Híbrido regenerativo', 'Dual diésel'];
export const LAZO = { 1: 'Abierto: motor frío', 2: 'Cerrado: corrige con el sensor de oxígeno', 4: 'Abierto: por carga o desaceleración', 8: 'Abierto: por una falla', 16: 'Cerrado: con falla en un sensor' };
export const NORMA = { 1: 'OBD-II (CARB)', 2: 'OBD (EPA)', 3: 'OBD y OBD-II', 4: 'OBD-I', 5: 'Sin OBD', 6: 'EOBD', 7: 'EOBD y OBD-II', 8: 'EOBD y OBD', 9: 'EOBD, OBD y OBD-II', 10: 'JOBD', 11: 'JOBD y OBD-II', 12: 'JOBD y EOBD', 13: 'JOBD, EOBD y OBD-II', 28: 'OBD Brasil 1', 29: 'OBD Brasil 2', 30: 'KOBD', 31: 'IOBD I', 32: 'IOBD II' };

// Monitores de preparación (PID 01). [bit, nombre]
export const MON_CONT = [[0, 'Fallas de encendido'], [1, 'Sistema de combustible'], [2, 'Componentes']];
export const MON_GAS = [[0, 'Catalizador'], [1, 'Catalizador calentado'], [2, 'Sistema EVAP'], [3, 'Aire secundario'], [4, 'Refrigerante de A/C'], [5, 'Sensores de oxígeno'], [6, 'Calefactor de sensores de oxígeno'], [7, 'EGR o VVT']];
export const MON_DIE = [[0, 'Catalizador NMHC'], [1, 'NOx y SCR'], [3, 'Presión de turbo'], [5, 'Sensor de gases de escape'], [6, 'Filtro de partículas'], [7, 'EGR o VVT']];
export function monitores(b) {
  const diesel = !!(b[1] & 8);
  const r = MON_CONT.filter(([i]) => (b[1] >> i) & 1).map(([i, n]) => ({ nombre: n, listo: !((b[1] >> (i + 4)) & 1), continuo: true }));
  for (const [i, n] of diesel ? MON_DIE : MON_GAS) if ((b[2] >> i) & 1) r.push({ nombre: n, listo: !((b[3] >> i) & 1) });
  return { mil: !!(b[0] & 128), codigos: b[0] & 127, diesel, lista: r };
}

/** Todas las señales por id, para tableros y registros. */
export const SENALES = {};
for (const [pid, [largo, ...ss]] of Object.entries(PIDS)) for (const [id, nombre, unidad, min, max, fn, dec] of ss) SENALES[id] = { id, nombre, unidad, min, max, fn, dec, pid: +pid, largo };
