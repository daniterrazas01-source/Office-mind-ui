/* Acomodo de los gafetes (el nombre bajo cada monito) y las burbujas (lo que dice) para que no se encimen.
   Funciona como las etiquetas de un mapa: si caben, sale todo; si hay muchos juntos, sale lo principal y al acercarse
   salen más datos. Todo va en pixeles del mapa y aquí no se toca la página: solo se dice dónde va cada cosa.

   Gafetes, cuarto por cuarto (todos los de un cuarto salen iguales, para que se vea parejo):
   · «completo» (nombre, modelo y esfuerzo) si ninguno choca con otro ni tapa a un compañero;
   · si no, solo el nombre: en fila (recortado con «…» si falta poco), en dos renglones intercalados, o en una tarjeta con
     un renglón por monito, de izquierda a derecha (los que están hombro con hombro, como en el sillón).
   Burbujas: cada cuarto tiene siempre a alguien hablando; las demás salen solo donde caben y se turnan. Las que dicen lo
   mismo («Esperando instrucciones») se juntan en una sola con «×6». */

const encima = (a, b) => { const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0); return w > 0.01 && h > 0.01 ? w * h : 0; };
const tapado = (c, lista) => { let s = 0; for (const o of lista) s += encima(c, o); return s; };
export const cuerpoDe = m => ({ x0: m.x - m.w / 2, x1: m.x + m.w / 2, y0: m.cabeza, y1: m.y, id: m.id });
const porArea = lista => { const g = new Map(); for (const m of lista){ if (!g.has(m.area)) g.set(m.area, []); g.get(m.area).push(m); } return g; };

/* monitos: [{ id, area, x, y (pies), w (ancho del cuerpo), cabeza, completo: { w, h }, nombre: { w, h } }]
   letra: ancho de una letra del gafete · borde: lo que mide el gafete sin letras · soloNombres: nunca «completo»
   Regresa Map id -> { nivel: 'completo' | 'nombre', x (centro), y (arriba), w, h, tope: true si va recortado, tarjeta } */
export function acomodarGafetes(monitos, { letra = 3, borde = 5, soloNombres = false, fijos = [] } = {}){
  const sale = new Map(), puestos = fijos.slice(), cuerpos = monitos.map(cuerpoDe);
  const areas = [...porArea(monitos).values()].sort((p, q) => Math.min(...p.map(m => m.y)) - Math.min(...q.map(m => m.y)));
  for (const gente of areas){
    const caja = m => ({ x0: m.x - m.completo.w / 2, x1: m.x + m.completo.w / 2, y0: m.y + 1, y1: m.y + 1 + m.completo.h });
    if (!soloNombres){
      const cajas = gente.map(caja);
      if (cajas.every((c, i) => !tapado(c, puestos) && !tapado(c, cuerpos.filter(o => o.id !== gente[i].id)) && !cajas.some((o, j) => j !== i && encima(c, o)))){
        gente.forEach((m, i) => { sale.set(m.id, { nivel: 'completo', x: m.x, y: m.y + 1, w: m.completo.w, h: m.completo.h }); puestos.push(cajas[i]); });
        continue;
      }
    }
    for (const grupo of cadenas(gente)) for (const [id, q] of acomodarGrupo(grupo, { letra, borde, puestos, cuerpos })){
      sale.set(id, q); puestos.push({ x0: q.x - q.w / 2, x1: q.x + q.w / 2, y0: q.y, y1: q.y + q.h });
    }
  }
  return sale;
}
/* Los de un mismo renglón cuyos nombres se tocarían, de izquierda a derecha */
function cadenas(gente){
  const filas = [], salen = [];
  for (const m of gente.slice().sort((p, q) => p.y - q.y || p.x - q.x)){ const f = filas.find(f => Math.abs(f[0].y - m.y) <= 8); if (f) f.push(m); else filas.push([m]); }
  for (const f of filas){
    f.sort((p, q) => p.x - q.x || (p.id < q.id ? -1 : 1));
    let actual = [f[0]];
    for (let i = 1; i < f.length; i++){ const a = f[i - 1], b = f[i]; if (b.x - a.x < (a.nombre.w + b.nombre.w) / 2 + 1){ actual.push(b); } else { salen.push(actual); actual = [b]; } }
    salen.push(actual);
  }
  return salen;
}
function acomodarGrupo(g, { letra, borde, puestos, cuerpos }){
  const h = Math.max(...g.map(m => m.nombre.h)), ids = new Set(g.map(m => m.id)), otros = cuerpos.filter(c => !ids.has(c.id));
  const pie = Math.max(...g.map(m => m.y)) + 1, cabe = n => borde + letra * n;
  let formas;
  const enFila = (renglones, tope) => g.map((m, i) => { const w = Math.min(m.nombre.w, tope); return [m.id, { nivel: 'nombre', x: m.x, y: pie + (i % renglones) * h, w, h, tope: w < m.nombre.w - 0.01 }]; });
  const tarjeta = () => { const w = Math.min(Math.max(...g.map(m => m.nombre.w)), cabe(24)), x = g.reduce((s, m) => s + m.x, 0) / g.length;
    return g.map((m, i) => [m.id, { nivel: 'nombre', x, y: pie + i * h, w, h, tope: w < m.nombre.w - 0.01, tarjeta: true }]); };
  if (g.length === 1) formas = [enFila(1, Infinity)];
  else {
    const paso = Math.min(...g.slice(1).map((m, i) => m.x - g[i].x));
    if (paso - 1 >= cabe(14)) formas = [enFila(1, paso - 1)];
    else if (paso >= 24 && (g.length === 2 || 2 * paso - 1 >= cabe(10))) formas = [enFila(2, g.length === 2 ? Infinity : 2 * paso - 1)];
    else formas = [tarjeta()];
  }
  // Donde menos tape: bajo los pies y, si ahí ya hay algo, medio renglón más abajo (hasta tres renglones)
  let mejor = null, menos = Infinity;
  for (const f of formas) for (let k = 0; k <= 6; k++){
    const mov = f.map(([id, q]) => [id, Object.assign({}, q, { y: q.y + k * h * 0.5 })]);
    let costo = k * 0.5; for (const [, q] of mov){ const c = { x0: q.x - q.w / 2, x1: q.x + q.w / 2, y0: q.y, y1: q.y + q.h }; costo += 4 * tapado(c, puestos) + tapado(c, otros); }
    if (costo < menos){ menos = costo; mejor = mov; }
  }
  return mejor;
}

