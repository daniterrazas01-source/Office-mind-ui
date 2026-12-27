// Decide qué preguntarle al carro en cada momento, para que lo que se está mirando cambie al instante.
// Un ELM327 contesta una pregunta a la vez (unas 15 a 25 por segundo): si se pide todo parejo, las RPM se ven trabadas
// por culpa de una temperatura que no cambia en un minuto.
import { largoDe } from './pids.js';

/** Cada cuántos ms conviene refrescar cada PID. Lo que el ojo sigue va primero. */
const CADA = [
  [60, [0x0c]],
  [120, [0x0d, 0x11, 0x14, 0x15, 0x16, 0x17, 0x18, 0x19, 0x1a, 0x1b, 0x24, 0x25, 0x26, 0x27, 0x28, 0x29, 0x2a, 0x2b, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, 0x3a, 0x3b]],
  [160, [0x0b, 0x10, 0x66, 0x49, 0x4a, 0x5a, 0x6f, 0x70]],
  [220, [0x04, 0x0e, 0x22, 0x23, 0x59, 0x43, 0x44, 0x45, 0x47, 0x4c, 0x61, 0x62]],
  [320, [0x06, 0x08, 0x5e, 0x5d]],
  [1000, [0x07, 0x09, 0x42, 0x2c, 0x2d, 0x2e, 0x32, 0x3c, 0x3d, 0x3e, 0x3f, 0x78, 0x7a, 0x7c, 0xa4]],
  [2000, [0x05, 0x0f, 0x5c, 0x67, 0x68, 0x84, 0x0a, 0x73]],
  [6000, [0x2f, 0x46, 0x5b, 0x1f, 0x7f]],
  [15000, [0x33, 0x21, 0x30, 0x31, 0x4d, 0x4e, 0x52, 0x63, 0x8e, 0xa6]],
];
const PERIODO = new Map(CADA.flatMap(([ms, ps]) => ps.map((p) => [p, ms])));
export const periodoDe = (pid) => PERIODO.get(pid) ?? 1000;

export class Agenda {
  constructor() { this.ult = new Map(); }
  olvidar() { this.ult.clear(); }

  /**
   * Elige la siguiente pregunta: { pids: [...] } o { fuente }.
   * pids: los que hacen falta · fuentes: Map clave → período en ms (datos de la marca; van solos)
   * op: { juntos, ecuDe(pid), solo(pid), cuadro } — cuadro: la respuesta debe caber en un solo cuadro CAN (7 bytes)
   */
  siguiente(pids, fuentes, op, ahora) {
    const urge = (k, cada) => { const u = this.ult.get(k); return u === undefined ? Infinity : (ahora - u) / cada; };
    // Donde solo cabe un dato por pregunta (antes de CAN) las RPM pesan más: son lo que se siente trabado.
    const cadaPid = (p) => periodoDe(p) * (op.juntos === 1 && p !== 0x0c ? 1.7 : 1);
    const l = [...pids].map((p) => ({ p, u: urge(p, cadaPid(p)) })).sort((a, b) => (b.u === a.u ? periodoDe(a.p) - periodoDe(b.p) || a.p - b.p : b.u - a.u));
    let f = null, uf = -1;
    for (const [k, cada] of fuentes || []) { const u = urge(k, cada); if (u > uf) { f = k; uf = u; } }
    // Un dato de la marca espera a que ya se haya leído lo básico una vez, y pasa cuando le toca.
    if (f !== null && (!l.length || (l[0].u !== Infinity && uf >= Math.max(1, l[0].u)))) { this.ult.set(f, ahora); return { fuente: f }; }
    if (!l.length) return null;
    const t = [l[0].p], ecu = op.ecuDe?.(t[0]);
    let n = 1 + 1 + (largoDe(t[0]) ?? 99);
    if (!op.solo?.(t[0])) for (const { p } of l.slice(1)) {
      if (t.length >= op.juntos) break;
      const largo = largoDe(p);
      if (!largo || op.solo?.(p) || op.ecuDe?.(p) !== ecu || (op.cuadro && n + 1 + largo > 7)) continue;
      t.push(p); n += 1 + largo;
    }
    for (const p of t) this.ult.set(p, ahora);
    return { pids: t };
  }
}
