// Cómo llama HP Tuners a cada canal: número, nombre y unidad, sacados de exportaciones reales del VCM Scanner.
// En los canales marcados (SAE) su número es el mismo del dato de OBD2, en decimal (12 = 0C, las RPM).
const F = (v) => v * 1.8 + 32, C = (v) => (v - 32) / 1.8, por = (k) => [(v) => v * k, (v) => v / k];
const PSI = por(0.1450377), MPH = por(0.6213712), LBM = por(0.1322774), LBF = por(0.7375621);
// id de Sonda: [número, nombre, unidad, de Sonda a VCM, de VCM a Sonda]
export const VCM = {
  rpm: [12, 'Engine RPM (SAE)', 'rpm'], velocidad: [13, 'Vehicle Speed (SAE)', 'mph', ...MPH], map: [11, 'Intake Manifold Absolute Pressure (SAE)', 'psi', ...PSI],
  tps: [17, 'Throttle Position (SAE)', '%'], maf: [16, 'Mass Airflow (SAE)', 'lb/min', ...LBM], avance: [14, 'Timing Advance (SAE)', '°'],
  refrigerante: [5, 'Engine Coolant Temp (SAE)', '°F', F, C], iat: [15, 'Intake Air Temp (SAE)', '°F', F, C],
  ajc1: [6, 'Short Term Fuel Trim Bank 1 (SAE)', '%'], ajl1: [7, 'Long Term Fuel Trim Bank 1 (SAE)', '%'], ajc2: [8, 'Short Term Fuel Trim Bank 2 (SAE)', '%'], ajl2: [9, 'Long Term Fuel Trim Bank 2 (SAE)', '%'],
  o2v_B1S1: [20, 'O2 Voltage B1S1 (SAE)', 'V'], o2v_B2S1: [24, 'O2 Voltage B2S1 (SAE)', 'V'],
  knock: [2630, 'Knock Retard', '°'], iny1: [6200, 'Injector Pulse Width Avg. Bank 1', 'ms'], iny2: [6201, 'Injector Pulse Width Avg. Bank 2', 'ms'],
  paceite: [2120, 'Engine Oil Pressure', 'psi', ...PSI], par_nm: [2701, 'Delivered Engine Torque', 'lb·ft', ...LBF], cambio: [4120, 'Trans Current Gear', ''], aire_cil: [2321, 'Cylinder Airmass', 'g'],
  lambda_ped: [6010, 'Equivalence Ratio Commanded', 'λ'],
};
const POR_NUM = new Map(Object.entries(VCM).map(([id, x]) => [x[0], [id, x]]));
const MIO = { rpm: ['RPM del motor', 'rpm'], velocidad: ['Velocidad', 'km/h'], map: ['Presión del múltiple (MAP)', 'kPa'], tps: ['Posición del acelerador (TPS)', '%'], maf: ['Flujo de aire (MAF)', 'g/s'], avance: ['Avance de encendido', '°'], refrigerante: ['Temperatura del refrigerante', '°C'], iat: ['Temperatura del aire de admisión', '°C'], ajc1: ['Ajuste corto de combustible, banco 1', '%'], ajl1: ['Ajuste largo de combustible, banco 1', '%'], ajc2: ['Ajuste corto de combustible, banco 2', '%'], ajl2: ['Ajuste largo de combustible, banco 2', '%'], o2v_B1S1: ['Sensor de oxígeno B1S1', 'V'], o2v_B2S1: ['Sensor de oxígeno B2S1', 'V'], knock: ['Knock (avance que quita)', '°'], iny1: ['Pulso de inyectores, banco 1', 'ms'], iny2: ['Pulso de inyectores, banco 2', 'ms'], paceite: ['Presión de aceite', 'kPa'], par_nm: ['Par del motor', 'Nm'], cambio: ['Cambio puesto', ''], aire_cil: ['Aire por cilindro', 'g'], lambda_ped: ['Lambda pedida', 'λ'] };
const ATRAS = { '°F': C, psi: PSI[1], mph: MPH[1], 'lb/min': LBM[1], 'lb·ft': LBF[1] };
/** Al revés: un canal del Scanner, con el nombre y la unidad de Sonda. La unidad manda: el Scanner exporta en lo que el tuner tenga configurado. */
export function deVcm(num, nombre, unidad) {
  const x = POR_NUM.get(num); if (!x) return null;
  const [id] = x, [mio, mu] = MIO[id];
  const fn = (unidad !== mu && ATRAS[unidad]) || ((v) => v);
  return { id, nombre: mio, unidad: mu, fn, escalon: id === 'cambio' };
}
