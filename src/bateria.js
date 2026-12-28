// La batería de los droides: cuánto gasta cada quien según lo que hace, en cuánto se carga y cómo sigue cuando nadie está viendo la
// oficina. Funciones puras, con pruebas; la página los mueve y los dibuja. El nivel va de 0 a 100 y el tiempo en segundos.
//
// Es de verdad: baja con lo que el droide hace (andar, llevar cosas, soldar…) y sube solo en su lugar de carga, rápido hasta RAPIDO y
// cada vez más despacio al final, como un celular. No gasta tokens: todo lo calcula la página.

export const BAJA = 25;                                  // de aquí para abajo busca dónde cargar
export const AHORRO = 10;                                // modo ahorro: va a la mitad y con la luz bajita
export const RAPIDO = 80;                                // hasta aquí carga rápido
export const LLENA = 99;                                 // con esto ya está llena
export const CON_ESTO = 60;                              // si lo necesitan a media carga, con esto ya sale
export const SE_ENCHUFA = 20, SE_DESENCHUFA = 85;        // ayudando a una sesión no se va a cargar: se enchufa ahí mismo
const FINAL = 0.35, K = (1 - FINAL) / (100 - RAPIDO);    // la última gota entra a la tercera parte de la velocidad

// dura = minutos de trabajo normal, de llena a BAJA · carga = minutos de BAJA a llena · vuelta = lo que calcula que gasta en una vuelta
// de limpieza (con el tiempo lo aprende) · terco = qué tan seguido no hace caso y sigue · confiado = qué tan seguido sale sin que le alcance
// · pronto = se va a cargar desde antes que los demás
export const BATERIA = {
  bb8:     { dura: 24, carga: 11, es: 'Buena y pareja: le alcanza para una ronda completa' },
  r2:      { dura: 6, carga: 9, vuelta: 18, es: 'Vieja pero fiel: unas cuatro vueltas por carga' },
  mse:     { dura: 3.5, carga: 5, vuelta: 20, confiado: 0.12, es: 'Chiquita: se acaba pronto y se llena rápido' },
  bb9e:    { dura: 12, carga: 5, es: 'De la Primera Orden: potente y disciplinada' },
  bb9f:    { dura: 11, carga: 5, es: 'Como la de su gemelo, un poco más gastada' },
  c3po:    { dura: 10, carga: 6, pronto: 40, es: 'Se asusta y se va a cargar antes que nadie' },
  k2so:    { dura: 18, carga: 8, es: 'Militar: la más grande del taller y la que más tarda en llenarse' },
  r3a2:    { dura: 14, carga: 6, es: 'Hecha para aguantar el frío de Hoth' },
  chopper: { dura: 7, carga: 7, terco: 0.6, es: 'Vieja y remendada. No le gusta aceptar que se le acaba' },
  deo:     { dura: 9, carga: 4, es: 'Ligera: se llena en un momento' },
};
// Cuánto gasta cada cosa, contra el trabajo normal
export const GASTA = { nada: 0, quieto: 0.4, anda: 1, tubo: 0.55, lleva: 1.3, trabaja: 1.3, patrulla: 0.63, agente: 0.14 };

const tope = (n) => Math.max(0, Math.min(100, n));
const ritmo = (q, fuerza) => (RAPIDO - BAJA + Math.log(1 / FINAL) / K) / (q.carga * 60) * fuerza;   // % por segundo mientras va rápido
export const gastar = (n, oficio, seg, q) => tope(n - (100 - BAJA) / (q.dura * 60) * (GASTA[oficio] ?? GASTA.quieto) * seg * (n < AHORRO ? 0.6 : 1));
export function cargar(n, seg, q, fuerza = 1) {
  const f = ritmo(q, fuerza);
  if (n < RAPIDO) { const t = (RAPIDO - n) / f; if (seg <= t) return tope(n + f * seg); seg -= t; n = RAPIDO; }
  return tope(RAPIDO + (1 - (1 - K * (n - RAPIDO)) * Math.exp(-K * f * seg)) / K);
}
const ENCHUFADO = 0.35;                                  // enchufado mientras trabaja sube más despacio: también está gastando
export const avanzar = (n, oficio, seg, q) => (oficio === 'carga' ? cargar(n, seg, q) : oficio === 'enchufado' ? cargar(n, seg, q, ENCHUFADO) : gastar(n, oficio, seg, q));

