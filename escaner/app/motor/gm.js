// General Motors: cómo se numeran sus módulos y qué significan sus códigos de red.
// La misma numeración (SAE J2178) la usan la red vieja (Clase 2, J1850 VPW, hasta 2007), los códigos U1xxx, el dato 1A B0 de
// los módulos GMLAN y las direcciones 14DAxxF1 de los modelos 2020 en adelante.
import { hex } from './isotp.js';

const RANGO = [
  [0x0f, 'Tren motriz'], [0x17, 'Motor'], [0x1f, 'Transmisión'], [0x27, 'Chasis'], [0x2f, 'Frenos'], [0x37, 'Dirección'], [0x3f, 'Suspensión'], [0x47, 'Carrocería'],
  [0x5f, 'Bolsas de aire'], [0x6f, 'Tablero e información'], [0x7f, 'Luces'], [0x8f, 'Audio'], [0x97, 'Comunicación'], [0x9f, 'Clima'], [0xbf, 'Puertas, asientos y llave'], [0xc7, 'Antirrobo'], [0xcb, 'Batería de alto voltaje'],
];
const FIJO = {
  0x10: 'Motor (PCM)', 0x11: 'Motor (ECM)', 0x18: 'Transmisión (TCM)', 0x1a: 'Caja de transferencia 4x4', 0x28: 'Frenos ABS (EBCM)', 0x40: 'Carrocería (BCM)', 0x58: 'Bolsas de aire (SDM)',
  0x60: 'Tablero (IPC)', 0x80: 'Radio', 0x97: 'OnStar', 0xa0: 'Puerta del conductor', 0xa1: 'Puerta del pasajero',
};
/** Nombre de un módulo de GM por su número. */
export function nodo(n) {
  if (FIJO[n]) return FIJO[n];
  const r = RANGO.find(([hasta]) => n <= hasta);
  return r ? `${r[1]} (módulo ${hex(n)})` : `Módulo ${hex(n)}`;
}

/** Módulos de la Clase 2 que más se ven. El barrido completo prueba todos los números. */
const COMUNES = '10 18 1A 28 29 30 38 39 40 41 48 58 60 61 62 70 80 81 82 83 87 90 97 98 99 9A A0 A1 A2 A3 A4 A5 A6 A7 AC AD B0 B1 C0 C1 C2'.split(' ').map((x) => parseInt(x, 16));
export function candidatosClase2(completo = false) {
  const l = [...COMUNES];
  if (completo) for (let n = 0x10; n < 0xd0; n++) if (!l.includes(n)) l.push(n);
  return l.map((n) => ({ cab: `6C${hex(n)}F1`, rx: hex(n), nombre: nodo(n), bits: 0 }));
}

/**
 * Códigos U1000 a U1255: los tres dígitos son el número del módulo que dejó de hablar (U1064 = 64 = 40 en hexadecimal = carrocería).
 */
export function codigoDeRed(codigo) {
  const m = /^U1(\d{3})$/.exec(codigo);
  if (!m || +m[1] > 255) return null;
  const n = +m[1];
  if (n === 0 || n === 255) return ['Falla en la red que une a los módulos', 'Class 2 Communication Malfunction'];
  if (n < 0x10 || n > 0xcb) return null;
  return [`Sin comunicación con: ${nodo(n)}`, `Loss of Class 2 communication with module $${hex(n)}`];
}

/** Modelo probable a partir del VIN. Solo los que se reconocen sin duda; el usuario lo puede cambiar. */
export function modeloGm(vin, año) {
  const es = (re) => re.test(vin), c4 = vin[3], c5 = vin[4], c6 = vin[5];
  if (es(/^1G1F[W-Z]6S/)) return 'Chevrolet Bolt EV';
  if (es(/^[12]G1F/)) return 'Chevrolet Camaro';
  if (es(/^1G1Y/)) return 'Chevrolet Corvette';
  if (es(/^1G1Z/)) return 'Chevrolet Malibu';
  if (es(/^1G1R/)) return 'Chevrolet Volt';
  if (es(/^1G1P/) || (es(/^[13]G1B/) && año >= 2016)) return 'Chevrolet Cruze';
  const chica = c5 === 'S' || c5 === 'T', grande = c5 === 'C' || c5 === 'K';
  if (es(/^[123]GC/)) {
    if (chica) return año < 2004 ? 'Chevrolet S 10' : 'Chevrolet Colorado';
    if (c5 === 'G') return 'Chevrolet Express';
    if ((c4 === 'G' || c4 === 'H') && grande && año < 2011) return 'Chevrolet Silverado 2500';
    if (c4 === 'J' && grande && año < 2011) return 'Chevrolet Silverado 3500';
    if (año >= 2011 && /\d/.test(c4)) return 'Chevrolet Silverado 2500';
    return grande || año >= 2019 ? 'Chevrolet Silverado 1500' : null;
  }
  if (es(/^[123]GT/)) {
    if (chica) return año < 2004 ? null : 'GMC Canyon';
    if ((c4 === 'G' || c4 === 'H') && grande && año < 2011) return 'GMC Sierra 2500HD';
    if (año >= 2011 && /\d/.test(c4)) return 'GMC Sierra 2500HD';
    return grande || año >= 2019 ? 'GMC Sierra 1500' : null;
  }
  if (es(/^1GN[EFGL][CK]13/) || (es(/^1GNS[CK]/) && (año < 2021 ? 'ABC' : 'MNPRST').includes(c6))) return 'Chevrolet Tahoe';
  if (es(/^1GN[DE][ST]1[36]/) && año >= 2002 && año <= 2009) return 'Chevrolet Trailblazer';
  if (es(/^1GK[EFS][CK]/)) return 'GMC Yukon';
  if (es(/^1GY[EFS]/)) return 'Cadillac Escalade';
  return null;
}
