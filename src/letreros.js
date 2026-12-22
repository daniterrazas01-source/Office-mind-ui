// Los letreros de los cuartos. Cada uno tiene su tramo libre en la franja oscura de arriba de la pared, junto a su puerta
// (nunca encima de una puerta, una tele o el periférico). La letra tiene un tamaño mínimo en pantalla, así que al alejar
// la oficina el letrero ya no se encoge con ella: aquí se decide qué texto cabe en su tramo y de qué tamaño.
//
// de, a = dónde empieza y dónde acaba su tramo · y = su centro (pixeles del mapa, con medidas de antes; columna 0 = el
// cuerpo de en medio) · pega = a qué lado se arrima (hacia su puerta) · corto = el nombre para cuando no cabe completo

const arriba = 1016, abajo = 1448;   // la franja oscura de los cuartos de arriba y de abajo de los pasillos 4 y 5
export const TRAMOS = {
  'biblioteca':        { de: 2,    a: 78,   y: 152,  pega: 'der' },
  'escritorio':        { de: 162,  a: 238,  y: 152,  pega: 'der' },
  'internet':          { de: 338,  a: 414,  y: 152,  pega: 'der' },
  'sala de juntas':    { de: 146,  a: 250,  y: 211,  pega: 'izq', corto: 'JUNTAS' },
  'descanso':          { de: 260,  a: 350,  y: 211,  pega: 'der' },
  'calleros':          { de: 2,    a: 94,   y: 400,  pega: 'der', corto: 'CALLEROS' },
  'cerebro delta':     { de: 260,  a: 366,  y: 403,  pega: 'der', corto: 'CEREBRO' },
  'terrazas':          { de: 98,   a: 190,  y: 664,  pega: 'izq', corto: 'TERRAZAS' },
  'centro de pensado': { de: 322,  a: 398,  y: 664,  pega: 'der', corto: 'PENSADO' },
  'almacen':           { de: 434,  a: 500,  y: 664,  pega: 'der' },
  'noticias':          { de: 340,  a: 492,  y: 823,  pega: 'centro' },
  'periferico':        { de: 260,  a: 430,  y: 600,  pega: 'izq', corto: 'PERIFÉRICO' },
  'espacio-d':         { de: 98,   a: 174,  y: arriba, pega: 'izq', corto: 'LIBRE' },
  'espacio-e':         { de: 276,  a: 350,  y: arriba, pega: 'izq', corto: 'LIBRE' },
  'espacio-f':         { de: 434,  a: 510,  y: arriba, pega: 'izq', corto: 'LIBRE' },
  'agentes':           { de: 98,   a: 174,  y: abajo, pega: 'izq', corto: 'AGENTES' },
  'taller':            { de: 274,  a: 350,  y: abajo, pega: 'izq' },
  'espacio-h':         { de: 434,  a: 510,  y: abajo, pega: 'izq', corto: 'LIBRE' },
  'ampliacion':        { de: 98,   a: 238,  y: 1176, pega: 'izq', corto: 'AMPLIACIÓN' },
  // Ala oeste
  'ala-oeste':         { de: -366, a: -2,   y: 952,  pega: 'centro' },
  'servidores':        { de: -270, a: -204, y: arriba, pega: 'izq', corto: 'SERVIDORES' },
  'computo':           { de: -368, a: -306, y: arriba, pega: 'der', corto: 'CÓMPUTO' },   // al otro lado de la puerta de Servidores: es la misma sala
  'espacio-o2':        { de: -46,  a: 20,   y: arriba, pega: 'izq', corto: 'OESTE 2' },
  'oeste-4':           { de: -128, a: 0,    y: 1176, pega: 'centro', corto: 'OESTE 4' },
  'oeste-5':           { de: -270, a: -208, y: abajo, pega: 'izq', corto: 'OESTE 5' },
  'taller 2':          { de: -46,  a: 20,   y: abajo, pega: 'izq' },
  // Ala este
  'ala-este':          { de: 514,  a: 862,  y: 952,  pega: 'centro' },
  'espacio-e1':        { de: 594,  a: 656,  y: arriba, pega: 'izq', corto: 'ESTE 1' },
  'espacio-e2':        { de: 818,  a: 878,  y: arriba, pega: 'izq', corto: 'ESTE 2' },
  'este-3':            { de: 512,  a: 640,  y: 1176, pega: 'centro', corto: 'ESTE 3' },
  'este-4':            { de: 736,  a: 864,  y: 1176, pega: 'centro', corto: 'ESTE 4' },
  'espacio-e5':        { de: 594,  a: 656,  y: abajo, pega: 'izq', corto: 'ESTE 5' },
  'espacio-e6':        { de: 818,  a: 878,  y: abajo, pega: 'izq', corto: 'ESTE 6' },
  'diseno':            { de: 884,  a: 1094, y: 952,  pega: 'centro', corto: 'DIBUJO Y DISEÑO' },   // antes de la pantalla grande
  'espacio-e11':       { de: 962,  a: 1024, y: abajo, pega: 'izq', corto: 'ESTE 11' },
  'diseno aux 3':      { de: 1186, a: 1246, y: abajo, pega: 'izq', corto: 'AUX 3' },
};

const LETRA = 4.2, MINIMA = 9;          // tamaño de la letra: en pixeles del mapa y el mínimo en pantalla
const LADOS = 5.2, CANTOS = 3.6;        // marco y relleno del letrero (los dos lados juntos), en pixeles del mapa
const FRANJA = 17;                      // lo alto de la franja oscura
const RENGLON = 1.2;

// Qué texto poner y de qué tamaño. `em`: cuánto mide de ancho cada letra (con su separación) por cada pixel de tamaño.
export function acomodarLetrero(sitio, texto, escala, em = 0.65) {
  const ancho = (sitio.a - sitio.de) * escala - LADOS * escala, quiere = Math.max(MINIMA, LETRA * escala);
  const partes = String(texto).split(' · ');
  const opciones = [[String(texto)]];
  if (partes.length === 2) opciones.push(partes);
  if (sitio.corto) opciones.push([sitio.corto]);
  let mejor = null;
  for (const renglones of opciones) {
    const letras = Math.max(...renglones.map((r) => r.length));
    const letra = Math.min(quiere, ancho / (letras * em));
    if (renglones.length > 1 && letra * RENGLON * 2 + CANTOS * escala > FRANJA * escala) continue;   // dos renglones no caben a lo alto
    if (!mejor || letra > mejor.letra) mejor = { renglones, letra, letras };
    if (letra >= quiere * 0.92) break;                         // el primero que cabe casi a su tamaño
  }
  const mide = mejor.letras * em * mejor.letra + LADOS * escala, de = sitio.de * escala, a = sitio.a * escala;
  const izquierda = sitio.pega === 'izq' ? de : sitio.pega === 'der' ? a - mide : (de + a - mide) / 2;
  return { texto: mejor.renglones.join('\n'), letra: mejor.letra, izquierda, ancho: mide };
}
