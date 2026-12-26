// Cruza códigos, datos en vivo, pruebas internas y monitores para decir qué está pasando.
// Solo afirma lo que los datos sostienen; cada hallazgo trae su porqué.
import { guiaDe } from './guias.js';

const n1 = (x) => (Math.round(x * 10) / 10).toLocaleString('es-MX');

export function diagnosticar({ v = {}, codigos = {}, pruebas = [], mon = null, voltaje = null, modulos = [], norteAmerica = true }) {
  const r = [];
  const mas = (nivel, titulo, porque, revisar = []) => r.push({ nivel, titulo, porque, revisar });
  const todos = [...(codigos.guardados || []), ...(codigos.pendientes || [])].map((x) => x.codigo);
  const hay = (re) => todos.some((c) => re.test(c));
  const andando = (v.rpm ?? 0) > 400;
  const volt = voltaje ?? v.volt_ecu;

  if (volt != null) {
    if (andando && volt < 13) mas('grave', 'El alternador no está cargando bien', `Con el motor encendido hay ${n1(volt)} V. Lo normal es de 13.5 a 14.8 V.`, ['Banda del alternador', 'Bornes y tierras', 'Alternador']);
    else if (andando && volt > 15.2) mas('grave', 'Voltaje de carga demasiado alto', `Hay ${n1(volt)} V. Arriba de 15 V se dañan módulos y batería.`, ['Regulador del alternador']);
    else if (!andando && volt < 12) mas('aviso', 'Batería muy descargada', `Con el motor apagado hay ${n1(volt)} V. Una batería cargada tiene 12.6 V.`, ['Cargar y probar la batería', 'Consumos con el carro apagado']);
  }
  for (const b of [1, 2]) {
    const l = v[`ajl${b}`], c = v[`ajc${b}`];
    if (l == null) continue;
    const t = l + (c ?? 0);
    if (l > 10 || t > 18) mas(l > 18 ? 'grave' : 'aviso', `Mezcla pobre en el banco ${b}`, `La computadora está agregando ${n1(l)} % de gasolina de forma permanente. Lo normal es menos de ±8 %.`, ['Fugas de vacío', 'Sensor MAF sucio', 'Presión de combustible']);
    else if (l < -10 || t < -18) mas(l < -18 ? 'grave' : 'aviso', `Mezcla rica en el banco ${b}`, `La computadora está quitando ${n1(-l)} % de gasolina de forma permanente.`, ['Filtro de aire', 'Inyector goteando', 'Válvula de purga pegada', 'Regulador de presión']);
  }
  if (v.refrigerante != null) {
    if (v.refrigerante <= -38) mas('grave', 'Sensor de temperatura del motor desconectado', 'Marca −40 °C, que es lo que se lee cuando no hay señal.', ['Conector del sensor']);
    else if (v.refrigerante > 110) mas('grave', 'Motor sobrecalentado', `Está a ${n1(v.refrigerante)} °C. Apágalo y déjalo enfriar.`, ['Nivel de anticongelante', 'Ventilador', 'Termostato']);
    else if (v.refrigerante < 72 && (v.encendido ?? 0) > 900) mas('aviso', 'El motor no llega a su temperatura', `Lleva ${Math.round(v.encendido / 60)} minutos encendido y va en ${n1(v.refrigerante)} °C.`, ['Termostato pegado abierto', 'Nivel de anticongelante']);
  }
  if (v.iat != null && v.iat <= -38) mas('aviso', 'Sensor de aire de admisión desconectado', 'Marca −40 °C.', ['Conector del MAF o del sensor IAT']);
  if (!andando && v.map != null && v.baro != null && (v.rpm ?? 0) === 0 && Math.abs(v.map - v.baro) > 8) mas('aviso', 'El sensor MAP no coincide con la presión del ambiente', `Con el motor apagado marca ${v.map} kPa y afuera hay ${v.baro} kPa.`, ['Sensor MAP y su manguera']);

  const cil = pruebas.filter((p) => p.cilindro && p.tid === 0x0b && p.valor > 0).sort((a, b) => b.valor - a.valor);
  const suma = cil.reduce((a, p) => a + p.valor, 0);
  if (suma >= 8) {
    const [p] = cil;
    if (p.valor / suma > 0.7) mas(p.valor > 30 ? 'grave' : 'aviso', `Las fallas de encendido vienen del cilindro ${p.cilindro}`, `En los últimos viajes lleva ${p.valor} de ${suma} fallas contadas.`, ['Cambia la bobina de lugar para confirmar', 'Bujía', 'Inyector', 'Compresión']);
    else mas('aviso', 'Hay fallas de encendido repartidas en varios cilindros', `${suma} fallas entre ${cil.length} cilindros: apunta a algo común a todos.`, ['Bujías', 'Fugas de vacío', 'Presión de combustible']);
  }
  const reprobadas = pruebas.filter((p) => !p.paso && !p.cilindro);
  const cat = reprobadas.find((p) => p.id >= 0x21 && p.id <= 0x24);
  if (cat) mas('grave', `El catalizador reprobó su prueba (banco ${cat.id - 0x20})`, `Obtuvo ${cat.valor} y el máximo permitido es ${cat.max}.`, hay(/^P03/) ? ['Primero arregla las fallas de encendido', 'Luego vuelve a medir'] : ['Fugas de escape', 'Sensor de oxígeno trasero', 'Catalizador']);
  for (const p of reprobadas.filter((x) => x !== cat).slice(0, 4)) mas('aviso', `Prueba interna reprobada: ${p.monitor}`, `Obtuvo ${p.valor}${p.unidad && ' ' + p.unidad}; el rango es de ${p.min} a ${p.max}.`, []);

  if (mon) {
    const faltan = mon.lista.filter((m) => !m.listo);
    const reciente = (v.calent != null && v.calent < 8) || (v.km_borrado != null && v.km_borrado < 80);
    if (faltan.length >= 2 && reciente && !mon.mil) mas('aviso', 'Alguien borró códigos hace poco', `Van ${v.km_borrado != null ? v.km_borrado.toLocaleString('es-MX') + ' km' : v.calent + ' calentamientos'} desde el último borrado y faltan ${faltan.length} monitores. Las fallas pueden volver.`, ['Si vas a comprar este carro, pide manejarlo unos días y vuelve a escanear']);
    else if (faltan.length > (norteAmerica ? 1 : 2)) mas('info', 'Todavía no está listo para verificar', `Faltan por completar: ${faltan.map((m) => m.nombre.toLowerCase()).join(', ')}.`, ['Maneja con normalidad varios días: ciudad, carretera y arranques en frío']);
  }
  if (v.km_mil > 0) mas(v.km_mil > 1000 ? 'aviso' : 'info', 'Tiempo con Check Engine prendido', `Se han recorrido ${v.km_mil.toLocaleString('es-MX')} km con la luz encendida.`, []);

  const us = modulos.flatMap((m) => m.codigos || []).filter((c) => c.codigo?.[0] === 'U').length;
  if (us >= 4) mas('aviso', 'Muchos códigos de comunicación a la vez', `Hay ${us} códigos U en distintos módulos. Suele ser voltaje bajo o una tierra, no varios módulos dañados.`, ['Batería y bornes', 'Tierras de carrocería', 'Fusibles']);
  if (hay(/^P0(171|174)$/) && hay(/^P030/)) mas('info', 'La mezcla pobre puede ser la causa de las fallas de encendido', 'Aparecen juntas. Arregla primero la mezcla y vuelve a revisar.', []);
  if (hay(/^P04[23]0$/) && hay(/^P03/)) mas('info', 'Arregla el encendido antes de tocar el catalizador', 'Las fallas de encendido dañan el catalizador y también lo hacen ver peor de lo que está.', []);
  for (const c of [...new Set(todos)]) if (guiaDe(c)?.manejar === 'no') mas('grave', `No manejes el carro con el código ${c}`, guiaDe(c).que, guiaDe(c).revisar.slice(0, 3));

  const orden = { grave: 0, aviso: 1, info: 2 };
  return r.sort((a, b) => orden[a.nivel] - orden[b.nivel]);
}

/** Calificación general para el encabezado del reporte. */
export function resumen({ hallazgos, codigos, modulos = [], leyo = true, sordos = 0 }) {
  // Silencio no es salud: si no se oyó al carro no se puede decir que esté bien.
  if (!leyo) return { nivel: 'aviso', texto: 'No se pudo leer el carro' };
  const n = new Set([...(codigos?.guardados || []), ...(codigos?.pendientes || [])].map((x) => x.codigo)).size;
  const m = modulos.reduce((a, x) => a + (x.codigos?.length || 0), 0);
  const graves = hallazgos.filter((h) => h.nivel === 'grave').length;
  if (graves) return { nivel: 'grave', texto: graves === 1 ? 'Hay un problema que atender ya' : `Hay ${graves} problemas que atender ya` };
  if (n || hallazgos.some((h) => h.nivel === 'aviso')) return { nivel: 'aviso', texto: 'Hay detalles por revisar' };
  if (m) return { nivel: 'aviso', texto: 'El motor está bien; hay códigos en otros módulos' };
  if (sordos) return { nivel: 'aviso', texto: 'Motor sin fallas. Los demás módulos no se pudieron revisar' };
  return { nivel: 'bien', texto: 'Sin fallas detectadas' };
}
