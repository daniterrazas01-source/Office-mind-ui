// El organigrama de la ficha: quién trabaja para quién. Funciones puras, con pruebas en test/.
// `gente`: [{ id, padre }] · `padre` es el id de su jefe (vacío si no tiene). Regresa { id, hijos: [...] }.
export function armarArbol(raiz, gente, hondo = 3) {
  const vistos = new Set([raiz]);
  const rama = (id, queda) => {
    const hijos = [];
    if (queda > 0) for (const x of gente) if (x.padre === id && !vistos.has(x.id)) { vistos.add(x.id); hijos.push(x.id); }
    return { id, hijos: hijos.map((h) => rama(h, queda - 1)) };
  };
  return rama(raiz, hondo);
}

// Cuántos hay debajo, contando a los ayudantes de sus ayudantes.
export const cuantosAbajo = (nodo) => nodo.hijos.reduce((n, h) => n + 1 + cuantosAbajo(h), 0);
