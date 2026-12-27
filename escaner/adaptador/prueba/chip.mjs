// El adaptador casero corriendo de verdad (el mismo núcleo que se graba en el ESP32) frente a un carro de mentira.
// Aquí la red CAN se imita trama por trama, con sus tiempos: cuánto tarda cada mensaje en pasar, cuánto piensa cada
// computadora y el tráfico normal del carro. El reloj es de mentira también, así que las pruebas son rápidas y siempre iguales.
import fs from 'node:fs';
import { hex } from '../../app/motor/isotp.js';

const modulo = new WebAssembly.Module(fs.readFileSync(new URL('./nucleo.wasm', import.meta.url)));
const cod = (c) => { const n = parseInt(c.slice(1), 16); return [('PCBU'.indexOf(c[0]) << 6) | (n >> 8), n & 255]; };

/** Reloj de mentira: una lista de cosas por pasar, en microsegundos. */
class Reloj {
  constructor() { this.t = 0; this.cola = []; this.n = 0; }
  en(dt, fn) { const x = { t: this.t + Math.max(0, Math.round(dt)), n: this.n++, fn }; let i = this.cola.length; while (i && (this.cola[i - 1].t > x.t)) i--; this.cola.splice(i, 0, x); return x; }
  quita(x) { const i = this.cola.indexOf(x); if (i >= 0) this.cola.splice(i, 1); }
  paso() { const x = this.cola.shift(); if (!x) return false; this.t = x.t; x.fn(); return true; }
}

/** Una computadora del carro, que habla ISO-TP de verdad: pide permiso, parte los mensajes y se cansa de esperar. */
export class Computadora {
  constructor(red, m) { this.red = red; this.m = m; this.paquetes = new Map(); this.horario = []; this.ext = m.sub != null ? [m.subRx ?? m.sub] : []; }
  /** b: datos de la trama, ya sin la subdirección. */
  llega(b, general) {
    const tipo = b[0] >> 4;
    if (tipo === 0) { const n = b[0] & 15; if (n && n < b.length + 0 && n <= 7) this.pide(b.slice(1, 1 + n), general); }
    else if (tipo === 1 && !general) { this.junta = { total: ((b[0] & 15) << 8) | b[1], b: b.slice(2), sn: 1 }; this.manda([0x30, this.m.bloque ?? 0, this.m.separa ?? 0]); }
    else if (tipo === 2 && this.junta) { const j = this.junta; if ((b[0] & 15) !== (j.sn++ & 15)) { this.junta = null; return; } j.b.push(...b.slice(1)); if (j.b.length >= j.total) { this.junta = null; this.pide(j.b.slice(0, j.total), false); } }
    else if (tipo === 3 && this.sale) { const s = this.sale; this.sale = null; this.red.reloj.quita(s.reloj); for (const [i, x] of s.resto.entries()) this.red.reloj.en(i * 250, () => this.manda(x)); }
  }
  manda(b, id = this.m.rx) { const c = [...this.ext, ...b]; while (c.length < 8) c.push(this.m.relleno ?? 0); this.red.delCarro(id, c); }
  pide(q, general) {
    const { m, red } = this, car = red.carro;
    if (general && (!m.obd || q[0] > 0x0a)) return;
    red.preguntas.push([m.cab, q]);
    if (m.mudo?.(q)) return;
    const piensa = (m.piensa ?? 4) * 1000 + (red.azar() % 1500);
    if (m.gm && q[0] === 0xa9) { [...(m.dtc || []), ['P0000', 0, 0]].forEach(([c, ft, st], i) => red.reloj.en(piensa + i * 2000, () => this.manda([0x81, ...cod(c), ft, st], m.rx5))); return; }
    const r = m.paquetes && (q[0] === 0x2c || q[0] === 0xaa || (q[0] === 0x3e && q.length === 1)) ? this.paquete(q) : car.uds(m, q);
    if (!r || (general && r[0] === 0x7f)) return;
    if (m.tardado && !m.tardado.ya) { m.tardado.ya = true; red.reloj.en(piensa, () => this.manda([3, 0x7f, q[0], 0x78])); red.reloj.en(piensa + m.tardado.ms * 1000, () => this.responde(r)); return; }
    red.reloj.en(piensa, () => this.responde(r));
  }
  responde(r) {
    const cabe = 7 - this.ext.length;
    if (r.length <= cabe) { this.manda([r.length, ...r]); return; }
    const resto = []; for (let i = cabe - 1, k = 1; i < r.length; i += cabe, k++) resto.push([0x20 | (k & 15), ...r.slice(i, i + cabe)]);
    this.manda([0x10 | (r.length >> 8), r.length & 255, ...r.slice(0, cabe - 1)]);
    const s = { resto }; s.reloj = this.red.reloj.en(1e6, () => { if (this.sale === s) { this.sale = null; this.red.abandonos++; } }); this.sale = s;
  }
  // ── Paquetes de datos de GM (GMW3110: servicios 2C y AA) ──
  valor(p) { const { m, red } = this, d = m.dids?.[hex(p >> 8) + hex(p & 255)]; if (d) return d(red.carro.estado()); if (p < 0x100) { const r = red.carro.obd([1, p]); return r ? r.slice(2) : null; } return null; }
  paquete(q) {
    const no = (n) => [0x7f, q[0], n];
    if (q[0] === 0x3e) { this.vivo = this.red.reloj.t; return [0x7e]; }
    if (q[0] === 0x2c) {
      if (q[1] < 0xf7 || q[1] > 0xfe || q.length < 4 || q.length % 2) return no(0x12);
      const ps = []; for (let i = 2; i < q.length; i += 2) ps.push((q[i] << 8) | q[i + 1]);
      const v = ps.map((p) => this.valor(p));
      if (v.some((x) => !x)) return no(0x31);
      if (v.flat().length > 7) return no(0x12);
      this.paquetes.set(q[1], ps); return [0x6c, q[1]];
    }
    const sub = q[1], cuales = q.slice(2);
    if (sub === 0) { this.horario = cuales.length ? this.horario.filter((h) => !cuales.includes(h.d)) : []; this.manda([0], this.m.rx5); return null; }
    if (cuales.some((d) => !this.paquetes.has(d))) return no(0x31);
    const cada = { 2: 1000, 3: 100, 4: this.m.rapido ?? 25 }[sub];
    this.vivo = this.red.reloj.t;
    for (const d of cuales) {
      this.horario = this.horario.filter((h) => h.d !== d);
      const h = { d }; if (cada) this.horario.push(h);
      const tira = () => { if (cada && !this.horario.includes(h)) return; if (this.red.reloj.t - this.vivo > 5e6) { this.horario = []; return; } if (!this.red.carro.apagado) this.manda([d, ...this.paquetes.get(d).flatMap((p) => this.valor(p))], this.m.rx5); if (cada) this.red.reloj.en(cada * 1000, tira); };
      this.red.reloj.en((this.m.piensa ?? 4) * 1000, tira);
    }
    return null;
  }
}

