// Calleros supervisa a los que trabajan en el Área de Dibujo y Diseño, pero solo a cuatro a la vez. Si hay más, manda
// llamar a un ayudante, que las cuida desde el banco de la barra de café del lounge, viendo hacia el piso. Aquí van
// las cuentas (son funciones puras, con pruebas en test/); el monito se mueve en oficina.html.

export const MAX_JEFE = 4;

// Reparte las sesiones entre el jefe y su ayudante. `antes`: las que ya traía el jefe; se las queda mientras sigan
// trabajando, para que no anden cambiando de manos. Si se le desocupa un lugar, toma la siguiente.
export function repartirSupervision(ids, antes = [], max = MAX_JEFE) {
  const hay = [...new Set(ids)], jefe = antes.filter((id) => hay.includes(id)).slice(0, max);
  for (const id of hay) if (jefe.length < max && !jefe.includes(id)) jefe.push(id);
  return { jefe, ayudante: hay.filter((id) => !jefe.includes(id)) };
}

// Dónde se para el ayudante cuando va con alguien (a pasarle el informe al jefe, si no cabe frente a su escritorio): a unos dos pasos, de preferencia a un lado o detrás (de frente taparía su
// pantalla), y volteando hacia esa persona. Busca caminando desde su lugar, así nunca queda del otro lado de una pared.
// `seCamina(x, y)`: por ahí se puede pasar · `libre(x, y)`: ahí se puede quedar parado.
export function puestoParaVer(de, seCamina, libre, lejos = 3) {
  const vistos = new Map([[de.tx + ',' + de.ty, 0]]), cola = [[de.tx, de.ty]];
  let mejor = null, nota = Infinity;
  while (cola.length) {
    const [x, y] = cola.shift(), pasos = vistos.get(x + ',' + y), dx = x - de.tx, dy = y - de.ty;
    if (pasos > 0 && libre(x, y)) {
      const n = Math.abs(Math.abs(dx) + Math.abs(dy) - 2) + (pasos - Math.abs(dx) - Math.abs(dy)) + (dy < 0 ? 2 : 0) + (dx === 0 ? 0.5 : 0);
      if (n < nota) { nota = n; mejor = { tx: x, ty: y, dir: Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'izq' : 'der') : (dy > 0 ? 'arriba' : 'abajo') }; }
    }
    if (pasos >= lejos) continue;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = (x + a) + ',' + (y + b);
      if (!vistos.has(k) && seCamina(x + a, y + b)) { vistos.set(k, pasos + 1); cola.push([x + a, y + b]); }
    }
  }
  return mejor;
}
