// Conductor del ELM327 (y de los STN de OBDLink). Una sola petición a la vez, con fila de espera.
import { tramas, armar, errorDe, aBytes, aHex, hex } from './isotp.js';
import { revisar } from './seguridad.js';

export const PROTOCOLOS = {
  1: ['J1850 PWM', 0, [2, 10]], 2: ['J1850 VPW', 0, [2]], 3: ['ISO 9141-2', 0, [7, 15]],
  4: ['KWP2000 lento', 0, [7, 15]], 5: ['KWP2000 rápido', 0, [7, 15]],
  6: ['CAN 11 bits, 500 kbps', 11, [6, 14]], 7: ['CAN 29 bits, 500 kbps', 29, [6, 14]],
  8: ['CAN 11 bits, 250 kbps', 11, [6, 14]], 9: ['CAN 29 bits, 250 kbps', 29, [6, 14]],
};

export class ErrorElm extends Error {
  constructor(id, mensaje) { super(mensaje || MENSAJES[id] || id); this.id = id; }
}
const MENSAJES = {
  'sin-conexion': 'El adaptador está bien, pero el carro no contesta. Pon la llave en ON o enciende el motor.',
  'sin-datos': 'El módulo no contestó.',
  'no-entiende': 'El adaptador no entiende este comando.',
  'tiempo': 'El adaptador dejó de contestar.',
  'cerrado': 'Se perdió la conexión con el adaptador.',
  'bus': 'Error en la línea de comunicación del carro.',
  'can': 'Error en la red CAN del carro.',
  'voltaje': 'El adaptador se reinició por voltaje bajo.',
  'buffer': 'El adaptador se llenó de datos.',
};
export const mensajeDe = (e) => MENSAJES[e?.id] || e?.message || String(e);

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

export class Elm {
  /** transporte: { escribir(texto), alRecibir: fn, alCerrar: fn, cerrar() } */
  constructor(transporte) {
    this.t = transporte;
    this.buf = '';
    this.pend = null;
    this.fila = [];
    this.ocupado = false;
    this.cerrado = false;
    this.estado = {};
    this.cap = {};
    this.proto = null;
    this.bits = 11;
    this.bitacora = [];
    this.alBitacora = null;
    this.ultimoTiempo = 0;
    this.pausa = 0;       // Respiro entre comandos, en ms: los clones se ahogan sin él.
    this.fin = 0;
    this.finOtro = 0;     // Último comando que no fue de datos en vivo.
    this.enVivo = true;
    this.listo = false;   // Ya está configurado (sin eco, con encabezados).
    this.sucio = false;   // Una respuesta no llegó: puede aparecer tarde y cruzarse con la siguiente.
    this.perdido = false; // Se reinició solo y olvidó su configuración.
    this.mudos = 0; this.reinicios = 0;
    transporte.alRecibir = (s) => this.#recibir(s);
    transporte.alCerrar = (motivo) => this.#cerrar(motivo);
  }