export class Chip {
  /**
   * op: { kbps: velocidad de la red del carro (500), callada: sin tráfico hasta que se le pregunta (carros con módulo puente),
   *       retardo: ms del Bluetooth, sensores: (canal, segundos) → voltaje crudo, tramas: tráfico propio [[id, cada ms]] }
   */
  constructor(carro, op = {}) {
    this.carro = carro; this.op = { kbps: 500, ...op };
    this.reloj = new Reloj(); this.preguntas = []; this.enviadas = []; this.abandonos = 0; this.ruidos = 0; this.semilla = 7;
    this.salida = ''; this.llena = false;
    if (carro) { const base = carro.ahora(); carro.ahora = () => base + this.reloj.t / 1000; }
    this.ecus = (carro?.modulos || []).filter((m) => !m.red).map((m) => new Computadora(this, m));
    const dec = (p, n) => String.fromCharCode(...new Uint8Array(this.x.memory.buffer, p, n));
    const env = {
      ap_mandar: (id, ext, n, p) => this.delChip(id >>> 0, !!ext, [...new Uint8Array(this.x.memory.buffer, p, n)]),
      ap_red: (kbps, mudo) => { this.red = { kbps, mudo: !!mudo }; this.cambios = (this.cambios || 0) + 1; if (kbps !== this.op.kbps && !this.op.callada && this.carro && !this.carro.apagado) this.reloj.en(8000, () => this.x.nucleo_error(2, this.us)); },
      ap_escribir: (p, n) => { if (this.llena) return 0; this.salida += dec(p, n); return 1; },
      ap_bateria: () => Math.round((this.carro?.estado().volt ?? 12.4) * 1000),
      ap_sensores: (mascara, hz) => { this.muestreo = (this.muestreo || 0) + 1; const k = this.muestreo; if (!mascara || !hz) return; const cs = [0, 1, 2, 3].filter((c) => (mascara >> c) & 1); const tira = (c) => { if (this.muestreo !== k) return; this.x.nucleo_sensor(c, Math.round(this.op.sensores?.(c, this.reloj.t / 1e6) ?? 0), this.us); this.reloj.en(1e6 / hz, () => tira(c)); }; cs.forEach((c, i) => this.reloj.en((i * 1e6) / hz / cs.length, () => tira(c))); },
      ap_revision: (p, max) => { const t = 'LECTOR SI\rNITRO 0\r'; new Uint8Array(this.x.memory.buffer, p, max).set([...t].map((c) => c.charCodeAt(0))); return t.length; },
    };
    this.x = new WebAssembly.Instance(modulo, { env }).exports;
    this.x.nucleo_inicia(0);
    if (carro && !this.op.callada) for (const [i, [id, cada]] of (this.op.tramas || [[0x0c9, 12.5], [0x1e9, 20], [0x3d1, 100], [0x4c1, 500]]).entries()) { const tira = () => { if (!carro.apagado) this.delCarro(id, [0, 1, 2, 3, 4, 5, 6, 7]); this.reloj.en(cada * 1000, tira); }; this.reloj.en(i * 900, tira); }
  }
  get us() { return this.reloj.t >>> 0; }
  azar() { this.semilla = (this.semilla * 1103515245 + 12345) & 0x7fffffff; return this.semilla >> 8; }
  /** Las tramas se forman en la red: cada una ocupa su tiempo (unos 0.25 ms a 500 kbps). */
  #pasa(id, fn) { const dura = (String(id).length > 5 || id > 0x7ff ? 150 : 125) * (1000 / this.op.kbps); this.libre = Math.max(this.libre || 0, this.reloj.t) + dura; this.reloj.en(this.libre - this.reloj.t, fn); }
  delCarro(id, d) {
    const n = typeof id === 'string' ? parseInt(id, 16) : id, ext = typeof id === 'string' ? id.length === 8 : n > 0x7ff;
    this.#pasa(n, () => { if (!this.red?.kbps || this.red.kbps !== this.op.kbps) return; new Uint8Array(this.x.memory.buffer, this.x.mem(), 8).set(d.slice(0, 8)); this.x.trama(n, ext ? 1 : 0, Math.min(8, d.length), this.us); });
  }
  delChip(id, ext, d) {
    this.enviadas.push({ t: this.reloj.t, id: hex(id, ext ? 8 : 3), d });
    if (this.red.mudo) { this.ruidos++; return 0; }
    if (!this.carro || this.carro.apagado || this.red.kbps !== this.op.kbps) { if (this.carro && !this.carro.apagado) this.ruidos++; this.reloj.en(3000, () => this.x.nucleo_error(1, this.us)); return 1; }
    this.#pasa(id, () => {
      const cab = hex(id, ext ? 8 : 3), general = cab === '7DF' || cab === '18DB33F1';
      for (const c of this.ecus) {
        if (general ? (c.m.bits || 11) === (ext ? 29 : 11) : c.m.cab === cab) {
          if (c.m.sub != null) { if (d[0] === c.m.sub) c.llega(d.slice(1), general); } else c.llega(d, general);
        }
      }
    });
    return 1;
  }
  /** Deja correr el tiempo. hasta(): para antes si ya pasó lo que se esperaba. */
  avanza(ms, hasta = null) {
    const tope = this.reloj.t + ms * 1000;
    while (!hasta?.()) {
      const f = this.x.nucleo_falta(this.us), mio = f < 0 ? Infinity : this.reloj.t + f, suyo = this.reloj.cola[0]?.t ?? Infinity;
      const s = Math.min(mio, suyo);
      if (s > tope) { this.reloj.t = tope; break; }
      if (suyo <= mio) this.reloj.paso(); else { this.reloj.t = Math.max(this.reloj.t, mio); this.x.nucleo_paso(this.us); }
      if (this.op.vigila && ++this.vueltas > 5e6) throw new Error('el reloj no avanza');
    }
  }
  nitro(on) { this.x.nucleo_nitro(on ? 1 : 0, this.us); }
  toma() { const s = this.salida; this.salida = ''; return s; }

  // ── Como transporte de la app ──
  escribir(txt) {
    if (this.cerrado) return;
    const b = [...txt].map((c) => c.charCodeAt(0) & 255);
    for (let i = 0; i < b.length; i += 1000) { const t = b.slice(i, i + 1000); new Uint8Array(this.x.memory.buffer, this.x.mem(), t.length).set(t); this.x.texto(t.length, this.us); }
    this.avanza(30000, () => this.salida.endsWith('>') || (/^SDR/.test(txt) && /\bOK\r/.test(this.salida)));
    const s = this.toma();
    queueMicrotask(() => { if (!this.cerrado) this.alRecibir?.(s); });
  }
  /** En datalog el tiempo lo mueve la prueba: deja correr tantos milisegundos y entrega lo que haya mandado el chip. */
  async corre(ms, tramo = 50) { for (let i = 0; i < ms; i += tramo) { this.avanza(Math.min(tramo, ms - i)); const s = this.toma(); if (s && !this.cerrado) this.alRecibir?.(s); if (i % 5000 === 0) await null; } }
  cerrar() { this.cerrado = true; }
}
