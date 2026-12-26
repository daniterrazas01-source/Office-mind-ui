// Las lecturas de la oficina en la web: cada dirección va por su cuenta, para que una lenta o caída no detenga a las demás.
//   - Se espera a cada una un ratito (paciencia); si no llega, la oficina sigue con lo último que se supo de ella
//     y, en cuanto llega, avisa (alLlegar) para que entre.
//   - Lo que cambia poco se pide de vez en cuando (cada).
//   - Lo último que se supo vale un rato (vigente); después cuenta como que no hay.
//   - Si una falla no se insiste en cada vuelta: así no atrasa a las que sí contestan.
const REINTENTO = 10000;
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

export function fuentes(leer, ahora = Date.now) {
  const todas = new Map();
  const de = (clave) => { if (!todas.has(clave)) todas.set(clave, { dato: null, t: 0, fallo: -Infinity, yendo: null, avisa: null }); return todas.get(clave); };
  return {
    async traer(clave, url, { cada = 0, paciencia = 8000, vigente = 180000, alLlegar = null } = {}) {
      if (!url) return null;
      const f = de(clave);
      if (!f.yendo && (!f.t || ahora() - f.t >= cada) && ahora() - f.fallo >= Math.min(cada, REINTENTO)) {
        f.yendo = Promise.resolve().then(() => leer(url)).then((d) => { f.dato = d; f.t = ahora(); return true; }, () => { f.fallo = ahora(); return false; })
          .then((bien) => { f.yendo = null; const avisa = f.avisa; f.avisa = null; if (bien && avisa) setTimeout(avisa, 0); return bien; });
      }
      if (f.yendo) {
        const aTiempo = await Promise.race([f.yendo.then(() => true), esperar(paciencia).then(() => false)]);
        if (!aTiempo && f.yendo) f.avisa = alLlegar;
      }
      return f.dato !== null && ahora() - f.t <= vigente ? f.dato : null;
    },
    /* Cuándo contestó por última vez alguna de estas */
    ultima: (...claves) => Math.max(0, ...claves.map((c) => de(c).t)),
  };
}
