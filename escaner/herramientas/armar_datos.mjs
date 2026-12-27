// Arma los datos de la app a partir de tres fuentes abiertas (ver CREDITOS.md):
//   OBDex (CC0) → códigos genéricos · dtc-database (MIT) → códigos por marca · OBDb (CC BY-SA 4.0) → señales por modelo
// Uso: node herramientas/armar_datos.mjs <obdex.json> <dtc-database> <carpeta con repos de OBDb>
import fs from 'node:fs';
import path from 'node:path';
import { traducirFalla, traducirSenal } from './traducir.mjs';
import { clase2, CODIGOS } from './gm.mjs';

const [, , fObdex, dMarca, dObdb] = process.argv;
const SAL = new URL('../app/datos/', import.meta.url).pathname;
const escribir = (n, o) => { fs.mkdirSync(path.dirname(SAL + n), { recursive: true }); fs.writeFileSync(SAL + n, JSON.stringify(o)); return (fs.statSync(SAL + n).size / 1024).toFixed(0) + ' KB'; };

// ── Códigos genéricos ─────────────────────────────────────────────────
const comps = [], iComp = new Map();
const comp = (id) => {
  if (!iComp.has(id)) { iComp.set(id, comps.length); comps.push(traducirSenal(id.replace(/_/g, ' ').replace(/bank(\d)/, 'bank $1').replace(/sensor(\d)/, 'sensor $1'))); }
  return iComp.get(id);
};
const gen = {};
for (const x of JSON.parse(fs.readFileSync(fObdex))) {
  const f = (x.f.mil ? 1 : 0) | (x.f.limp_mode_possible ? 2 : 0) | (x.f.emissions_relevant ? 4 : 0);
  gen[x.c] = [traducirFalla(x.t, x.c), x.t, f, x.a.slice(0, 5).map(comp), x.r.slice(0, 6)];
}
console.log('dtc.json', Object.keys(gen).length, escribir('dtc.json', { comps, codigos: gen }));

// ── Códigos por marca ─────────────────────────────────────────────────
const GRUPO_DTC = { acura: 'honda', honda: 'honda', bmw: 'bmw', buick: 'gm', cadillac: 'gm', chevy: 'gm', gm: 'gm', gmc: 'gm', geo: 'gm', oldsmobile: 'gm', pontiac: 'gm', saturn: 'gm', chrysler: 'chrysler', dodge: 'chrysler', jeep: 'chrysler', plymouth: 'chrysler', ford: 'ford', lincoln: 'ford', mercury: 'ford', infiniti: 'nissan', nissan: 'nissan', jaguar: 'jaguar', kia: 'hyundai', lexus: 'toyota', toyota: 'toyota', mazda: 'mazda', mercedes: 'mercedes', mitsubishi: 'mitsubishi', subaru: 'subaru', suzuki: 'suzuki', volkswagen: 'vag' };
const marca = {};
const origen = path.join(dMarca, 'data/source-data');
for (const f of fs.readdirSync(origen)) {
  const g = GRUPO_DTC[f.replace('_codes.txt', '')];
  if (!g) continue;
  for (const l of fs.readFileSync(path.join(origen, f), 'utf8').split('\n')) {
    const m = /^([PBCU][0-9A-F]{4})\s*-\s*(.+?)\s*$/.exec(l);
    if (!m || gen[m[1]]) continue;
    (marca[g] ||= {})[m[1]] ||= [traducirFalla(m[2]), m[2]];
  }
}
// Los de GM van aunque el código exista en la lista general: ahí significa otra cosa.
Object.assign((marca.gm ||= {}), CODIGOS);
console.log('dtc_marca.json', Object.values(marca).reduce((a, x) => a + Object.keys(x).length, 0), escribir('dtc_marca.json', marca));

