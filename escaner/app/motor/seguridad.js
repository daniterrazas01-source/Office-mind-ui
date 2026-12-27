// Candado del motor: lo que esta app puede mandar a un carro.
// Todo es lectura; lo único que modifica algo es borrar códigos, y pide autorización explícita.
// Escribir, codificar, mover actuadores o reprogramar queda fuera a propósito: con un adaptador
// clon, una conexión que se corta a media escritura puede dejar un módulo inservible.

export const LECTURA = {
  0x01: 'datos en vivo', 0x02: 'cuadro congelado', 0x03: 'códigos guardados', 0x05: 'sensores de oxígeno',
  0x06: 'pruebas a bordo', 0x07: 'códigos pendientes', 0x09: 'información del vehículo', 0x0a: 'códigos permanentes',
  0x12: 'cuadro congelado (KWP)', 0x13: 'códigos (KWP)', 0x17: 'estado de códigos (KWP)', 0x18: 'códigos por estado (KWP)',
  0x19: 'códigos (UDS)', 0x1a: 'identificación (KWP)', 0x21: 'dato local', 0x22: 'dato por identificador',
  0x3e: 'presencia', 0xa9: 'códigos (GM)',
  // Le piden a la computadora que junte varios datos y los mande sola. Es una lista en su memoria: se olvida al apagar.
  0x2c: 'armar paquete de datos', 0xaa: 'recibir paquetes de datos (GM)',
};
export const BORRADO = { 0x04: 'borrar códigos del motor', 0x14: 'borrar códigos del módulo' };

export class Prohibido extends Error {}

/** clase2: la red vieja de GM (J1850 VPW), donde 3C lee un bloque de identificación. En las demás redes ese número no es lectura. */
export function revisar(bytes, permisoBorrar = false, clase2 = false) {
  const s = bytes[0];
  if (s in LECTURA) return true;
  if (clase2 && s === 0x3c && bytes.length === 2) return true;
  if (s === 0x10 && bytes.length === 2 && (bytes[1] === 0x01 || bytes[1] === 0x81)) return true;
  if (s in BORRADO) {
    if (permisoBorrar) return true;
    throw new Prohibido('Borrar códigos necesita confirmación.');
  }
  throw new Prohibido(`El servicio ${s?.toString(16).toUpperCase().padStart(2, '0')} modifica el carro y esta app no lo manda.`);
}

// En la terminal: comandos AT que cambian el adaptador de forma permanente o mandan tramas libres.
export const AT_PROHIBIDOS = /^(ATPP|ATSD|ATBRD|ATBRT|AT@3|ATMA|STP?X|STSN|STWBR|STSBR|STRST|STDFU|ATCAF0|ATBI|ATR0|STCAF)/;
