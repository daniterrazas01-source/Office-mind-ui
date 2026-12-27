// Conductor del ELM327 (y de los STN de OBDLink). Una sola petición a la vez, con fila de espera.
import { tramas, armar, errorDe, aBytes, aHex, hex } from './isotp.js';
import { revisar } from './seguridad.js';

export const PROTOCOLOS = {
  1: ['J1850 PWM', 0, [2, 10]], 2: ['J1850 VPW', 0, [2]], 3: ['ISO 9141-2', 0, [7, 15]],
  4: ['KWP2000 lento', 0, [7, 15]], 5: ['KWP2000 rápido', 0, [7, 15]],
  6: ['CAN 11 bits, 500 kbps', 11, [6, 14]], 7: ['CAN 29 bits, 500 kbps', 29, [6, 14]],
  8: ['CAN 11 bits, 250 kbps', 11, [6, 14]], 9: ['CAN 29 bits, 250 kbps', 29, [6, 14]],
};

/**
 * Formas de oír a un módulo que contesta fuera de 7E8-7EF. "cfcm" y "cra" son las normales. Las demás son para clones
 * que las hacen a medias: "libre" (de fábrica ya oye todo), "suma" (ATCRA agrega en vez de reemplazar) y las que
 * pueden trabar al adaptador, que solo se prueban si el usuario lo pide.
 */