  #cerrar(motivo) {
    if (this.cerrado) return;
    this.cerrado = true;
    this.pend?.no(new ErrorElm('cerrado'));
    for (const f of this.fila.splice(0)) f.no(new ErrorElm('cerrado'));
    this.alCerrar?.(motivo);
  }
  cerrar(motivo) { this.#cerrar(motivo); this.t.cerrar(); }

  #recibir(s) {
    // Algunos clones meten nulos y basura entre caracteres.
    this.buf += s.replace(/[\0\x80-\xff]/g, '');
    const i = this.buf.indexOf('>');
    if (i >= 0 && this.pend) {
      const r = this.buf.slice(0, i);
      this.buf = this.buf.slice(i + 1);
      const p = this.pend; this.pend = null;
      p.si(r);
    }
  }

  // ── Fila ──────────────────────────────────────────────────────────────
  /** Corre fn con el adaptador para ella sola. prioridad mayor pasa antes (los datos en vivo usan 0). */
  tarea(fn, prioridad = 1) {
    if (this.cerrado) return Promise.reject(new ErrorElm('cerrado'));
    return new Promise((si, no) => {
      const f = { fn, prioridad, si, no };
      const i = this.fila.findIndex((x) => x.prioridad < prioridad);
      if (i < 0) this.fila.push(f); else this.fila.splice(i, 0, f);
      this.#sigue();
    });
  }
  async #sigue() {
    if (this.ocupado) return;
    const f = this.fila.shift();
    if (!f) return;
    this.ocupado = true;
    this.enVivo = f.prioridad === 0;
    try { f.si(await f.fn()); } catch (e) { f.no(e); }
    this.ocupado = false;
    this.#sigue();
  }
  get hayFila() { return this.fila.length > 0; }

  // ── Nivel bajo ────────────────────────────────────────────────────────
  async crudo(cmd, ms = 3000) {
    if (this.cerrado) throw new ErrorElm('cerrado');
    if (this.sucio) await this.#resincronizar();
    // Lo que ahoga a los clones es la lectura en vivo sin fin; una lectura suelta aguanta más prisa.
    const falta = (this.enVivo ? this.pausa : this.pausa / 4) - (performance.now() - this.fin);
    if (falta > 0) await espera(falta);
    let r;
    try { r = await this.#mandar(cmd + '\r', ms); } catch (e) {
      if (e.id === 'tiempo') { this.sucio = true; this.mudos++; this.#anotar(cmd, '(no contestó)'); }
      throw e;
    }
    const lineas = r.replace(/\r\n?/g, '\n').split('\n').map((l) => l.trim()).filter(Boolean);
    // Si ya se le había quitado el eco y volvió, o si se presenta sin que nadie le pregunte, es que se reinició solo.
    const eco = lineas.some((l) => l.toUpperCase() === cmd.toUpperCase());
    if (this.listo && !/^AT(Z|I|WS|@)/.test(cmd) && (eco || /ELM ?327|LV ?RESET/i.test(r))) { this.perdido = true; this.reinicios++; }
    const limpio = lineas.filter((l) => l.toUpperCase() !== cmd.toUpperCase()).join('\n');
    this.#anotar(cmd, limpio);
    return limpio;
  }
  async #mandar(texto, ms) {
    this.buf = '';
    const t0 = Date.now();
    let reloj;
    try {
      return await new Promise((si, no) => {
        this.pend = { si, no };
        reloj = setTimeout(() => { this.pend = null; no(new ErrorElm('tiempo')); }, ms);
        Promise.resolve(this.t.escribir(texto)).catch(() => { this.pend = null; no(new ErrorElm('cerrado')); });
      });
    } finally { clearTimeout(reloj); this.ultimoTiempo = Date.now() - t0; this.fin = performance.now(); if (!this.enVivo) this.finOtro = this.fin; }
  }
  /** Después de un silencio: interrumpe lo que esté haciendo y espera a que vuelva a tomar el paso. */
  async #resincronizar() {
    await this.#mandar(' ', 700).catch((e) => { if (e.id === 'cerrado') throw e; });
    await espera(80);
    for (let i = 0; i < 3; i++) {
      const r = await this.#mandar('ATI\r', 1200).catch((e) => { if (e.id === 'cerrado') throw e; return ''; });
      if (/ELM|STN|OBD|v ?\d/i.test(r)) { this.sucio = false; this.#anotar('(retomar el paso)', 'OK'); return; }
      await espera(120);
    }
    this.cerrar('El escáner dejó de contestar.');
    throw new ErrorElm('cerrado');
  }
  /** Lo deja como recién configurado, sin buscar otra vez el protocolo. */
  async restablecer() {
    this.listo = false; this.perdido = false;
    for (const c of ['ATD', 'ATE0', 'ATL0', 'ATS0', 'ATH1', 'ATAT1']) await this.at(c);
    if (this.cap.largo) await this.at('ATAL');
    this.estado = {}; this.redAct = null;
    if (this.protoCarro) { this.#protocolo(this.protoCarro); await this.at(`ATSP${this.protoCarro}`); }
    this.listo = true;
  }
  /** Después de reconectar: mismo carro, mismo protocolo. Dice si el carro contesta. */
  async reanudar(proto) {
    this.protoCarro = proto;
    await this.restablecer();
    for (let i = 0; i < 2; i++) if (/41 ?00/i.test(await this.crudo('0100', 6000).catch((e) => { if (e.id === 'cerrado') throw e; return ''; }))) return true;
    return false;
  }
  #anotar(cmd, r) {
    const x = { t: Date.now(), cmd, r, ms: this.ultimoTiempo };
    this.bitacora.push(x);
    if (this.bitacora.length > 800) this.bitacora.splice(0, 200);
    this.alBitacora?.(x);
  }
  async at(cmd, ms = 1500) {
    const r = await this.crudo(cmd, ms);
    return /OK/i.test(r);
  }
  /** Manda un AT solo si el valor cambió desde la última vez. */
  async #fijar(llave, valor, cmd) {
    if (this.estado[llave] === valor) return true;
    const ok = await this.at(cmd);
    this.estado[llave] = ok ? valor : undefined;
    return ok;
  }

  // ── Arranque ──────────────────────────────────────────────────────────
  async iniciar(avisar = () => {}) {
    avisar('Despertando el adaptador');
    let id = '';
    for (let i = 0; i < 3 && !/ELM|STN|OBD|v\d/i.test(id); i++) {
      try { id = await this.crudo('ATZ', 4000); } catch (e) { if (e.id === 'cerrado') throw e; }
    }
    if (!id) throw new ErrorElm('tiempo', 'El aparato se conectó por Bluetooth pero no contesta como ELM327.');
    this.estado = {};
    for (const c of ['ATE0', 'ATL0', 'ATS0', 'ATH1', 'ATAT1']) await this.at(c);
    this.version = (await this.crudo('ATI')).replace(/\n/g, ' ') || id.replace(/\n/g, ' ');
    const sti = await this.crudo('STI');
    this.stn = /^STN/i.test(sti) ? sti.split('\n')[0] : null;
    this.cap.largo = await this.at('ATAL');
    this.pausa = this.stn ? 0 : 25;
    this.listo = true;
    avisar('Adaptador listo');
    return { version: this.version, stn: this.stn };
  }

  async voltaje() {
    const m = /(\d+\.?\d*)/.exec(await this.crudo('ATRV'));
    return m ? parseFloat(m[1]) : null;
  }

  /** Encuentra el protocolo del carro. */
  async conectarCarro(avisar = () => {}) {
    const probar = async (p, ms) => {
      await this.at(`ATSP${p}`);
      const r = await this.crudo('0100', ms);
      if (errorDe(r) || !/41 ?00/i.test(r)) return false;
      return true;
    };
    avisar('Buscando el protocolo del carro');
    let ok = false;
    try { ok = await probar(0, 14000); } catch (e) { if (e.id !== 'tiempo') throw e; await this.restablecer(); }
    if (!ok) for (const p of [6, 7, 8, 9, 5, 3, 4, 2, 1]) {
      avisar(`Probando ${PROTOCOLOS[p][0]}`);
      try { if ((ok = await probar(p, p > 2 && p < 6 ? 9000 : 4000))) break; } catch (e) { if (e.id !== 'tiempo') throw e; }
    }
    if (!ok) throw new ErrorElm('sin-conexion');
    const dpn = (await this.crudo('ATDPN')).replace(/\s/g, '').toUpperCase();
    const p = parseInt(dpn.slice(-1), 16);
    this.#protocolo(PROTOCOLOS[p] ? p : 6);
    await this.at(`ATSP${this.proto}`);
    this.protoCarro = this.proto;
    this.estado = {};
    return this.proto;
  }
  #protocolo(p) { this.proto = p; this.bits = PROTOCOLOS[p][1]; }
  get esCan() { return this.bits > 0; }

  /** Regresa a la red principal del carro. */
  aCasa() { return this.esCan ? this.#lugar(null) : null; }

  /** Cada petición va en su red: así los datos en vivo y un escaneo se pueden turnar sin estorbarse. */
  async #lugar(cab, red = null) {
    if ((this.redAct || null) !== (red || null)) await this.red(red);
    if (!red) await this.usarBits(cab ? (cab.length === 8 ? 29 : 11) : PROTOCOLOS[this.protoCarro ?? this.proto][1]);
  }

  /** Cambia entre CAN de 11 y 29 bits a la misma velocidad (varias marcas usan los dos). */
  async usarBits(bits) {
    if (!this.esCan || bits === this.bits) return;
    const p = { 6: 7, 7: 6, 8: 9, 9: 8 }[this.proto];
    // ATTP no escribe en la memoria del adaptador; ATSP es el respaldo para los que no lo tienen.
    if ((await this.at(`ATTP${p}`)) || (await this.at(`ATSP${p}`))) { this.#protocolo(p); this.estado = {}; }
  }

  // ── Qué sabe hacer este adaptador ─────────────────────────────────────
  static PRUEBAS = [
    ['ATAL', 'largo', 'Mensajes largos', '1.0'], ['ATAT1', 'adaptativo', 'Tiempos adaptativos', '1.2'],
    ['ATCAF1', 'caf', 'Formato CAN', '1.0'], ['ATCFC1', 'cfc', 'Control de flujo automático', '1.0'],
    ['ATCF7E8', 'cf', 'Filtro CAN', '1.0'], ['ATCM7F8', 'cm', 'Máscara CAN', '1.0'],
    ['ATCRA7E8', 'cra', 'Filtro por módulo', '1.3'], ['ATFCSH7E0', 'fcsh', 'Control de flujo: dirección', '1.1'],
    ['ATFCSD300000', 'fcsd', 'Control de flujo: datos', '1.1'], ['ATFCSM1', 'fcsm', 'Control de flujo manual', '1.1'],
    ['ATFCSM0', 'fcsm0', null, '1.1'], ['ATCEA', 'cea0', null, '1.4'],
    ['ATCEA40', 'cea', 'Subdirecciones (Toyota, BMW)', '1.4'], ['ATCP18', 'cp', 'CAN de 29 bits', '1.0'], ['ATST32', 'st', 'Ajuste de espera', '1.0'],
  ];
  async examinar() {
    if (this.cap.lista) return this.cap;
    const lista = [];
    for (const [cmd, id, nombre, desde] of Elm.PRUEBAS) {
      // Hay clones que entran a subdirecciones pero no saben salir: con esos ni se intenta.
      const ok = id === 'cea' && !this.cap.cea0 ? false : await this.at(cmd).catch((e) => { if (e.id === 'cerrado') throw e; return false; });
      this.cap[id] = ok;
      if (nombre) lista.push({ cmd, nombre, desde, ok });
    }
    this.cap.lista = lista;
    await this.restablecer();
    this.cap.flujo = this.cap.fcsh && this.cap.fcsd && this.cap.fcsm;
    const dice = parseFloat((/v?(\d+\.\d+)/i.exec(this.version) || [])[1]);
    const falla = lista.filter((x) => !x.ok && dice >= parseFloat(x.desde));
    this.cap.dice = dice;
    this.cap.clon = !this.stn && (dice > 2 || falla.length > 0 || dice === 1.5);
    this.cap.nivel = this.stn ? 'profesional' : falla.length === 0 ? 'completo' : this.cap.cf && this.cap.caf ? 'intermedio' : 'basico';
    return this.cap;
  }

  // ── Peticiones ────────────────────────────────────────────────────────
  async #abrirFiltro() {
    // Vuelve al filtro normal de OBD2 (7E8-7EF, o 18DAF1xx en 29 bits).
    if (this.bits === 11) return this.#filtro('7E8', '7F8');
    if (this.bits === 29) return this.#filtro('18DAF100', '1FFFFF00');
    return true;
  }
  async #filtro(id, masc) {
    const v = `${id}/${masc}`;
    if (this.estado.filtro === v || this.cap.cf === false) return true;
    const ok = (await this.at(`ATCF${id}`)) && (await this.at(`ATCM${masc}`));
    if (!ok && this.cap.cf === undefined) this.cap.cf = false; // Sin filtros el ELM usa 7E8-7EF, que alcanza para el motor.
    this.estado.filtro = ok ? v : undefined;
    return ok;
  }
  async #cabecera(cab) {
    if (this.estado.cab === cab) return;
    if (cab.length === 8) {
      if (this.estado.cp !== cab.slice(0, 2)) { await this.at(`ATCP${cab.slice(0, 2)}`); this.estado.cp = cab.slice(0, 2); }
      await this.at(`ATSH${cab.slice(2)}`);
    } else await this.at(`ATSH${cab}`);
    this.estado.cab = cab;
  }
  async espera(ms) {
    const v = Math.max(4, Math.min(255, Math.round(ms / 4)));
    await this.#fijar('st', v, `ATST${hex(v)}`);
  }

  /**
   * Pregunta a un módulo.
   * op: { cab: '7B0', rx: '7B8', sub: 0x40, filtro: ['700','700'], ms, permisoBorrar, cuantas }
   * Sin cab: pregunta general de OBD2 (7DF).
   */
  async pedir(datos, op = {}) {
    const bytes = typeof datos === 'string' ? aBytes(datos) : datos;
    revisar(bytes, op.permisoBorrar);
    if (this.perdido) await this.restablecer();
    const ext = op.sub != null;
    const ms = op.ms || 200;

    if (!this.esCan) {
      const r = await this.crudo(aHex(bytes), 9000);
      if (this.perdido && !op.otra) return this.pedir(datos, { ...op, otra: true });
      const e = errorDe(r);
      const m = armar(tramas(r, 0));
      if (!m.length) throw new ErrorElm(e || 'sin-datos');
      return m;
    }

    await this.#lugar(op.cab, op.red);
    const cab = op.cab || (this.bits === 11 ? '7DF' : '18DB33F1');
    await this.#cabecera(cab);
    if (op.filtro) await this.#filtro(...op.filtro);
    else if (op.rx) await this.#filtro(op.rx, op.rx.length === 3 ? '7FF' : '1FFFFFFF');
    else await this.#abrirFiltro();
    if (this.cap.cea !== false || ext) {
      const v = ext ? hex(op.sub) : '';
      if ((this.estado.cea || '') !== v) {
        const ok = await this.at(`ATCEA${v}`);
        if (ext && !ok) throw new ErrorElm('no-entiende', 'Este adaptador no puede entrar a subdirecciones.');
        this.estado.cea = v;
      }
    }
    await this.espera(ms);

    const normal = !op.cab || /^7E[0-7]$/.test(cab) || /^18DB33F1$|^18DA..F1$/.test(cab);
    const manual = !normal && this.cap.flujo === false && !ext;
    if (manual) return this.#pedirAMano(bytes, cab, op);

    if (!normal && this.cap.flujo !== false) {
      const dato = (ext ? hex(op.sub) : '') + '300000';
      await this.#fijar('fcsh', cab, `ATFCSH${cab}`);
      await this.#fijar('fcsd', dato, `ATFCSD${dato}`);
      await this.#fijar('fcsm', 1, 'ATFCSM1');
    } else if (this.estado.fcsm === 1) await this.#fijar('fcsm', 0, 'ATFCSM0');

    const cola = op.cuantas && this.cap.cuantas !== false ? hex(op.cuantas, 1) : '';
    let msgs = [], err = null;
    for (let intento = 0; intento < 3; intento++) {
      const r = await this.crudo(aHex(bytes) + cola, ms * 6 + 2500);
      if (this.perdido && !op.otra) return this.pedir(datos, { ...op, otra: true });
      err = errorDe(r);
      msgs = this.#mios(armar(tramas(r, this.bits), ext), bytes[0], op);
      if (err === 'no-entiende' && cola) { this.cap.cuantas = false; return this.pedir(datos, op); }
      // "Procesando": hay que darle más tiempo al módulo.
      if (msgs.length && msgs.every((m) => m.bytes[0] === 0x7f && m.bytes[2] === 0x78)) { await this.espera(1000); continue; }
      if (err === 'buffer' || err === 'can' || (!msgs.length && err === 'interrumpido')) { await espera(60); continue; }
      break;
    }
    msgs = msgs.filter((m) => !(m.bytes[0] === 0x7f && m.bytes[2] === 0x78));
    if (!msgs.length) throw new ErrorElm(err || 'sin-datos');
    return msgs;
  }
  #mios(msgs, servicio, op) {
    return msgs.filter((m) => (m.bytes[0] === servicio + 0x40 || (m.bytes[0] === 0x7f && m.bytes[1] === servicio))
      && (!op.rx || m.ecu === op.rx) );
  }

  /**
   * Los clones sin ATFCSH no saben pedir la continuación a módulos fuera de 7E0-7E7.
   * Aquí se arma la trama completa y se manda a mano el "sigue" antes de que el módulo se rinda (1 s).
   */
  async #pedirAMano(bytes, cab, op) {
    if (bytes.length > 7) throw new ErrorElm('no-entiende', 'Petición muy larga para este adaptador.');
    const trama = (b) => aHex([...b, ...Array(8 - b.length).fill(0)]);
    await this.#fijar('caf', 0, 'ATCAF0');
    if (this.cap.cfc) await this.#fijar('cfc', 0, 'ATCFC0');
    try {
      let texto = await this.crudo(trama([bytes.length, ...bytes]), 5000);
      let msgs = this.#mios(armar(tramas(texto, this.bits)), bytes[0], op);
      if (msgs.some((m) => !m.completa)) {
        texto += '\n' + await this.crudo('300000' + '0000000000', 6000);
        msgs = this.#mios(armar(tramas(texto, this.bits)), bytes[0], op);
      }
      msgs = msgs.filter((m) => !(m.bytes[0] === 0x7f && m.bytes[2] === 0x78));
      if (!msgs.length) throw new ErrorElm(errorDe(texto) || 'sin-datos');
      return msgs;
    } finally {
      await this.#fijar('caf', 1, 'ATCAF1');
      if (this.cap.cfc) await this.#fijar('cfc', 1, 'ATCFC1');
    }
  }

  /** Petición cuya respuesta no viene en formato ISO-TP (GM manda un cuadro por código). Devuelve el texto crudo. */
  async pedirSuelto(bytes, cab, rx, red = null) {
    revisar(bytes);
    await this.#lugar(cab, red);
    await this.#cabecera(cab);
    await this.#filtro(rx, '7FF');
    await this.espera(300);
    await this.#fijar('caf', 0, 'ATCAF0');
    try { const r = await this.crudo(aHex([bytes.length, ...bytes]).padEnd(16, '0'), 8000); return errorDe(r) ? '' : r; }
    finally { await this.#fijar('caf', 1, 'ATCAF1'); }
  }

  /** Redes extra que solo alcanzan los adaptadores STN: 'ms' (Ford, pines 3 y 11) y 'sw' (GM, pin 1). */
  async red(cual) {
    const p = { ms: 53, sw: 63 }[cual];
    if (p && !this.stn) throw new ErrorElm('no-entiende', 'Este adaptador no alcanza esa red.');
    this.estado = {};
    if (!p) { this.#protocolo(this.protoCarro); this.redAct = null; return this.at(`ATSP${this.protoCarro}`); }
    if (!(await this.at(`STP${p}`))) { await this.at(`ATSP${this.protoCarro}`); throw new ErrorElm('no-entiende', 'Este adaptador no alcanza esa red.'); }
    this.redAct = cual; this.bits = 11;
    return true;
  }
}