/* burbujas: [{ id, area, texto, x, cabeza, w, h }] · ocupado: cajas que no hay que tapar (gafetes, monitos, letreros)
   turno: número que va subiendo · primero: id de quien siempre habla (al que se sigue)
   Regresa { puestas: Map id -> { izq, arriba, abajo, veces }, faltan: cuántas esperan su turno } */
export function acomodarBurbujas(burbujas, { ocupado = [], turno = 0, primero = null, ancho = Infinity, separa = 2 } = {}){
  const puestas = new Map(), cajas = ocupado.slice(); let faltan = 0;
  for (const gente of [...porArea(burbujas).values()]){
    const textos = new Map();
    for (const b of gente){ const t = b.texto || b.id; if (!textos.has(t)) textos.set(t, []); textos.get(t).push(b); }
    let hablan = [...textos.values()].map(g => {                         // las que dicen lo mismo: habla el de en medio por todos
      const cx = g.reduce((s, b) => s + b.x, 0) / g.length;
      const b = g.find(b => b.id === primero) || g.slice().sort((p, q) => p.cabeza - q.cabeza || Math.abs(p.x - cx) - Math.abs(q.x - cx) || (p.id < q.id ? -1 : 1))[0];
      return Object.assign({ veces: g.length }, b);
    }).sort((p, q) => (p.id < q.id ? -1 : 1));
    const i = hablan.findIndex(b => b.id === primero), quien = i >= 0 ? i : turno % hablan.length;
    hablan = [hablan[quien], ...hablan.filter((_, j) => j !== quien)];
    hablan.forEach((b, n) => {
      const q = lugarBurbuja(b, cajas, n === 0 ? 96 : 10, n === 0, ancho, separa);
      if (!q){ faltan++; return; }
      puestas.set(b.id, { izq: q.x0, arriba: q.y0, abajo: q.y1, veces: b.veces });
      cajas.push({ x0: q.x0 - separa, x1: q.x1 + separa, y0: q.y0 - separa, y1: q.y1 + 4 });
    });
  }
  return { puestas, faltan };
}
function lugarBurbuja(b, cajas, sube, forzosa, ancho, separa){
  let mejor = null, menos = Infinity;
  const limita = x => Math.max(2, Math.min(ancho - 2 - b.w, x)), lados = [0, 0.25, -0.25, 0.42, -0.42];
  for (let dy = 0; dy <= sube; dy += 4) for (const l of lados){
    const x0 = Math.round(limita(b.x - b.w / 2 + l * b.w)), y1 = Math.round(b.cabeza - 5 - dy), y0 = y1 - b.h;
    if (y0 < 2 || b.x < x0 + 4 || b.x > x0 + b.w - 4) continue;
    const c = { x0, x1: x0 + b.w, y0, y1 }, t = tapado({ x0: x0 - separa, x1: c.x1 + separa, y0: y0 - separa, y1: y1 + 3 }, cajas.filter(o => o.id !== b.id));
    if (!t) return c;
    if (t + dy < menos){ menos = t + dy; mejor = c; }
  }
  return forzosa ? mejor || { x0: Math.round(limita(b.x - b.w / 2)), x1: Math.round(limita(b.x - b.w / 2)) + b.w, y0: 2, y1: 2 + b.h } : null;
}

/* Vista «Lista»: a cada monito su número, que no cambia mientras siga en la oficina (el que se va deja libre el suyo) */
export function numerar(numeros, ids){
  const van = new Set(ids);
  for (const id of [...numeros.keys()]) if (!van.has(id)) numeros.delete(id);
  const usados = new Set(numeros.values());
  for (const id of ids) if (!numeros.has(id)){ let n = 1; while (usados.has(n)) n++; numeros.set(id, n); usados.add(n); }
  return numeros;
}