const base8 = (id) => parseInt(id, 16) & 0x7f8;
const FORMAS = {
  cfcm: (id, masc) => [`ATCF${id}`, `ATCM${masc}`], cra: (id) => [`ATCRA${id}`],
  libre: () => [], suma: (id) => [`ATCRA${id}`],
  cf: (id) => [`ATCF${hex(base8(id), 3)}`], cf8: (id) => [`ATCF${hex(base8(id), 8)}`], cra8: (id) => [`ATCRA${id.padStart(8, '0')}`],
  cfcm8: (id) => [`ATCF${id.padStart(8, '0')}`, 'ATCM000007FF'], ar: () => ['ATAR'], sh6: () => [],
};
export const FORMAS_SEGURAS = ['libre', 'suma'];
export const FORMAS_RARAS = ['cf', 'cra8', 'cf8', 'cfcm8', 'ar', 'sh6', 'cfcm'];
// Nuestro adaptador (carpeta adaptador/): lo que sabe hacer no hay que averiguarlo con el carro, lo escribimos nosotros.
const PROPIO = { fijo: true, espera: true, cabecera: true, contar: true, par: true, trio: true, largos: true, caf: true, cfc: true, fc: true, fcFuera: true, cea: true, cp: true, cfcm: true, cfcmReal: true, filtro: 'cfcm' };
// Pruebas inofensivas. Un "no" pudo ser un tropiezo del Bluetooth y dejarlo lento para siempre: se repiten una vez, en otra conexión.
const DUDOSAS = new Set(['fijo', 'espera', 'cabecera', 'contar', 'par']);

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
  'sordo': 'El carro contestó al principio, pero el escáner dejó de oírlo. Desconéctalo 10 segundos y vuelve a intentar.',
  'muy-largo': 'Este escáner no puede mandar preguntas tan largas.',
  'sin-filtro': 'Este escáner no puede oír a los módulos fuera del motor y la transmisión.',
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
    /**
     * Lo que este adaptador hace DE VERDAD, comprobado con el carro. Un "OK" no basta: hay clones que contestan OK y
     * se quedan sordos. Se guarda por adaptador; lo que se estaba probando cuando se trabó queda en false.
     */
    this.perfil = {};
    this.alPerfil = null;
    this.filtroAct = null;
    this.filtroSupuesto = null;
    this.filtroPrueba = undefined;
    this.directo = undefined; // Este carro acepta que se le hable a una sola computadora.
    this.alTrabar = null; // (comando, ya había contestado a eso antes) → se quedó mudo con esto
    this.contestadas = new Set();
    transporte.alRecibir = (s) => this.#recibir(s);
    transporte.alCerrar = (motivo) => this.#cerrar(motivo);
  }

  #cerrar(motivo) {
    if (this.cerrado) return;
    this.cerrado = true;
    this.corriente?.(null);
    this.pend?.no(new ErrorElm('cerrado'));
    for (const f of this.fila.splice(0)) f.no(new ErrorElm('cerrado'));
    this.alCerrar?.(motivo);
  }
  cerrar(motivo) { this.#cerrar(motivo); this.t.cerrar(); }

  #recibir(s) {
    if (this.corriente) { this.corriente(s); return; }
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

  /**
   * Corriente de datos (solo el adaptador propio): manda sin parar hasta que se le dice alto. Va dentro de una tarea, porque mientras
   * dura no contesta otra cosa. alTexto recibe lo que llega, o null si se cayó la conexión. Devuelve la función que la detiene.
   */
  async fluir(cmd, alTexto) {
    let previo = '', arranco, fallo, parar;
    const empezo = new Promise((si, no) => { arranco = si; fallo = no; });
    const reloj = setTimeout(() => fallo(new ErrorElm('tiempo')), 3000);
    let fase = 'arranca', cola = '';
    this.corriente = (s) => {
      if (s === null) { this.corriente = null; if (fase === 'arranca') fallo(new ErrorElm('cerrado')); else { alTexto(null); parar?.(); } return; }
      if (fase === 'arranca') {
        previo += s;
        const m = /^[\s\S]*?\bOK\r\n?/.exec(previo);
        if (m) { fase = 'corre'; arranco(); const r = previo.slice(m[0].length); if (r) alTexto(r); } else if (previo.includes('>')) { this.corriente = null; fallo(new ErrorElm('no-entiende', /SIN CARRO/.test(previo) ? MENSAJES['sin-conexion'] : undefined)); }
        return;
      }
      if (fase === 'para') { cola += s; const i = cola.indexOf('FIN'); if (i >= 0 && cola.indexOf('>', i) >= 0) { alTexto(cola.slice(0, i)); this.corriente = null; parar(); } return; }
      alTexto(s);
    };
    try { await this.t.escribir(cmd + '\r'); await empezo; } catch (e) { this.corriente = null; throw e; } finally { clearTimeout(reloj); }
    return async () => {
      if (fase !== 'corre' || this.cerrado) return;
      fase = 'para';
      await new Promise((si) => { parar = si; setTimeout(si, 2000); Promise.resolve(this.t.escribir(' ')).catch(si); });
      this.corriente = null; this.fin = performance.now(); this.estado = {};
    };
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
      if (e.id === 'tiempo') { this.sucio = true; this.mudos++; this.#anotar(cmd, '(no contestó)'); this.alTrabar?.(cmd, this.contestadas.has(cmd)); }
      throw e;
    }
    if (this.contestadas.size < 600) this.contestadas.add(cmd);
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
    this.estado = {}; this.redAct = null; this.filtroAct = null;
    if (this.protoCarro) { this.#protocolo(this.protoCarro); await this.at(`ATSP${this.perfil.fijo === false ? 0 : this.protoCarro}`); }
    this.listo = true;
  }
  /** Después de reconectar: mismo carro, mismo protocolo. Dice si el carro contesta. */
  async reanudar(proto) {
    this.protoCarro = proto;
    await this.restablecer();
    return this.oye();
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
    this.propio = /^SONDA/i.test(sti) ? sti.split('\n')[0] : null;
    this.cap.largo = await this.at('ATAL');
    this.pausa = this.fuerte ? 0 : 25;
    this.listo = true;
    avisar('Adaptador listo');
    return { version: this.version, stn: this.stn };
  }

  /** Un adaptador que no hay que cuidar: aguanta 6 datos por pregunta, respuestas largas y sin respiro entre una y otra. */
  get fuerte() { return !!(this.stn || this.propio); }

  async voltaje() {
    const m = /(\d+\.?\d*)/.exec(await this.crudo('ATRV'));
    const v = m ? parseFloat(m[1]) : 0;
    return v > 3 ? v : null; // menos que eso no es una batería: el adaptador está alimentado por USB o no la mide
  }

  /** Encuentra el protocolo del carro. previo: el que funcionó la última vez con este escáner; se prueba primero porque buscar tarda. */
  async conectarCarro(avisar = () => {}, previo = null) {
    const probar = async (p, ms) => {
      await this.at(`ATSP${p}`);
      const r = await this.crudo('0100', ms);
      if (errorDe(r) || !/41 ?00/i.test(r)) return false;
      return true;
    };
    avisar('Buscando el protocolo del carro');
    if (this.propio) this.perfil = { ...this.perfil, ...PROPIO };
    let ok = false;
    const intentar = async (p, ms) => { try { ok = await probar(p, ms); } catch (e) { if (e.id !== 'tiempo') throw e; await this.restablecer(); } };
    if (PROTOCOLOS[previo]) await intentar(previo, previo > 2 && previo < 6 ? 9000 : 3500);
    if (!ok) await intentar(0, 14000);
    if (!ok) for (const p of [6, 7, 8, 9, 5, 3, 4, 2, 1]) {
      avisar(`Probando ${PROTOCOLOS[p][0]}`);
      try { if ((ok = await probar(p, p > 2 && p < 6 ? 9000 : 4000))) break; } catch (e) { if (e.id !== 'tiempo') throw e; }
    }
    if (!ok) throw new ErrorElm('sin-conexion');
    const dpn = (await this.crudo('ATDPN')).replace(/\s/g, '').toUpperCase();
    const p = parseInt(dpn.slice(-1), 16);
    this.#protocolo(PROTOCOLOS[p] ? p : 6);
    this.protoCarro = this.proto;
    this.estado = {};
    if (this.esCan) await this.#conocer(avisar);
    // Antes de CAN no hay casi nada que aprender: solo si acepta que se le diga cuántas respuestas esperar. Con eso contesta al instante.
    else { await this.#comprobar('contarK', [], '01001'); if (this.perdido) await this.restablecer(); }
    return this.proto;
  }

  /** ¿Todavía oye al carro? */
  async oye(cmd = '0100') {
    for (let i = 0; i < 2; i++) {
      const r = await this.crudo(cmd, 6000).catch((e) => { if (e.id === 'cerrado') throw e; return ''; });
      if (/41 ?00/i.test(r)) return true;
    }
    return false;
  }
  #anotarPerfil(k, v) { this.perfil[k] = v; this.alPerfil?.(this.perfil); }
  /** Lo que ya se sabe de esto, o undefined si toca probarlo. */
  #sabe(k) {
    if (this.perfil[k] !== false || this.perfil['traba.' + k] || !DUDOSAS.has(k) || this.perfil['otra.' + k]) return this.perfil[k];
    this.#anotarPerfil('otra.' + k, true);
    return undefined;
  }
  /** Se apunta como malo antes de probarlo: si se traba a la mitad, así se queda y nunca más se le manda. */
  #empieza(k) { this.perfil['traba.' + k] = true; this.#anotarPerfil(k, false); }
  #termina(k, v) { delete this.perfil['traba.' + k]; this.#anotarPerfil(k, v); return v; }
  /** Aplica un comando y comprueba con el carro que no estorbe. Si estorba, lo descarta para siempre y se repone. */
  async #comprobar(llave, cmds, pregunta = '0100', veces = 1) {
    const ya = this.#sabe(llave);
    if (ya !== undefined) return ya;
    this.#empieza(llave);
    let ok = false;
    for (let i = 0; i < veces && !ok; i++) {
      ok = (await this.#mandarTodos(cmds)) && await this.oye(pregunta);
      if (!ok && !(await this.revivir())) throw new ErrorElm('sordo');
    }
    return this.#termina(llave, ok);
  }
  /** Al revés: apunta el filtro a otro lado y confirma que deja de oír al motor. Si lo sigue oyendo, el "OK" era de adorno. */
  async #excluye(llave, cmds) {
    if (this.perfil[llave] !== undefined) return this.perfil[llave];
    this.#anotarPerfil(llave, false);
    const puso = await this.#mandarTodos(cmds);
    const r = await this.crudo('0100', 6000).catch((e) => { if (e.id === 'cerrado') throw e; return ''; });
    if (!(await this.revivir())) throw new ErrorElm('sordo');
    this.#anotarPerfil(llave, puso && !/41 ?00/i.test(r));
    return this.perfil[llave];
  }
  async #mandarTodos(cmds) {
    let ok = true;
    for (const c of cmds) ok = (await this.at(c).catch((e) => { if (e.id === 'cerrado') throw e; return false; })) && ok;
    return ok;
  }
  /** Lo regresa a un estado en que sí oye al carro: primero por las buenas, luego reiniciando el chip. */
  async revivir() {
    await this.restablecer();
    if (await this.oye()) return true;
    await this.crudo('ATZ', 4000).catch((e) => { if (e.id === 'cerrado') throw e; });
    const fijo = this.perfil.fijo; this.perfil.fijo = false; // Con protocolo automático, como en el arranque.
    try { await this.restablecer(); return await this.oye(); } finally { this.perfil.fijo = fijo; }
  }
  async #conocer(avisar) {
    const nuevo = ['fijo', 'espera'].some((k) => this.perfil[k] === undefined);
    if (nuevo) avisar('Conociendo tu escáner');
    if (nuevo && !(await this.oye()) && !(await this.revivir())) throw new ErrorElm('sordo');
    await this.#comprobar('fijo', [`ATSP${this.proto}`]);
    await this.#comprobar('espera', ['ATST32']);
    // ¿El carro acepta que se le hable directo a una computadora? Eso depende del carro: se prueba en cada conexión.
    const ecus = tramas(await this.crudo('0100', 6000).catch((e) => { if (e.id === 'cerrado') throw e; return ''; }), this.bits).map((t) => t.ecu).sort();
    const ecu = ecus[0], cab = !ecu ? null : ecu.length === 3 ? [`ATSH${hex(parseInt(ecu, 16) - 8, 3)}`] : [`ATCP${ecu.slice(0, 2)}`, `ATSHDA${ecu.slice(6)}F1`];
    this.directo = false;
    const sabe = this.#sabe('cabecera'); // Lo del adaptador se recuerda; lo del carro no.
    if (cab && sabe !== false) {
      if (sabe === undefined) this.#empieza('cabecera');
      const puso = await this.#mandarTodos(cab);
      if (sabe === undefined) this.#termina('cabecera', puso);
      this.directo = puso && await this.oye();
    }
    if (this.directo) {
      const d = (await this.#comprobar('contar', cab, '01001')) ? '1' : '';
      if (!this.fuerte) {
        await this.#aguanta('par', cab, '010C0D' + d);
        // Con tres datos juntos los que dicen ser v2 se quedan mudos: ni se les prueba.
        if (this.dice >= 2) { if (this.perfil.trio === undefined) this.#anotarPerfil('trio', false); } else await this.#aguanta('trio', cab, '010C0D05' + d);
      }
    }
    await this.restablecer();
    if (!(await this.oye()) && !(await this.revivir())) throw new ErrorElm('sordo');
  }
  get dice() { return parseFloat((/v?(\d+\.\d+)/i.exec(this.version) || [])[1]); }
  /** Cuántos datos en vivo se le pueden pedir en una sola pregunta. */
  get juntos() { return this.fuerte ? 6 : this.perfil.par === false ? 1 : this.perfil.trio ? 3 : 2; }
  /** El adaptador se quedó mudo con algo así: no se le vuelve a pedir. */
  descartar(llave) { if (this.perfil[llave] !== false) this.#anotarPerfil(llave, false); }
  /** ¿Contesta algo a esta pregunta, lo que sea, o se la traga? Hay clones que se quedan mudos con las largas. */
  async #aguanta(llave, cabs, cmd) {
    const ya = this.#sabe(llave);
    if (ya !== undefined) return ya;
    this.#empieza(llave);
    await this.#mandarTodos(cabs);
    const r = await this.crudo(cmd, 1500).catch((e) => { if (e.id !== 'tiempo') throw e; return null; });
    this.#termina(llave, r !== null);
    if (r === null && !(await this.revivir())) throw new ErrorElm('sordo');
    return this.perfil[llave];
  }
  /** Preguntas de 4 bytes o más (KWP, borrar por UDS). Se comprueba la primera vez que hacen falta, con algo inofensivo. */
  async #largos() {
    if (this.perfil.largos !== undefined || this.fuerte) return this.perfil.largos !== false;
    await this.#lugar(null);
    await this.#abrirFiltro();
    await this.#cabecera(this.bits === 11 ? '7DF' : '18DB33F1');
    return this.#aguanta('largos', [], '010C0D05');
  }
  /**
   * Prueba una forma de oír a los demás módulos preguntándoles a los más comunes de la marca.
   * objetivos: [{ cab, rx }]. Si alguno contesta, esa forma se queda. Devuelve los que contestaron.
   */
  async probarForma(modo, objetivos) {
    const k = 'forma.' + modo, segura = FORMAS_SEGURAS.includes(modo);
    if (!segura) { if (this.perfil[k] !== undefined || (modo === 'cfcm' && this.perfil.cfcm === false)) return []; this.#anotarPerfil(k, false); }
    const oidos = [];
    this.filtroPrueba = modo;
    try {
      for (const o of objetivos) for (const p of segura ? ['3E00'] : ['3E00', '1001']) {
        const r = await this.pedir(p, { cab: o.cab, rxProbable: o.rx, filtro: ['700', '700'], ms: 120 }).catch((e) => { if (e.id === 'cerrado') throw e; return []; });
        if (r.some((m) => m.ecu === o.rx)) { oidos.push(o); break; }
      }
    } finally { this.filtroPrueba = undefined; }
    if (oidos.length) { this.#anotarPerfil(k, true); this.#anotarPerfil('filtro', modo); if (this.cap.nivel === 'basico') this.cap.nivel = 'intermedio'; const x = this.cap.lista?.find((y) => /^filtro/.test(y.cmd)); if (x) x.ok = true; }
    if (!(await this.revivir())) throw new ErrorElm('sordo');
    return oidos;
  }
  /** Busca una forma de oír a los módulos que contestan fuera de 7E8-7EF, y la comprueba con el motor. */
  async probarFiltros() {
    if (this.perfil.filtro !== undefined) return this.perfil.filtro;
    if (this.esCan) await this.#general();
    const bueno = this.fuerte || this.dice < 2;
    // Sin un motor de 11 bits que conteste no hay contra qué comprobar.
    if (!this.esCan || PROTOCOLOS[this.protoCarro ?? this.proto][1] !== 11) { this.filtroSupuesto = bueno ? 'cfcm' : 'cra'; return this.filtroSupuesto; }
    const M = {
      cra: async () => (await this.#comprobar('cra', ['ATCRA7E8'], '0100', 2)) && (await this.#excluye('craReal', ['ATCRA7D9'])) && (await this.#comprobar('craFuera', ['ATCRA7E8', 'ATCRA']), true),
      cfcm: async () => (await this.#comprobar('cfcm', ['ATCF700', 'ATCM700'])) && this.#excluye('cfcmReal', ['ATCF7D9', 'ATCM7FF']),
    };
    let cual = null;
    for (const n of bueno ? ['cfcm', 'cra'] : ['cra', 'cfcm']) {
      // Los "v2" que contestan OK a todo sin hacerlo se quedan sordos o se traban con ATCF/ATCM: no se les manda si el usuario no lo
      // pide. El que contesta "?" a lo que no conoce es sincero, y con ese sí vale la pena.
      if (n === 'cfcm' && !bueno && !this.perfil.sincero) continue;
      if (await M[n]()) { cual = n; break; }
      if (n === 'cra' && this.bitacora.slice(-60).some((b) => b.cmd === 'ATCRA7E8' && b.r === '?')) this.#anotarPerfil('sincero', true);
    }
    if (!(await this.revivir())) throw new ErrorElm('sordo');
    this.#anotarPerfil('filtro', cual);
    return cual;
  }
  #protocolo(p) { this.proto = p; this.bits = PROTOCOLOS[p][1]; }
  get esCan() { return this.bits > 0; }
  /** La red de GM hasta 2007 (SAE J1850 VPW, "Clase 2"): ahí sí se le puede hablar a cada módulo aunque no sea CAN. */
  get esClase2() { return this.proto === 2; }

  /** Vuelve a la pregunta general: las pruebas se comprueban con el motor, no con el último módulo al que se le habló. */
  async #general() { await this.#lugar(null); await this.#cabecera(this.bits === 11 ? '7DF' : '18DB33F1'); }
  /** Regresa a la red principal del carro. */
  aCasa() { return this.esCan ? this.#lugar(null) : this.#cabeceraVieja(null); }
  /**
   * ¿Trae el circuito de J1850, la red de GM y Ford hasta 2007? Muchos clones chicos no, aunque digan que sí. Se puede probar en
   * cualquier carro: el chip se oye a sí mismo al hablar y, si falta la pieza, lo nota. Devuelve lo que contestó cada red.
   */
  async probarJ1850() {
    if (this.perfil['traba.j1850']) return { vpw: '(la vez pasada se trabó con esto)', pwm: '(no se probó)' };
    this.#empieza('j1850');
    const r = {};
    for (const [n, p] of [['vpw', 2], ['pwm', 1]]) {
      const puso = (await this.at(`ATTP${p}`).catch((e) => { if (e.id === 'cerrado') throw e; return false; }));
      r[n] = puso ? await this.crudo('0100', 5000).catch((e) => { if (e.id === 'cerrado') throw e; return '(no contestó)'; }) : '?';
    }
    this.#termina('j1850', `${r.vpw} / ${r.pwm}`.replace(/\n/g, ' ').slice(0, 60));
    if (!(await this.revivir())) throw new ErrorElm('sordo');
    return r;
  }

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
  // [clave en el perfil, comandos, nombre para la pantalla, versión desde la que existe]
  static PRUEBAS = [
    ['caf', ['ATCAF0', 'ATCAF1'], 'Formato CAN', '1.0'], ['cfc', ['ATCFC0', 'ATCFC1'], 'Control de flujo automático', '1.0'],
    ['fc', ['ATFCSH7E0', 'ATFCSD300000', 'ATFCSM1'], 'Mensajes largos de otros módulos', '1.1'], ['fcFuera', ['ATFCSH7E0', 'ATFCSD300000', 'ATFCSM1', 'ATFCSM0'], null, '1.1'],
    ['cea', ['ATCEA40', 'ATCEA'], 'Subdirecciones (Toyota, BMW)', '1.4'], ['cp', ['ATCP18'], 'CAN de 29 bits', '1.0'],
  ];
  /** Qué más sabe hacer, comprobado contra el carro. Se hace una vez por adaptador, antes del primer escaneo de módulos. */
  async examinar() {
    if (this.cap.lista) return this.cap;
    if (this.esCan) await this.#general();
    const lista = [];
    for (const [k, cmds, nombre, desde] of Elm.PRUEBAS) {
      const ok = this.esCan && this.protoCarro ? await this.#comprobar(k, cmds) : false;
      if (nombre) lista.push({ cmd: cmds.join(' '), nombre, desde, ok });
    }
    if (this.esCan && this.protoCarro) lista.unshift({ cmd: `filtro ${await this.probarFiltros()}`, nombre: 'Oír a los demás módulos', desde: '1.0', ok: !!this.filtroModo });
    await this.restablecer();
    const P = this.perfil;
    this.cap.cfc = P.cfc; this.cap.cea = P.cea;
    this.cap.flujo = P.flujo !== false && !!P.fc && !!P.fcFuera;
    if (P.caf === false) this.#anotarPerfil('manual', false);
    const { dice } = this;
    const falla = lista.filter((x) => !x.ok && dice >= parseFloat(x.desde));
    this.cap.dice = dice;
    this.cap.clon = !this.fuerte && (dice >= 2 || dice === 1.5 || falla.length > 0);
    this.cap.nivel = this.fuerte ? 'profesional' : this.esCan && !this.filtroModo ? 'basico' : falla.length === 0 ? 'completo' : 'intermedio';
    this.cap.lista = lista;
    return this.cap;
  }

  // ── Peticiones ────────────────────────────────────────────────────────
  /**
   * De fábrica el ELM327 ya deja pasar las respuestas de OBD2 (7E8-7EF, 18DAF1xx), así que para el motor no se toca
   * ningún filtro. Solo se quita el que haya puesto un escaneo de módulos.
   */
  async #abrirFiltro() {
    if (this.filtroAct == null) return;
    if (this.filtroModo === 'cfcm') { await this.#filtro(...(this.bits === 11 ? ['7E8', '7F8'] : ['18DAF100', '1FFFFF00'])); return; }
    // Estas no le quitan el oído al motor: no hay nada que deshacer.
    if (['libre', 'suma', 'ar', 'sh6'].includes(this.filtroModo)) { this.filtroAct = null; return; }
    if (this.filtroModo === 'cra' && this.perfil.craFuera !== false && await this.at('ATCRA')) { this.filtroAct = null; return; }
    await this.restablecer();
  }
  /** Escuchar a módulos fuera del rango normal. Usa solo el método que ya se comprobó con este adaptador. */
  async #filtro(id, masc) {
    const modo = this.filtroModo, v = `${modo} ${id}/${masc}`;
    if (this.filtroAct === v) return;
    // En 29 bits solo sirven las dos normales; las raras son un truco de 11 bits.
    if (!FORMAS[modo] || !id || (this.bits === 29 && !['cfcm', 'cra'].includes(modo))) throw new ErrorElm('sin-filtro');
    for (const c of FORMAS[modo](id, masc)) if (!(await this.at(c))) throw new ErrorElm('sin-filtro');
    this.filtroAct = v;
  }
  get filtroModo() { return this.filtroPrueba || (this.perfil.filtro !== undefined ? this.perfil.filtro : this.filtroSupuesto); }
  async #cabecera(cab) {
    if (this.estado.cab === cab) return;
    // Recién puesto el protocolo ya trae la dirección general: no hay que mandarla.
    if (this.estado.cab === undefined && (cab === '7DF' || cab === '18DB33F1')) { this.estado.cab = cab; return; }
    if (cab.length === 8) {
      if (this.estado.cp !== cab.slice(0, 2)) { await this.at(`ATCP${cab.slice(0, 2)}`); this.estado.cp = cab.slice(0, 2); }
      await this.at(`ATSH${cab.slice(2)}`);
    } else await this.at(`ATSH${this.filtroModo === 'sh6' && !/^7E/.test(cab) ? '000' : ''}${cab}`);
    this.estado.cab = cab;
  }
  /** Antes de CAN la dirección son 3 bytes: prioridad, a quién y quién pregunta. null: la pregunta general de OBD2. */
  async #cabeceraVieja(cab) {
    if ((this.estado.cabV || null) === cab) return;
    await this.at(`ATSH${cab || { 1: '616AF1', 4: 'C233F1', 5: 'C233F1' }[this.proto] || '686AF1'}`);
    this.estado.cabV = cab;
  }
  async espera(ms) {
    if (this.perfil.espera === false) return;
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
    revisar(bytes, op.permisoBorrar, this.esClase2);
    if (this.perdido) await this.restablecer();
    const ext = op.sub != null;
    const ms = op.ms || 200;

    if (!this.esCan) {
      await this.#cabeceraVieja(op.cab || null);
      await this.espera(op.cab ? ms : 200);
      const r = await this.crudo(aHex(bytes) + (op.cuantas && this.perfil.contarK ? hex(op.cuantas, 1) : ''), 9000);
      if (this.perdido && !op.otra) return this.pedir(datos, { ...op, otra: true });
      const e = errorDe(r);
      const m = armar(tramas(r, 0)).filter((x) => !op.rx || x.ecu === op.rx);
      if (!m.length) throw new ErrorElm(e || 'sin-datos');
      return m;
    }

    // Fuera del motor y la transmisión se usan comandos que hay que haber comprobado antes.
    const normal = !op.cab || /^7E[0-7]$|^18DB33F1$|^18DA..F1$/.test(op.cab);
    if (!normal && !this.cap.lista) await this.examinar();
    if (bytes.length > 3 && !op.vivo && !(await this.#largos())) throw new ErrorElm('muy-largo');
    const comun = op.rx ? /^7E[89A-F]$|^18DAF1/.test(op.rx) : !op.filtro || op.filtro[0] === '7E8' || op.filtro[0] === '18DAF100';
    if (!comun) await this.probarFiltros();
    await this.#lugar(op.cab, op.red);
    const cab = op.cab || (this.bits === 11 ? '7DF' : '18DB33F1');
    if (comun) await this.#abrirFiltro();
    else if (op.filtro && this.filtroModo === 'cfcm') await this.#filtro(...op.filtro);
    else await this.#filtro(op.rx || op.rxProbable, cab.length === 3 ? '7FF' : '1FFFFFFF');
    await this.#cabecera(cab);
    if (this.cap.cea !== false || ext) {
      const v = ext ? hex(op.sub) : '';
      if ((this.estado.cea || '') !== v) {
        const ok = await this.at(`ATCEA${v}`);
        if (ext && !ok) throw new ErrorElm('no-entiende', 'Este adaptador no puede entrar a subdirecciones.');
        this.estado.cea = v;
      }
    }
    await this.espera(ms);

    const manual = !normal && bytes[0] !== 0x3e && this.cap.flujo === false && !ext && this.perfil.manual !== false;
    if (manual) return this.#pedirAMano(bytes, cab, op);

    // Para solo saludar (3E) la respuesta es corta: no hace falta preparar el mensaje largo.
    if (!normal && this.cap.flujo !== false && bytes[0] !== 0x3e) {
      const dato = (ext ? hex(op.sub) : '') + '300000';
      await this.#fijar('fcsh', cab, `ATFCSH${cab}`);
      await this.#fijar('fcsd', dato, `ATFCSD${dato}`);
      await this.#fijar('fcsm', 1, 'ATFCSM1');
    } else if (this.estado.fcsm === 1) await this.#fijar('fcsm', 0, 'ATFCSM0');

    const cola = op.cuantas && this.cap.cuantas !== false ? hex(op.cuantas, 1) : '';
    let msgs = [], err = null;
    for (let intento = 0; intento < 3; intento++) {
      const r = await this.crudo(aHex(bytes) + cola, op.tope || ms * 6 + 2500);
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
    // Dijo que sabía pedir la continuación y no llegó: de aquí en adelante se le pide a mano.
    if (!normal && !ext && msgs.some((m) => !m.completa) && this.perfil.manual !== false) {
      if (this.estado.fcsm === 1) await this.#fijar('fcsm', 0, 'ATFCSM0');
      const r = await this.#pedirAMano(bytes, cab, op).catch((e) => { if (e.id === 'cerrado') throw e; return []; });
      const sirve = r.length > 0 && r.every((m) => m.completa);
      if (sirve) this.cap.flujo = false;
      this.#anotarPerfil(sirve ? 'flujo' : 'manual', false);
      if (sirve) return r;
    }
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
    } catch (e) {
      if (e.id === 'tiempo') this.descartar('manual');
      throw e;
    } finally {
      await this.#fijar('caf', 1, 'ATCAF1');
      if (this.cap.cfc) await this.#fijar('cfc', 1, 'ATCFC1');
    }
  }

  /** Petición cuya respuesta no viene en formato ISO-TP (GM manda un cuadro por código). Devuelve el texto crudo. */
  async pedirSuelto(bytes, cab, rx, red = null) {
    revisar(bytes);
    await this.probarFiltros();
    await this.#lugar(cab, red);
    await this.#filtro(rx, '7FF');
    await this.#cabecera(cab);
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
