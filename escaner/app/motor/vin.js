// Marca, país y año a partir del VIN. El WMI (3 primeros caracteres) decide el grupo de módulos.
const W = {};
const pon = (grupo, marca, lista) => { for (const w of lista.split(' ')) W[w] = [grupo, marca]; };
pon('toyota', 'Toyota', 'JT 2T1 2T3 4T1 4T3 4T4 5TD 5TE 5TF 5TB 5YF 3TM 3TY 3MY MHF MR0 MR2 8AJ 9BR 7MU SB1 NMT VNK LFM LVG'); pon('toyota', 'Lexus', 'JTH JTJ 2T2 58A'); pon('toyota', 'Scion', 'JTK JTL');
pon('nissan', 'Nissan', 'JN 1N4 1N6 3N1 3N6 3N8 5N1 VSK SJN 94D MNT MDH LGB VWA'); pon('nissan', 'Infiniti', 'JNK JNR 5N3 3PC');
pon('vag', 'Volkswagen', '3VW 3VV 1VW 1V2 WVW WVG WV1 WV2 WV3 9BW 8AW AAV LSV LFV XW8 MEX'); pon('vag', 'Audi', 'WAU WA1 WUA TRU'); pon('vag', 'SEAT', 'VSS'); pon('vag', 'Skoda', 'TMB'); pon('vag', 'Porsche', 'WP0 WP1');
pon('ford', 'Ford', '1F 2F 3F WF0 9BF 8AF MAJ NM0 6FP 1ZV MNC MNB LVS MPB'); pon('ford', 'Lincoln', '1LN 2LM 3LN 3LM 5LM 5LT 5LD 2L'); pon('ford', 'Mercury', '1ME 2ME 3ME 4M2 1MR 2MR');
pon('gm', 'Chevrolet', '1G1 1GC 1GN 1GB 1GA 2G1 2GC 2GN 2GB 2CN 3G1 3GN 3GC 3GB 6G1 6G3 KL1 KL7 KL8 LSG 9BG 8AG MA6 LZW 8LB 93C'); pon('gm', 'GMC', '1GK 1GT 1GJ 1GD 2GK 2GT 2CT 3GK 3GT 3GD'); pon('gm', 'Cadillac', '1G6 1GY 2G6 3GY'); pon('gm', 'Buick', '1G4 2G4 3G4 5GA KL4 3G5 LRB'); pon('gm', 'Pontiac', '1G2 2G2 3G2 3G7 2CK 6G2 KL2'); pon('toyota', 'Pontiac', '5Y2' /* el Vibe es un Toyota Matrix */); pon('gm', 'Saturn', '1G8 5GZ 3GS'); pon('gm', 'Oldsmobile', '1G3 2G3 1GH'); pon('gm', 'Hummer', '5GR 5GT 5GN'); pon('gm', 'Opel', 'W0L W0V');
pon('chrysler', 'Chrysler', '1C3 2A4 2A8 2C3 2C4 1A4 1A8 3A4 3A8 3C4'); pon('chrysler', 'Dodge', '1B3 1B4 1B7 1D3 1D4 1D5 1D7 1D8 2B3 2B4 2B7 2D3 2D4 2D7 2D8 3B3 3B7 3D3 3D4 3D7 3C3'); pon('chrysler', 'Jeep', '1J4 1J8 1C4 1JC 3C4 ZAC 988'); pon('chrysler', 'Ram', '1C6 2C7 3C6 3C7 1D6'); pon('chrysler', 'Fiat', 'ZFA 9BD 3C3 8AP'); pon('chrysler', 'Alfa Romeo', 'ZAR ZAS'); pon('chrysler', 'Maserati', 'ZAM');
pon('honda', 'Honda', 'JHM JHL 1HG 2HG 2HK 3HG 5FN 5FP 5J6 19X 3CZ 3HJ MRH LUC LHG 93H SHH SHS 7FA'); pon('honda', 'Acura', 'JH4 19U 19V 5J8 2HN 5FR');
pon('hyundai', 'Hyundai', 'KMH KM8 KMF 5NP 5NM 5NT MAL TMA 9BH NLH 7YA LBE'); pon('hyundai', 'Kia', 'KNA KND KNC 5XX 5XY 3KP U5Y U6Y 9UW LJD'); pon('hyundai', 'Genesis', 'KMT KMU');
pon('mazda', 'Mazda', 'JM1 JM3 JM7 JMZ 3MZ 3MD 3MV 4F2 4F4 1YV 7MM MM8 MM7');
pon('bmw', 'BMW', 'WBA WBS WBX WBY WB1 5UX 5UM 5YM 4US 3MW 3MF 98M'); pon('bmw', 'MINI', 'WMW WMZ');
pon('mercedes', 'Mercedes-Benz', 'WDB WDC WDD WDF 4JG 55S W1K W1N W1V W1Y WD3 WD4 8AC 9BM'); pon('mercedes', 'Smart', 'WME');
pon('subaru', 'Subaru', 'JF1 JF2 4S3 4S4 4S6'); pon('mitsubishi', 'Mitsubishi', 'JA3 JA4 JMY JMB MMB MMC ML3 4A3 4A4 6MM MK2'); pon('suzuki', 'Suzuki', 'JS2 JS3 JSA MA3 TSM MBH MHY JS4');
pon('renault', 'Renault', 'VF1 VF6 93Y 8A1 9FB KNM MEE'); pon('renault', 'Dacia', 'UU1'); pon('peugeot', 'Peugeot', 'VF3 8AD 936 VR3'); pon('peugeot', 'Citroën', 'VF7 VR7 935');
pon('volvo', 'Volvo', 'YV1 YV4 7JR LYV'); pon('volvo', 'Polestar', 'LPS YSM'); pon('jaguar', 'Jaguar', 'SAJ SAD'); pon('jaguar', 'Land Rover', 'SAL');
pon('mg', 'MG', 'LSJ SDP'); pon('chinas', 'BYD', 'LGX LC0'); pon('chinas', 'Chery', 'LVV LVT LNN'); pon('chinas', 'JAC', 'LJ1 LJ8 3GA'); pon('chinas', 'GWM / Haval', 'LGW'); pon('chinas', 'Changan', 'LS4 LS5 LS6'); pon('chinas', 'GAC', 'LMG LNA'); pon('chinas', 'Geely', 'LB3 L6T LLV');

