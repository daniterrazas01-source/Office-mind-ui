// DelTrack: el coordinador del proyecto. Nunca se va, frecuenta la Oficina Terrazas y es el jefe de los hilos de su proyecto.
import test from 'node:test';
import assert from 'node:assert/strict';
import { abrir, sesion, quieta, agente } from './_oficina.mjs';

const hilo = (id, o) => sesion(id, { proyecto: 'DelTrack', ...o });
const abreFicha = (o, id) => o.p.evaluate((i) => { const D = window.oficinaDepurar; D.fichaAgente(D.agentes.get(i)); }, id);
const ve = async (o) => { const l = await o.lista(); return { droides: l.filter((a) => a.astro && !a.droide), monitos: l.filter((a) => a.id.startsWith('ses-') && a.fase !== 'saliendo').map((a) => a.id) }; };

test('sus hilos también son droides, con DelTrack de jefe; los de las demás sesiones siguen siendo monitos', async () => {
  let gente = [hilo('sonda', { nombre: 'Sonda por USB', titulo: 'Sonda por USB', actividad: 'Editando usb.js' }), sesion('otra')];
  const o = await abrir({ relevo: () => gente });
  try {
    await o.pasar(30);
    const jefe = await o.quien('sup-deltrack');
    assert.equal(jefe.area, 'terrazas'); assert.match(jefe.texto, /Sonda por USB|Coordinando/);
    const v = await ve(o); assert.deepEqual([v.droides.length, v.monitos], [1, ['ses-otra']]);
    const d = v.droides[0].id;
    await abreFicha(o, d); assert.equal(await o.p.locator('#fcEquipo .eqArriba [data-eq="sup-deltrack"]').count(), 1); assert.match(await o.p.textContent('#panelCuerpo'), /Sonda por USB/);
    await abreFicha(o, 'sup-deltrack'); assert.equal(await o.p.locator(`#fcEquipo [data-eq="${d}"]`).count(), 1); assert.equal(await o.p.textContent('#fcEstado'), 'Coordinando');
    gente = [quieta('sonda', { proyecto: 'DelTrack' }), sesion('otra')]; await o.pasar(20);
    assert.deepEqual([(await ve(o)).droides.length, (await ve(o)).monitos], [0, ['ses-otra']], 'al acabar su turno, el droide regresa al taller y no queda un monito esperando');
    gente = [hilo('sonda', { actividad: 'Esperando permiso', estado: 'esperando' })]; await o.pasar(20); assert.equal((await ve(o)).droides.length, 1, 'si pide permiso, se ve');
    gente = []; await o.pasar(20); assert.notEqual((await o.quien('sup-deltrack')).fase, 'saliendo', 'DelTrack nunca se va');
    assert.deepEqual(await o.fallas(), []);
  } finally { await o.cierra(); }
});

test('cuando pide agentes salen puros droides: ningún monito, nadie se cambia y nadie se va a supervisar', async () => {
  let gente = [], monitos = new Set(), enSala = new Set(), salieron = new Set();
  const o = await abrir({ relevo: () => gente });
  const pasa = (seg) => o.pasar(seg, { cada: async () => { const v = await ve(o); v.monitos.forEach((x) => monitos.add(x)); v.droides.forEach((x) => { salieron.add(x.id); if (x.area === 'sala de juntas') enSala.add(x.id); }); } });
  const van = async () => (await ve(o)).droides.map((a) => a.id).sort();
  try {
    await pasa(10);
    gente = [hilo('sonda')]; await pasa(16); const uno = await van(); assert.equal(uno.length, 1);
    gente = [hilo('sonda', { area: 'sala de juntas', actividad: 'Pidiendo ayuda a un ayudante' })]; await pasa(16); assert.deepEqual(await van(), uno, 'mientras lo pide, sigue el mismo');
    gente = [hilo('sonda', { area: 'sala de juntas', actividad: 'Pidiendo ayuda a un ayudante' }), agente('sonda', 'a'), agente('sonda', 'b')]; await pasa(16);
    const dos = await van(); assert.equal(dos.length, 2, 'dos agentes: dos droides, no tres'); assert.ok(dos.includes(uno[0]), 'el que ya andaba se queda con el primero');
    gente = [hilo('sonda'), agente('sonda', 'a'), agente('sonda', 'b')]; await pasa(16); assert.deepEqual(await van(), dos);
    gente = [hilo('sonda')]; await pasa(16); const fin = await van(); assert.equal(fin.length, 1); assert.ok(dos.includes(fin[0]), 'el hilo sigue con uno de los suyos');
    assert.deepEqual([[...monitos], [...enSala], salieron.size], [[], [], 2]);
    assert.deepEqual(await o.fallas(), []);
  } finally { await o.cierra(); }
});

