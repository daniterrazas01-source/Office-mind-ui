import test from 'node:test';
import assert from 'node:assert/strict';
import { deTerminales, deNoticias, vuelta, vueltasQueFaltan, cadencia, paraCerrar, vueltasMientras, ensucia, claveNota, MAX_CARGA, CADA_MIN, CADA_MAX } from '../src/limpieza.js';
import { basura } from '../src/droide.js';

const AHORA = Date.parse('2026-12-25T20:00:00Z'), H = 3600000;
const minutosUTC = (t) => { const d = new Date(t); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
const HORARIO = { abre: '06:00', cierra: '19:30' };

test('de las terminales solo recoge lo de más de un día, del más viejo al más nuevo', () => {
  const l = deTerminales([
    { id: 'hoy', para: 'noticias', creado: AHORA - 3 * H, titulo: 'Hoy' },
    { id: 'ayer', para: 'calleros', creado: AHORA - 30 * H, titulo: 'Ayer' },
    { id: 'viejo', para: 'noticias', creado: '2026-11-26T14:00:00Z', titulo: 'Noviembre' },
    { id: 'prot', para: 'noticias', creado: AHORA - 90 * H, titulo: 'Novedades de Drag Tree' },
    { id: 'sinfecha', para: 'noticias' }, null,
  ], AHORA, (t) => /drag tree/i.test(t));
  assert.deepEqual(l.map((x) => x.ruta), ['tunel/viejo', 'tunel/ayer']);
  assert.deepEqual(l.map((x) => x.lugar), ['noticias', 'calleros']);
});

test('de la Sala de Noticias recoge ediciones pasadas y notas que ya no salen, nunca la edición más nueva', () => {
  const monitos = [{ id: 'nitro', nombre: 'Nitro', reportes: [
    { id: '2026-12-10', creado: '2026-12-10T13:00:00Z' }, { id: '2026-12-09', creado: '2026-12-09T13:00:00Z' }] },
    { id: 'pole', reportes: [{ id: '2026-12-25', creado: '2026-12-25T13:00:00Z' }, { id: '2026-12-24', creado: '2026-12-24T13:00:00Z' }] }];
  const secs = [{ id: 'nitro', de: 'Nitro', viejas: [{ titulo: 'Récord en Texas', edad: 12 }, { titulo: 'Récord en Texas', edad: 12 }] }];
  const l = deNoticias(monitos, secs, AHORA);
  assert.deepEqual(l.map((x) => x.ruta).sort(), ['edicion/nitro/2026-12-09', 'nota/nitro/recordentexas']);
  const fuera = new Set([claveNota('nitro', 'Récord en Texas')]);
  assert.deepEqual(deNoticias(monitos, secs, AHORA, (r) => fuera.has(r)).map((x) => x.ruta), ['edicion/nitro/2026-12-09']);
});

test('una vuelta nunca carga más de 3 y completa con el siguiente lugar', () => {
  const p = (lugar, creado) => ({ lugar, creado, ruta: lugar + creado });
  const v = vuelta([p('noticias', 5), p('noticias', 1), p('calleros', 2), p('calleros', 3), p('calleros', 4)]);
  assert.deepEqual(v.map((x) => [x.lugar, x.items.length]), [['noticias', 2], ['calleros', 1]]);
  assert.equal(v.reduce((n, x) => n + x.items.length, 0), MAX_CARGA);
  assert.equal(vuelta(Array.from({ length: 40 }, (_, i) => p('noticias', i))).length, 1);
  assert.deepEqual(vuelta([]), []);
  assert.equal(vueltasQueFaltan(7), 3); assert.equal(vueltasQueFaltan(0), 0);
});

test('las vueltas se reparten en la jornada: ni de corrido ni una vez al día', () => {
  assert.equal(cadencia(73, 270), CADA_MIN);
  assert.equal(cadencia(20, 200), 10);
  assert.equal(cadencia(2, 600), CADA_MAX);
  assert.equal(paraCerrar(18 * 60, HORARIO), 90);
  assert.equal(paraCerrar(20 * 60, HORARIO), 0);
  assert.equal(paraCerrar(23 * 60, { abre: '20:00', cierra: '02:00' }), 180);
});

test('mientras no se ve la oficina avanza al mismo ritmo, y de noche nada', () => {
  const de = Date.parse('2026-12-25T10:00:00Z');
  assert.equal(vueltasMientras(de, de + 2 * 60000, 200, HORARIO, minutosUTC), 0);
  const v = vueltasMientras(de, de + H, 600, HORARIO, minutosUTC);
  assert.ok(v >= 13 && v <= 15, String(v));
  assert.equal(vueltasMientras(Date.parse('2026-12-25T20:00:00Z'), Date.parse('2026-12-26T05:00:00Z'), 200, HORARIO, minutosUTC), 0);
  assert.equal(vueltasMientras(de, de + 9 * H, 4, HORARIO, minutosUTC), 2, 'no inventa vueltas de más');
});

test('el piso solo se ensucia si alguien está trabajando', () => {
  assert.equal(ensucia(3600, 0, 10, 0), false);
  assert.equal(ensucia(60, 2, 10, 0.1), true);
  assert.equal(ensucia(60, 2, 10, 0.5), false);
});

test('un resumen con envíos para Calleros o Cerebro Delta sí se tira: eso es el cuarto, no el proyecto', () => {
  const r = { id: '2026-12-01', creado: '2026-12-01T13:00:00Z', titulo: 'Resumen', envios: [{ para: 'calleros', titulo: 'x' }, { para: 'cerebro delta', titulo: 'y' }] };
  assert.equal(basura({ monitos: [{ id: 'nitro', reportes: [r] }], envios: [{ id: 'e', para: 'calleros', titulo: 'Nota', creado: '2026-12-01T00:00:00Z' }] }, AHORA).almacen.length, 2);
  assert.equal(basura({ monitos: [{ id: 'nitro', reportes: [{ ...r, intro: 'Para el proyecto Calleros' }] }] }, AHORA).almacen.length, 0);
});