export const GRUPOS = {
  toyota: 'Toyota, Lexus', ford: 'Ford, Lincoln', vag: 'Volkswagen, Audi, SEAT', gm: 'Chevrolet, GMC, Cadillac, Buick, Pontiac', nissan: 'Nissan, Infiniti',
  chrysler: 'Chrysler, Dodge, Jeep, Ram, Fiat', honda: 'Honda, Acura', hyundai: 'Hyundai, Kia', mazda: 'Mazda', bmw: 'BMW, MINI', mercedes: 'Mercedes-Benz',
  renault: 'Renault, Dacia', peugeot: 'Peugeot, Citroën', mitsubishi: 'Mitsubishi', suzuki: 'Suzuki', subaru: 'Subaru', volvo: 'Volvo', jaguar: 'Jaguar, Land Rover', mg: 'MG', chinas: 'BYD, Chery, JAC, Haval, Changan',
};
const PAIS = [[/^[145]/, 'Estados Unidos'], [/^2/, 'Canadá'], [/^3/, 'México'], [/^J/, 'Japón'], [/^K/, 'Corea del Sur'], [/^L/, 'China'], [/^W/, 'Alemania'], [/^9[3-9A-E]/, 'Brasil'], [/^8[A-E]/, 'Argentina'], [/^S[A-M]/, 'Reino Unido'], [/^V[F-R]/, 'Francia'], [/^V[S-W]/, 'España'], [/^Z/, 'Italia'], [/^M[A-E]/, 'India'], [/^M[L-R]/, 'Tailandia'], [/^Y[S-W]/, 'Suecia'], [/^T[J-P]/, 'República Checa'], [/^T[R-V]/, 'Hungría'], [/^U/, 'Rumania'], [/^N/, 'Turquía']];
const AÑOS = 'ABCDEFGHJKLMNPRSTVWXY123456789';
const PESO = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];
const VAL = (c) => (/\d/.test(c) ? +c : { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9, S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9 }[c]);

export function leerVin(vin) {
  vin = (vin || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (vin.length !== 17 || /[IOQ]/.test(vin)) return null;
  const [grupo, marca] = W[vin.slice(0, 3)] || W[vin.slice(0, 2)] || [null, null];
  let año = null;
  const i = AÑOS.indexOf(vin[9]);
  if (i >= 0) {
    año = 1980 + i;
    // En Norteamérica el 7.º carácter dice el ciclo: letra = 2010 en adelante. Fuera de ahí, lo más reciente posible.
    const limite = new Date().getFullYear() + 1;
    if (/^[1-5]/.test(vin) ? /[A-Z]/.test(vin[6]) : año + 30 <= limite) año += 30;
    if (año > limite) año -= 30;
  }
  const suma = [...vin].reduce((a, c, k) => a + VAL(c) * PESO[k], 0) % 11;
  return { vin, grupo, marca, año, pais: PAIS.find(([r]) => r.test(vin))?.[1] || null, planta: vin[10], digitoOk: vin[8] === (suma === 10 ? 'X' : String(suma)), norteamerica: /^[1-5]/.test(vin) };
}