// ── Señales por marca y modelo ────────────────────────────────────────
const GRUPOS = {
  vag: ['Volkswagen', 'Audi', 'Audi-RS', 'SEAT', 'Seat', 'Skoda', 'Cupra', 'Porsche', 'Bentley', 'Lamborghini'], ford: ['Ford', 'Lincoln', 'Mercury'], mazda: ['Mazda'],
  gm: ['Chevrolet', 'GMC', 'Buick', 'Cadillac', 'Holden', 'Pontiac', 'Saturn', 'Hummer', 'Opel', 'Vauxhall', 'VauxhallOpel', 'GM'], toyota: ['Toyota', 'Lexus', 'Scion', 'Daihatsu'],
  nissan: ['Nissan', 'INFINITI', 'Infiniti', 'NissanInfiniti', 'Datsun'], chrysler: ['Chrysler', 'Dodge', 'Jeep', 'Ram', 'RAM', 'FIAT', 'Fiat', 'Abarth', 'Alfa-Romeo', 'Maserati'],
  honda: ['Honda', 'Acura'], hyundai: ['Hyundai', 'Kia', 'Genesis'], bmw: ['BMW', 'MINI', 'Mini'], mercedes: ['Mercedes-Benz', 'Smart', 'smart'], renault: ['Renault', 'Dacia', 'Alpine'],
  peugeot: ['Peugeot', 'Citroen', 'DS'], subaru: ['Subaru'], mitsubishi: ['Mitsubishi'], suzuki: ['Suzuki', 'Maruti', 'Maruti-Suzuki'], volvo: ['Volvo', 'Polestar'], jaguar: ['Jaguar', 'Land-Rover', 'Landrover'],
  mg: ['MG', 'SAIC', 'Roewe', 'Maxus'], chinas: ['BYD', 'Chery', 'Omoda', 'Jaecoo', 'Changan', 'GAC', 'Haval', 'JAC', 'Geely', 'Zeekr', 'Great-Wall', 'GWM', 'Dongfeng', 'DongFeng', 'Jetour', 'XPeng', 'Xpeng', 'Nio', 'NIO', 'Aiways', 'Leapmotor'],
};
const prefijos = Object.entries(GRUPOS).flatMap(([g, l]) => l.map((m) => [m, g])).sort((a, b) => b[0].length - a[0].length);
const CARPETA = { Trips: 0, Fuel: 1 };
const datos = {};
let sinGrupo = [];
for (const repo of fs.readdirSync(dObdb).sort()) {
  const p = prefijos.find(([m]) => repo === m || repo.startsWith(m + '-'));
  const dir = path.join(dObdb, repo, 'signalsets/v3');
  if (!fs.existsSync(dir)) continue;
  if (!p) { sinGrupo.push(repo); continue; }
  const [mk, g] = p;
  const esMarca = repo === mk;
  const G = (datos[g] ||= { modelos: [], cmds: new Map() });
  let iM = -1;
  if (!esMarca) { iM = G.modelos.length; G.modelos.push(`${mk.replace(/-/g, ' ').replace(/^INFINITI$/, 'Infiniti').replace(/^FIAT$/, 'Fiat')} ${repo.slice(mk.length + 1).replace(/-/g, ' ')}`.trim()); }
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.json')) continue;
    for (const c of JSON.parse(fs.readFileSync(path.join(dir, f))).commands || []) {
      const [srv, did] = Object.entries(c.cmd)[0];
      if (c.init || srv === '01') continue;
      const cola = c.hdr.length > 3 && c.tst && c.tst !== 'F1' ? c.tst : '';
      const k = [c.pri || '', c.hdr, c.rax || '', c.eax || '', srv + did, cola].join('|');
      let e = G.cmds.get(k);
      if (!e) G.cmds.set(k, (e = { sig: new Map(), modelos: new Map(), n: 0 }));
      // Un modelo que lo tiene sin "dbg" lo confirmó con un carro real.
      if (!c.dbg) e.ok = true;
      if (iM >= 0) { const de = c.filter?.from, a = c.filter?.to; e.modelos.set(iM, [c.dbg ? 0 : 1, de || 0, a || 0]); }
      for (const s of c.signals) {
        const x = s.fmt, id = `${x.bix || 0}.${x.len}`;
        if (e.sig.has(id) && (c.dbg || e.sig.get(id).ok)) continue;
        e.sig.set(id, { ok: !c.dbg, s });
      }
    }
  }
}
// Fórmulas de OBDb que no cuadran con otras fuentes ni con las respuestas grabadas de carros reales.
//  11A6: PcmHacks (dos archivos) usa 22.5/256; con 22/100 un carro real habría marcado 22° en vez de 8.8°.
//  12D9: su número crudo es la mitad del de 11A6 en el mismo carro, así que le toca 45/256 (deducido, no publicado).
//  119F: PcmHacks usa x/2.55 (con x a secas pasaría de 100 %). 125D: es un contador sin escala, no grados.
//  20AD-20B1: traen los mismos números que el cilindro 1 (20AC), que va en milésimas.
const mil = { m: 10, d: 10000, x: 65.535 };
//  12C3, 12C4: les dicen ciclo de trabajo, pero vienen en milisegundos: es cuánto dura abierto el inyector.
const CORRIGE = { gm: { '2212C3': { nombre: ['Pulso de inyectores, banco 1', 'Injector pulse width, bank 1'] }, '2212C4': { nombre: ['Pulso de inyectores, banco 2', 'Injector pulse width, bank 2'] }, '2211A6': { m: 22.5, d: 256, x: 22.42 }, '2212D9': { m: 45, d: 256, x: 44.83 }, '22119F': { d: 2.55, x: 100 }, '22125D': { u: null, a: -128, i: -128, x: 127 }, '2220AD': mil, '2220AE': mil, '2220AF': mil, '2220B0': mil, '2220B1': mil } };
const UNI = {};
const indice = {};
for (const [g, G] of Object.entries(datos)) {
  const carp = [], iCarp = new Map();
  const nom = [], iNom = new Map();
  const cmds = [];
  for (const [k, e] of G.cmds) {
    const [pri, hdr, rax, eax, cmd, cola] = k.split('|');
    const sig = [...e.sig.values()].map(({ s }) => {
      const x = s.fmt; UNI[x.unit] = 1;
      const bien = CORRIGE[g]?.[cmd], [mio, suyo] = bien?.nombre || [null, s.name];
      if (!iNom.has(suyo)) { iNom.set(suyo, nom.length); nom.push([mio ?? traducirSenal(suyo), suyo]); }
      const r = { n: iNom.get(suyo), b: x.bix || 0, l: x.len };
      if (x.unit && x.unit !== 'scalar' && x.unit !== 'unknown') r.u = x.unit;
      for (const [de, a] of [['mul', 'm'], ['div', 'd'], ['add', 'a'], ['min', 'i'], ['max', 'x'], ['nullmin', 'ni'], ['nullmax', 'nx']]) if (x[de] != null && !(a === 'i' && x[de] === 0)) r[a] = x[de];
      if (bien) { const { nombre, ...cambia } = bien; Object.assign(r, cambia); if (r.u === null) delete r.u; }
      if (x.sign) r.s = 1;
      if (x.blsb) r.e = 1;
      if (x.map) r.t = Object.fromEntries(Object.entries(x.map).map(([v, o]) => [v, o.description || o.value]));
      return r;
    });
    const ruta = [...e.sig.values()][0].s.path || '';
    if (!iCarp.has(ruta)) { iCarp.set(ruta, carp.length); carp.push(ruta); }
    // Modelos: si todos los del grupo lo traen igual no se repite la lista.
    const ms = [...e.modelos].filter(([, v]) => v[0]).map(([i, v]) => (v[1] || v[2] ? [i, v[1], v[2]] : i));
    const c = { h: hdr, c: cmd, g: iCarp.get(ruta), s: sig };
    if (rax) c.r = rax; if (eax) c.e = eax; if (pri) c.p = pri; if (cola) c.t = cola; if (e.ok) c.ok = 1; if (ms.length) c.m = ms;
    cmds.push(c);
  }
  cmds.sort((a, b) => (b.ok || 0) - (a.ok || 0) || a.h.localeCompare(b.h) || a.c.localeCompare(b.c));
  console.log(g.padEnd(11), 'modelos', String(G.modelos.length).padStart(3), 'comandos', String(cmds.length).padStart(5), 'confirmados', cmds.filter((c) => c.ok).length, escribir(`senales/${g}.json`, { modelos: G.modelos, grupos: carp, nombres: nom, cmds }));
  indice[g] = { modelos: G.modelos.length, cmds: cmds.length, ok: cmds.filter((c) => c.ok).length, senales: cmds.reduce((a, c) => a + c.s.length, 0) };
}
escribir('senales/indice.json', indice);
console.log('gm_clase2', clase2().cmds.length, escribir('senales/gm_clase2.json', clase2()));
console.log('sin grupo:', sinGrupo.join(' '));
console.log('unidades:', Object.keys(UNI).length);