// Cuántos segundos le faltan para llegar a `meta`, y cuántos le quedan antes de tener que ir a cargar
export function faltaPara(n, meta, q, fuerza = 1) {
  if (n >= meta) return 0;
  const f = ritmo(q, fuerza); let t = 0;
  if (n < RAPIDO) { t = (Math.min(meta, RAPIDO) - n) / f; n = RAPIDO; }
  return meta > RAPIDO ? t + Math.log((1 - K * (n - RAPIDO)) / (1 - K * (meta - RAPIDO))) / (K * f) : t;
}
export const leQueda = (n, q, oficio) => Math.max(0, n - BAJA) / ((100 - BAJA) / (q.dura * 60) * GASTA[oficio]);
export const enPalabras = (seg) => { const m = Math.ceil(seg / 60 - 0.15); return seg < 50 ? 'menos de un minuto' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`; };

export const colorBateria = (n) => (n < BAJA ? '#ff6b5b' : n < 50 ? '#ffd34d' : '#5dff7a');
export const pasoConBateria = (n) => (n < AHORRO ? 0.5 : n < BAJA ? 0.8 : 1);                    // con poca pila va más despacio

// ¿Le alcanza para ir, trabajar y regresar sin llegar en modo ahorro?
export const leAlcanza = (n, gasto) => n - gasto >= AHORRO;
// Entre una tarea y la siguiente: 'no' = sigue · 'si' = se va a cargar · 'terco' = debería, pero sigue (azar = de 0 a 1)
export const tocaCargar = (q, n, azar = 1) => (n >= (q.pronto || BAJA) ? 'no' : n > AHORRO && azar < (q.terco || 0) ? 'terco' : 'si');
// A quién mandar con una sesión: primero los que traen buena pila (de esos, el que lleva más sin trabajar); si no, el más cargado
export const ordenParaTrabajar = (lista, nivel, ultimo) => lista.slice().sort((a, b) => (nivel(b) >= CON_ESTO) - (nivel(a) >= CON_ESTO) || (nivel(a) >= CON_ESTO ? ultimo(a) - ultimo(b) : nivel(b) - nivel(a)));

// Lo que siguió haciendo mientras no se veía la oficina, de minuto en minuto. m = en qué andaba:
//   patrulla / base (BB-8: sale, se cansa, carga y vuelve a salir; con la oficina cerrada se queda en su base)
//   agente / enchufado (ayudando a una sesión) · carga (en su lugar, descansando)
// `varia` hace que no todos los días sean iguales. No depende del azar: dos aparatos que abren a la misma hora sacan lo mismo.
export function mientrasNoSeVe(q, { n, m }, desde, hasta, abierta = () => true, varia = 1) {
  for (let t = desde; t < hasta; t += 60000) {
    const seg = Math.min(60, (hasta - t) / 1000);
    if (m === 'patrulla' || m === 'base') {
      if (!abierta(t)) m = 'base'; else if (m === 'base' && n >= LLENA) m = 'patrulla'; else if (m === 'patrulla' && n <= BAJA) m = 'base';
      n = m === 'base' ? cargar(n, seg, q) : gastar(n, 'patrulla', seg * varia, q);
    } else if (m === 'agente' || m === 'enchufado') {
      if (n <= SE_ENCHUFA) m = 'enchufado'; else if (n >= SE_DESENCHUFA) m = 'agente';
      n = avanzar(n, m, seg, q);
    } else n = cargar(n, seg, q);
  }
  return { n, m };
}
// Después de dar varias vueltas de limpieza, con `cada` segundos de carga entre una y otra
export function trasVueltas(q, n, vueltas, cada) {
  for (let i = 0; i < Math.min(vueltas, 8); i++) n = cargar(Math.max(BAJA, n - q.vuelta), cada, q);
  return n;
}
// Lo que gasta en cada vuelta lo aprende de las que va dando
export const aprende = (calculaba, gasto) => Math.max(6, Math.min(70, calculaba * 0.65 + gasto * 0.35));

// Lo guardado en el aparato puede venir de otra versión o estar incompleto: solo pasa lo que sirve
export function leerGuardado(v) {
  const sale = {};
  for (const [k, x] of Object.entries((v && typeof v === 'object' && v.q) || {})) if (BATERIA[k] && x && Number.isFinite(x.n)) sale[k] = { n: tope(x.n), m: String(x.m || 'carga'), g: Number.isFinite(x.g) ? Math.max(6, Math.min(70, x.g)) : 0 };
  return { t: v && Number.isFinite(v.t) ? v.t : 0, q: sale };
}

// Lo que dicen: baja = se va a cargar · llena = ya acabó · falta = lo llaman y no le alcanza · ahorro = se está apagando ·
// ayuda = le pasa corriente a otro · gracias = lo ayudaron · terco / confiado = no hace caso
export const DICE_BATERIA = {
  bb8: { baja: ['Bip… poca pila. A mi base', '¡Biiip! Me falta corriente'], llena: ['¡Bip-bip! Al cien', '♪ Pila llena. ¡A rodar!'], falta: ['Bip… primero cargo'], ahorro: ['Bup… modo ahorro…'], ayuda: ['¡Bip-bip! Te paso corriente'], gracias: ['¡Biip! Gracias'] },
  r2: { baja: ['Biiiu… poca pila'], llena: ['¡Bip-bup! Al cien'], falta: ['Bzzt. Todavía no me alcanza'], ahorro: ['Biiiuuu… bup…'], ayuda: ['¡Bip-bup! Toma de la mía'], gracias: ['¡Bip-bup biip! Gracias'] },
  mse: { baja: ['¡Iiik! ¡Poca pila!'], llena: ['¡Iiik! ¡Al cien!'], falta: ['Iik… todavía no'], ahorro: ['Iik… iik…'], ayuda: ['¡Iiik! ¡Toma, toma!'], gracias: ['¡Iiik! ¡Gracias, gracias!'], confiado: ['¡Iiik! ¡Sí llego, sí llego!'] },
  bb9e: { baja: ['Brrr. Energía insuficiente', 'Bip. Retirada táctica: a cargar'], llena: ['Bip. Energía al cien'], falta: ['Brrr. Sigo cargando'], ahorro: ['Brr… ahorro…'], ayuda: ['Bip. Levántate, soldado'], gracias: ['Bip. Esto nunca pasó'] },
  bb9f: { baja: ['Brrr. Me voy a cargar', '¡Bop! Poca pila'], llena: ['¡Bip-bop! Llena'], falta: ['Bip. Me falta pila'], ahorro: ['Brr… bop…'], ayuda: ['¡Brrr-bip! Te presto pila'], gracias: ['¡Brrr! Te debo una'] },
  c3po: { baja: ['¡Cielos! Me quedo sin energía', 'Con permiso, necesito recargarme'], llena: ['¡Qué alivio! Como nuevo'], falta: ['¡No! Me apagaría a medio pasillo'], ahorro: ['Me… apago… ¡qué tragedia!'], ayuda: ['¡Resista! Le comparto energía'], gracias: ['¡Creí que era mi fin! Gracias'] },
  k2so: { baja: ['Batería baja. No es opcional', 'Me voy a cargar. Sobrevivan sin mí'], llena: ['Cien por ciento. Ya pueden respirar'], falta: ['Con esto no llego ni a la puerta'], ahorro: ['Modo ahorro. Qué indigno'], ayuda: ['Calculé que esto pasaría. Toma'], gracias: ['No necesitaba ayuda. Gracias'] },
  r3a2: { baja: ['Biiip… se me enfría la pila', '¡Bip! A cargar'], llena: ['¡Biup! Al cien'], falta: ['Bip… todavía no'], ahorro: ['Bip… bup…'], ayuda: ['¡Biup-bip! Te paso corriente'], gracias: ['¡Biiip-bop! Gracias'] },
  chopper: { baja: ['¡Bah! Está bien, voy a cargar', 'Wah… ya, ya. A cargar'], llena: ['¡Wah wah! Al cien'], falta: ['¡Bah! Esta pila vieja…'], ahorro: ['Wah… no es nada…'], ayuda: ['¡Bah! Toma, y no digas nada'], gracias: ['¡Wah…! Yo podía solo'], terco: ['¡Bah! Todavía aguanto', '¡Wah! No necesito cargar'] },
  deo: { baja: ['Ne-necesito corriente', 'Me voy a ca-cargar'], llena: ['Pila lle-llena'], falta: ['To-todavía no'], ahorro: ['Me a-apago…'], ayuda: ['Te a-ayudo, amigo'], gracias: ['Gra-gracias'] },
};
