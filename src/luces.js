// La luz de la oficina, como en la vida real: los pasillos siempre están iluminados y cada cuarto tiene su propia luz,
// que se prende cuando entra alguien y se apaga cuando se queda vacío. Funciones puras: aquí no se pinta nada.

export const TENUE = 0.15;         // cuarto donde todos duermen o descansan: las lámparas bajitas, apenas más que la luz tenue de techo
export const ESPERA = 1500;        // lo que tarda en apagarse después de que sale el último (ms)
export const PARPADEO = 340;       // al prender, la luz titubea tantito (ms)

// Cuánta luz le toca a un cuarto según quién está adentro
export function metaDeLuz(despiertos, dormidos) { return despiertos > 0 ? 1 : dormidos > 0 ? TENUE : 0; }

// Una luz es { nivel, meta }. Se llama en cada cuadro con quién hay adentro: prende luego luego (con su titubeo),
// y para bajar espera un momento, por si nada más iban pasando o vuelven a entrar.
export function avanzarLuz(luz, meta, ahora, dt, sinParpadeo = false) {
  if (luz.meta === undefined) { luz.meta = luz.nivel = meta; return luz; }             // al abrir la oficina ya está como debe
  if (meta >= luz.meta) {
    luz.bajaEn = 0;
    if (meta > luz.meta) { luz.prendio = meta === 1 && !sinParpadeo ? ahora : 0; luz.meta = meta; }
  } else if (!luz.bajaEn) luz.bajaEn = ahora + ESPERA;
  else if (ahora >= luz.bajaEn) { luz.meta = meta; luz.bajaEn = 0; luz.prendio = 0; }
  const va = luz.prendio ? ahora - luz.prendio : PARPADEO;
  if (va < PARPADEO) luz.nivel = va < 90 ? 0.65 : va < 190 ? 0.25 : 0.85;
  else {
    luz.nivel += (luz.meta - luz.nivel) * Math.min(1, dt * (luz.meta > luz.nivel ? 14 : 5));
    if (Math.abs(luz.meta - luz.nivel) < 0.01) luz.nivel = luz.meta;
  }
  return luz;
}

// Los cuartos salen del mapa: cada grupo de casillas de piso que se tocan sin pasar por un pasillo o una puerta es un
// recinto. La pared de frente (=) que queda arriba de su piso también es suya. `de` dice de qué recinto es cada casilla
// (-1 = ninguno) y el primero de la lista (0) son todos los pasillos juntos. Una puerta que da a un pasillo es del pasillo;
// la que solo une dos cuartos es un recinto aparte (letra D), porque ahí no hay luz de pasillo.
export function recintosDe(mapa, esPasillo, esPiso, esPuerta = (c) => c === 'D') {
  const filas = mapa.length, cols = mapa[0].length, de = new Int16Array(filas * cols).fill(-1), recintos = [];
  const en = (x, y) => (y >= 0 && y < filas && x >= 0 && x < cols ? mapa[y][x] : undefined);
  const nuevo = (letra) => { const r = { id: recintos.length, letra, piso: [], pared: [] }; recintos.push(r); return r; };
  const pasillos = nuevo('h');
  const agregar = (r, x, y) => { de[y * cols + x] = r.id; r.piso.push([x, y]); if (en(x, y - 1) === '=') r.pared.push([x, y - 1]); };
  for (let y = 0; y < filas; y++) for (let x = 0; x < cols; x++) {
    if (de[y * cols + x] >= 0) continue;
    if (esPuerta(mapa[y][x])) {
      const celdas = [[x, y]], vistas = new Set([y * cols + x]); let alPasillo = false;
      for (let i = 0; i < celdas.length; i++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = celdas[i][0] + dx, ny = celdas[i][1] + dy, c = en(nx, ny), k = ny * cols + nx;
        if (c === undefined || vistas.has(k)) continue;
        if (esPuerta(c)) { vistas.add(k); celdas.push([nx, ny]); } else if (esPasillo(c)) alPasillo = true;
      }
      const r = alPasillo ? pasillos : nuevo('D');
      for (const [cx, cy] of celdas) agregar(r, cx, cy);
      continue;
    }
    if (esPasillo(mapa[y][x])) { agregar(pasillos, x, y); continue; }
    if (!esPiso(mapa[y][x])) continue;
    const r = nuevo(mapa[y][x]), cola = [[x, y]]; agregar(r, x, y);
    while (cola.length) {
      const [cx, cy] = cola.pop();
      for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]) {
        const c = en(nx, ny);
        if (c === undefined || de[ny * cols + nx] >= 0 || esPasillo(c) || !esPiso(c)) continue;
        agregar(r, nx, ny); cola.push([nx, ny]);
      }
    }
  }
  for (const r of recintos) for (const [x, y] of r.pared) de[y * cols + x] = r.id;
  return { recintos, de };
}

// Junta casillas en los menos rectángulos posibles: [x, y, ancho, alto]
export function rectasDe(casillas) {
  const filas = new Map(), out = [], abiertas = new Map();
  for (const [x, y] of casillas) { if (!filas.has(y)) filas.set(y, []); filas.get(y).push(x); }
  for (const y of [...filas.keys()].sort((a, b) => a - b)) {
    const xs = filas.get(y).sort((a, b) => a - b), tramos = [];
    for (const x of xs) { const u = tramos[tramos.length - 1]; if (u && u[0] + u[1] === x) u[1]++; else tramos.push([x, 1]); }
    for (const [x, w] of tramos) {
      const k = x + ',' + w, r = abiertas.get(k);
      if (r && r[1] + r[3] === y) r[3]++; else { const n = [x, y, w, 1]; abiertas.set(k, n); out.push(n); }
    }
  }
  return out;
}

// Los huecos por donde un cuarto da al pasillo: [lado, casilla, desde, hasta]. La página ya no la usa (la luz tenue es pareja);
// se queda para que quien todavía tenga guardada la página anterior pueda abrirla.
export function bocasDe(recinto, esPasilloEn) {
  const out = [];
  for (const [lado, dx, dy] of [['abajo', 0, -1], ['arriba', 0, 1], ['der', -1, 0], ['izq', 1, 0]]) {
    const grupos = new Map();
    for (const [x, y] of recinto.piso) if (esPasilloEn(x + dx, y + dy)) { const k = dx ? x : y; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(dx ? y : x); }
    for (const [k, v] of grupos) {
      v.sort((a, b) => a - b);
      for (let i = 0, ini = 0; i < v.length; i++) if (i === v.length - 1 || v[i + 1] !== v[i] + 1) { out.push([lado, k, v[ini], v[i]]); ini = i + 1; }
    }
  }
  return out;
}

// Dónde van las lámparas de un tramo de pared (pixeles): repartidas parejo, una cada `cada`. La que caería encima de algo se
// recorre al hueco libre más cercano; si no hay hueco cerca, esa no se pone. `libre(p)` dice si ahí cabe una lámpara.
export function acomodarLamparas(ini, largo, cada, libre, separadas = 40) {
  const k = Math.max(1, Math.round(largo / cada)), paso = largo / k, out = [];
  for (let i = 0; i < k; i++) {
    const ideal = Math.round(ini + (i + 0.5) * paso), lejos = Math.floor(paso * 0.45);
    for (let d = 0; d <= lejos; d++) {
      const p = [ideal - d, ideal + d].find((q) => q > ini + 5 && q < ini + largo - 5 && !out.some((o) => Math.abs(o - q) < separadas) && libre(q));
      if (p !== undefined) { out.push(p); break; }
    }
  }
  return out;
}
