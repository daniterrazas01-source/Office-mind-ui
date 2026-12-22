// El nombre del monito: el tema de la conversación, no el saludo con el que empezó, y sin palabras cortadas a la mitad.

const LARGO = 20;
const SALUDO = /^(?:hola|oye|hey|ey|bueno|buenas(?: tardes| noches)?|buenos dias|que (?:onda|tal|hubo)|como estas|ok|a ver|mira|claude|cloud|claudio|porfa(?:vor|s)?|por favor)(?![\p{L}\p{N}])/iu;
const RODEO = /^(?:se me hace|me gustaria|me puedes|quisiera|quiero|necesito|puedes|podrias|ayudame|vamos|hay|tengo una (?:duda|pregunta)|una (?:duda|pregunta)|creo|pues|primero|que|a|con|de|sobre|es)(?![\p{L}\p{N}])/iu;
const COLGADAS = /^(?:de|del|la|el|los|las|lo|y|e|o|en|para|con|sin|a|al|por|un|una|que|su|mi|tu|sobre|entre|·|-|—|\+|&)$/iu;
const SIGNOS = /^[\s¿?¡!.,;:…"'()-]+/u;
const sinAcentos = (t) => t.normalize('NFC').replace(/[áéíóúüÁÉÍÓÚÜ]/g, (c) => 'aeiouuAEIOUU'['áéíóúüÁÉÍÓÚÜ'.indexOf(c)]);   // letra por letra: no cambia el largo

// "Oye, Claude, me gustaría que revises la tarea" -> "revises la tarea". Si era puro saludo, ''.
// Un título que no empieza con saludo ("Claude chat widgets") se queda igual.
export function sinSaludo(texto) {
  const entero = String(texto ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  let t = entero.replace(SIGNOS, ''), saludo = false;
  if (/^(?:claude|cloud)\s+[\p{L}\p{N}]/iu.test(t)) return entero;
  for (let m; (m = SALUDO.exec(sinAcentos(t))); saludo = true) t = t.slice(m[0].length).replace(SIGNOS, '');
  if (!saludo) return entero;
  for (let m; (m = RODEO.exec(sinAcentos(t)));) t = t.slice(m[0].length).replace(SIGNOS, '');
  t = t.replace(/[\s….,]+$/u, '');
  return t && t[0].toUpperCase() + t.slice(1);
}

// Las palabras completas que caben, sin dejar colgando un "de" o un "para".
export function nombreCorto(titulo, largo = LARGO) {
  const palabras = String(titulo ?? '').replace(/\s+/g, ' ').trim().split(' ');
  if (palabras.join(' ').length <= largo) return palabras.join(' ');
  const van = [];
  for (const p of palabras) { if ([...van, p].join(' ').length > largo) break; van.push(p); }
  if (!van.length) return palabras[0].slice(0, largo - 1) + '…';
  while (van.length > 1 && COLGADAS.test(van[van.length - 1])) van.pop();
  return van.join(' ').replace(/[,;:.·-]+$/u, '').trim();
}

// El nombre de una sesión que llega del relevo. `fijos`: los que tú pusiste a mano en config/oficina.json.
export function nombreDeSesion(r, fijos = {}) {
  if (fijos[r.id]) return fijos[r.id];
  if (!r.titulo) return r.nombre;                       // sin título no hay de dónde sacar el tema
  return nombreCorto(sinSaludo(r.titulo) || r.proyecto || 'Sesión nueva');
}