test('si no alcanzan los siete droides, los demás esperan: no sale ningún monito', async () => {
  let gente = [hilo('sonda'), ...'abcdefghi'.split('').map((x) => agente('sonda', x))];
  const o = await abrir({ relevo: () => gente });
  try {
    await o.pasar(20); let v = await ve(o); assert.deepEqual([v.droides.length, v.monitos], [7, []]);
    gente = gente.slice(0, 4); await o.pasar(20); v = await ve(o); assert.deepEqual([v.droides.length, v.monitos], [3, []]);
    assert.deepEqual(await o.fallas(), []);
  } finally { await o.cierra(); }
});

test('en las demás sesiones no cambia nada: con un agente sale un monito, con dos uno es droide', async () => {
  let gente = [hilo('sonda'), agente('sonda', 'a'), sesion('otra'), agente('otra', 'x')];
  const o = await abrir({ relevo: () => gente });
  try {
    await o.pasar(20); let v = await ve(o); assert.deepEqual([v.droides.length, v.monitos.sort()], [1, ['ses-otra', 'ses-otra~x']]);
    gente = [...gente, agente('otra', 'y')]; await o.pasar(20); v = await ve(o); assert.deepEqual([v.droides.length, v.monitos.sort()], [2, ['ses-otra', 'ses-otra~x']]);
    assert.deepEqual(await o.fallas(), []);
  } finally { await o.cierra(); }
});

test('una sesión que se llama «DelTrack: …» también es del proyecto, aunque corra en la laptop y en la carpeta de Drag Tree', async () => {
  const lap = { dispositivo: 'laptop', origen: 'laptop', equipo: 'Laptop 2' }, yo = (o) => sesion('tablero', { nombre: 'DelTrack: tablero…', titulo: 'DelTrack: tablero de pista en vivo', proyecto: 'dragtrim', ...lap, ...o });
  const lee = agente('tablero', 'a', { nombre: 'Leer manuales de tabler…', titulo: 'Leer manuales de tableros Holley', ...lap });
  let gente = [yo({ ayudante_actividad: 'Trabajando', ayudante_area: 'escritorio', ayudante_visto: '2026-12-28T20:00:00Z' }), lee];
  const o = await abrir({ relevo: () => gente });
  try {
    await o.pasar(20); let v = await ve(o); assert.deepEqual([v.droides.length, v.monitos], [1, []]);
    await abreFicha(o, v.droides[0].id); assert.match(await o.p.textContent('#panelCuerpo'), /Leer manuales/); assert.equal(await o.p.locator('#fcEquipo .eqArriba [data-eq="sup-deltrack"]').count(), 1);
    assert.match((await o.quien('sup-deltrack')).texto, /DelTrack: tablero|Coordinando/);
    gente = [yo(), lee, agente('tablero', 'b', lap)]; await o.pasar(20); v = await ve(o); assert.deepEqual([v.droides.length, v.monitos], [2, []]);
    gente = [sesion('tree', { nombre: 'App Drag Tree', titulo: 'App Drag Tree', proyecto: 'dragtrim', ...lap }), agente('tree', 'a', lap)]; await o.pasar(40); v = await ve(o);
    assert.deepEqual([v.droides.length, v.monitos.sort()], [0, ['ses-tree', 'ses-tree~a']], 'las de Drag Tree siguen igual');
    assert.deepEqual(await o.fallas(), []);
  } finally { await o.cierra(); }
});
