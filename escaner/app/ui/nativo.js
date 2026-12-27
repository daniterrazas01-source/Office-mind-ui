// Puente con Android (clase Puente.java). En un navegador normal ofrece lo que se pueda por Web Serial.
import { Emisor } from './base.js';

const N = globalThis.SondaNativa;
export const esApp = !!N;
export const eventos = new Emisor();
globalThis.__sonda = (tipo, dato) => eventos.emitir(tipo, dato);

export const hayWebSerial = !esApp && 'serial' in navigator;
export const puede = { bt: esApp, wifi: esApp, ble: esApp, serial: hayWebSerial };

export const permisoBt = () => (N ? N.permisoBt() : false);
export const listaBt = () => (N ? JSON.parse(N.listaBt()) : []);
export const buscarBt = (si) => N?.buscarBt(si);
/** Otras apps de OBD2 instaladas: si corren por detrás le quitan el Bluetooth a esta. */
export const otrasApps = () => (N?.otrasApps ? JSON.parse(N.otrasApps()) : []);
export const ajustesApp = (p) => N?.ajustesApp?.(p);
export const porQueAbrio = () => (N?.porQueAbrio ? N.porQueAbrio() : 'navegador');
export const ajustesBt = () => N?.ajustesBt();
export const despierta = (si) => (N ? N.despierta(si) : si ? navigator.wakeLock?.request('screen').catch(() => {}) : null);
export const versionApp = () => (N?.codigoVersion ? N.codigoVersion() : 0);
export const pedirVersion = () => N?.pedirVersion?.();
export const colorBarra = (c, claro) => N?.colorBarra(c, claro);
export const vibrar = (ms) => (N ? N.vibrar(ms) : navigator.vibrate?.(ms));
export const hablar = (t) => { if (N) return N.hablar(t); if ('speechSynthesis' in globalThis) { const u = new SpeechSynthesisUtterance(t); u.lang = 'es-MX'; speechSynthesis.speak(u); } };
export const abrirWeb = (u) => (N ? N.abrirWeb(u) : open(u, '_blank', 'noopener'));
export function compartir(nombre, tipo, texto) {
  if (N) return N.compartir(nombre, tipo, texto);
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([texto], { type: tipo })); a.download = nombre; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export function imprimir(titulo, html) {
  if (N) return N.imprimir(titulo, html);
  const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;width:0;height:0;border:0'; f.srcdoc = html; f.onload = () => { f.contentWindow.print(); setTimeout(() => f.remove(), 60000); }; document.body.append(f);
}

let soltarPrevio = null;
/** Cancela un intento de conexión a medias. */
export const cancelar = () => { soltarPrevio?.(); soltarPrevio = null; N?.desconectar(); };

/** Abre un transporte: { escribir, cerrar, alRecibir, alCerrar } */
export function abrir(tipo, dir) {
  if (tipo === 'serial') return abrirSerial();
  cancelar();
  return new Promise((si, no) => {
    const quitar = [];
    soltarPrevio = () => quitar.forEach((f) => f());
    const t = { escribir: (s) => N.escribir(s), cerrar: () => { quitar.forEach((f) => f()); N.desconectar(); }, alRecibir: null, alCerrar: null };
    let abierto = false;
    quitar.push(eventos.al('dato', (s) => t.alRecibir?.(s)));
    quitar.push(eventos.al('conectado', (modo) => { abierto = true; t.modo = modo; si(t); }));
    quitar.push(eventos.al('cerrado', (motivo) => { quitar.forEach((f) => f()); if (abierto) t.alCerrar?.(motivo); else no(new Error((motivo || 'No se pudo conectar con el adaptador.').split('|')[0])); }));
    N.conectar(tipo, dir);
  });
}
async function abrirSerial() {
  const p = await navigator.serial.requestPort({ allowedBluetoothServiceClassIds: ['00001101-0000-1000-8000-00805f9b34fb'], filters: [] });
  await p.open({ baudRate: 38400 });
  const w = p.writable.getWriter(), r = p.readable.getReader(), en = new TextEncoder(), de = new TextDecoder();
  const t = { escribir: (s) => w.write(en.encode(s)), cerrar: async () => { try { await r.cancel(); w.releaseLock(); await p.close(); } catch { /* ya estaba cerrado */ } } };
  (async () => { try { for (;;) { const { value, done } = await r.read(); if (done) break; t.alRecibir?.(de.decode(value)); } } catch { /* se desconectó */ } t.alCerrar?.(); })();
  return t;
}
