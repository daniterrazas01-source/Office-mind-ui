// Los droides agentes: viven en el Taller 2 y salen cuando una sesión de Terrazas usa agentes. Aquí van quiénes son, a qué
// agentes les tocan (repartir) y cómo se dibuja cada uno. Funciones puras, con pruebas; la página pone el lápiz (R, disco…).

/* ---------- Cómo se dibujan ----------
   p = { R, disco, alfa, K, x, y, dir, lado, paso, camina, duerme, teclea, giro, t, s }: y es el piso, lado -1/0/1 */
const caja = (p, x, y, w, h, c, luz) => { p.R(x, y, w, h, p.K); p.R(x + 1, y + 1, w - 2, h - 2, c); if (luz) p.R(x + 1, y + 1, w - 2, 1, luz); };
const ojo = (p, x, y, w, h, c) => p.R(x, y, w, h, p.duerme ? '#2a2f38' : c);
const sombra = (p, w) => p.R(p.x - w, p.y - 1, w * 2 + 1, 2, 'rgba(0,0,0,0.24)');

/* El cuerpo de los que caminan en dos piernas: cambian las medidas, los colores, el pecho y la cabeza */
function humano(p, o) {
  const { R, K, x, y, lado, paso, camina, teclea, t, s } = p, { c, luz, osc, pierna, torso, medio, brazo } = o;
  const yt = y - pierna - torso, sube = camina && paso % 2 ? 1 : 0, h = yt - sube, mw = lado ? Math.max(2, medio - 1) : medio;
  sombra(p, medio + 3);
  if (lado) for (const [d, col] of [[paso === 1 ? -3 : paso === 3 ? 2 : -1, osc], [paso === 1 ? 2 : paso === 3 ? -3 : 0, c]]) {
    const xp = x - 1 + d * (camina ? 1 : 0.5) | 0; R(xp - 1, y - pierna - 1, 4, pierna + 1, K); R(xp, y - pierna, 2, pierna - 1, col); R(xp - (lado < 0 ? 1 : 0), y - 2, 3, 1, osc);
  } else for (const q of [-1, 1]) {
    const al = camina && paso === (q < 0 ? 1 : 3) ? 2 : 0, xp = q < 0 ? x - 4 : x + 1;
    R(xp, y - pierna - 1, 4, pierna + 1 - al, K); R(xp + 1, y - pierna, 2, pierna - 1 - al, q < 0 ? c : osc); R(xp + 1, y - 2 - al, 2, 1, o.pie || osc); R(xp + 1, y - Math.round(pierna / 2) - 1, 2, 1, luz);
  }
  const manda = q => teclea ? (Math.floor(t * 8 + s * 4 + (q > 0 ? 1 : 0)) % 2 ? -3 : -2) : camina ? (paso === 1 ? -q : paso === 3 ? q : 0) : 0;
  const unBrazo = (xb, q, col) => { const yb = h + 1 + manda(q); R(xb, yb, 4, brazo + 2, K); R(xb + 1, yb + 1, 2, brazo, col); R(xb + 1, yb + 1, 2, 1, luz); R(xb + 1, yb + brazo - 1, 2, 2, o.mano || osc); };
  if (o.espalda) o.espalda(p, h);
  R(x - mw - 1, h, mw * 2 + 3, torso + 1, K); R(x - mw, h + 1, mw * 2 + 1, torso - 1, c); R(x - mw, h + 1, mw * 2 + 1, 1, luz); R(x + mw - (lado < 0 ? mw * 2 : 0), h + 2, 1, torso - 2, osc);
  if (o.pecho) o.pecho(p, h, mw);
  if (lado) unBrazo(x - 2 + lado * (teclea ? 3 : camina ? (paso === 1 ? 2 : paso === 3 ? -2 : 0) : 0), 1, c); else { unBrazo(x - medio - 4, -1, c); unBrazo(x + medio + 1, 1, osc); }
  o.cabeza(p, h);
}

function c3po(p) {
  const G = '#e6b030', L = '#ffe07a', O = '#a8761a';
  humano(p, { c: G, luz: L, osc: O, pierna: 8, torso: 9, medio: 4, brazo: 7, pie: L,
    pecho(p, h, w) {
      p.R(p.x - w, h + 6, w * 2 + 1, 2, '#33261c'); if (p.dir !== 'arriba') { p.R(p.x - 2, h + 6, 1, 2, '#e2574c'); p.R(p.x, h + 6, 1, 1, '#3fb6d6'); p.R(p.x + 2, h + 7, 1, 1, '#5dff7a'); }
      if (p.dir === 'abajo') { p.R(p.x - 1, h + 2, 3, 3, O); p.R(p.x, h + 3, 1, 1, L); } else if (p.dir === 'arriba') p.R(p.x, h + 2, 1, 3, O);
    },
    cabeza(p, h) {
      const { R, K, x, lado, dir } = p;
      R(x - 1, h - 1, 3, 2, O); R(x - 3, h - 9, 7, 9, K); R(x - 4, h - 8, 9, 7, K); R(x - 3, h - 8, 7, 7, G); R(x - 2, h - 8, 5, 1, L);
      if (dir === 'abajo') { ojo(p, x - 3, h - 6, 2, 2, '#fffbd0'); ojo(p, x + 2, h - 6, 2, 2, '#fffbd0'); R(x, h - 5, 1, 2, O); R(x - 1, h - 2, 3, 1, '#5a3c0c'); }
      else if (lado) { ojo(p, x + (lado > 0 ? 2 : -3), h - 6, 2, 2, '#fffbd0'); R(x + (lado > 0 ? 2 : -2), h - 2, 1, 1, '#5a3c0c'); R(x - lado * 1, h - 6, 2, 3, O); }
      else R(x - 2, h - 5, 5, 1, O);
    } });
}
function k2so(p) {
  const C = '#464e5e', L = '#76819a', O = '#2c323e';
  humano(p, { c: C, luz: L, osc: O, pierna: 11, torso: 9, medio: 3, brazo: 11,
    pecho(p, h, w) {
      if (p.dir === 'abajo') { p.R(p.x - 2, h + 3, 5, 1, O); p.R(p.x - 1, h + 5, 3, 1, L); }
      p.R(p.x - 1, h + 7, 3, 2, O); if (p.dir !== 'izq') p.R(p.x + w - 1, h + 2, 2, 2, '#e8edf4');                       // el escudo del Imperio en el hombro
    },
    cabeza(p, h) {
      const { R, K, x, lado, dir } = p;
      R(x, h - 1, 1, 2, O); R(x - 2, h - 9, 5, 9, K); R(x - 4, h - 7, 9, 6, K); R(x - 2, h - 8, 5, 1, L); R(x - 3, h - 7, 7, 5, C); R(x - 3, h - 7, 7, 1, L);
      if (dir === 'abajo') { ojo(p, x - 2, h - 5, 1, 2, '#ffffff'); ojo(p, x + 2, h - 5, 1, 2, '#ffffff'); R(x - 1, h - 3, 3, 1, O); }
      else if (lado) { ojo(p, x + lado * 2, h - 5, 1, 2, '#ffffff'); R(x - lado * 2 - (lado > 0 ? 1 : 0), h - 5, 2, 2, O); }
      else R(x - 2, h - 5, 5, 1, O);
    } });
}
function ig11(p) {
  const C = '#a39c8e', L = '#cfc8b8', O = '#6d675b';
  humano(p, { c: C, luz: L, osc: O, pierna: 11, torso: 9, medio: 2, brazo: 10, mano: '#4a453c',
    pecho(p, h, w) { for (let i = 0; i < 5; i++) p.R(p.x + (p.dir === 'arriba' ? w - i : i - w), h + 2 + i, 1, 2, i % 2 ? '#c98a3a' : '#5c3a20'); p.R(p.x - 1, h + 7, 3, 1, O); },   // su cinturón cruzado
    cabeza(p, h) {
      const { R, K, x, lado, dir, t, s } = p;
      R(x, h - 1, 1, 2, O); R(x - 2, h - 13, 5, 2, K); R(x - 1, h - 12, 3, 1, L); R(x - 3, h - 11, 7, 11, K); R(x - 2, h - 10, 5, 9, C); R(x - 2, h - 10, 1, 9, L); R(x + 2, h - 10, 1, 9, O); R(x - 2, h - 4, 5, 1, O);
      const gira = Math.floor(t * 1.5 + s * 5) % 3 - 1;                                                                                // sus ojos dan vueltas alrededor de la cabeza
      if (dir !== 'arriba') { ojo(p, x + (lado ? lado : gira), h - 8, 1, 2, '#ff5a4a'); ojo(p, x + (lado ? lado * 2 : -gira), h - 6, 1, 1, '#ff9a5a'); }
      R(x + (lado ? -lado * 1 : 1), h - 3, 1, 1, '#33291f');
    } });
}
function hk47(p) {
  const C = '#b8542e', L = '#e58350', O = '#7a3219';
  humano(p, { c: C, luz: L, osc: O, pierna: 9, torso: 9, medio: 4, brazo: 8, mano: '#4a4038',
    pecho(p, h, w) { p.R(p.x - w, h + 7, w * 2 + 1, 1, '#4a4038'); if (p.dir === 'abajo') { p.R(p.x - 3, h + 3, 3, 2, O); p.R(p.x + 1, h + 3, 3, 2, O); p.R(p.x, h + 2, 1, 5, O); } else if (p.dir === 'arriba') p.R(p.x, h + 2, 1, 5, O); },
    cabeza(p, h) {
      const { R, K, x, lado, dir } = p;
      R(x - 1, h - 1, 3, 2, '#4a4038'); R(x - 3, h - 10, 7, 4, K); R(x - 4, h - 8, 9, 5, K); R(x - 3, h - 4, 7, 4, K); R(x - 2, h - 9, 5, 8, C); R(x - 3, h - 7, 7, 3, C); R(x - 2, h - 9, 5, 1, L);
      if (dir === 'abajo') { R(x - 3, h - 7, 7, 2, '#4a1c0e'); ojo(p, x - 3, h - 7, 2, 2, '#ffd23f'); ojo(p, x + 2, h - 7, 2, 2, '#ffd23f'); R(x - 1, h - 3, 3, 2, '#4a4038'); R(x, h - 3, 1, 2, '#c8b8a8'); }
      else if (lado) { ojo(p, x + (lado > 0 ? 2 : -3), h - 7, 2, 2, '#ffd23f'); R(x + lado * 2, h - 3, 1, 2, '#4a4038'); R(x - lado, h - 6, 2, 2, O); }
      else { R(x - 2, h - 6, 5, 1, O); R(x, h - 9, 1, 6, O); }
    } });
}
function b1(p) {
  const C = '#d9bd86', L = '#f3e2b6', O = '#a3834e';
  humano(p, { c: C, luz: L, osc: O, pierna: 10, torso: 8, medio: 2, brazo: 9,
    espalda(p, h) { const a = p.lado ? -p.lado * 4 : 0; if (p.dir !== 'arriba') { p.R(p.x - 3 + a, h - 1, 7, 7, p.K); p.R(p.x - 2 + a, h, 5, 5, O); } },
    pecho(p, h) { if (p.dir === 'arriba') { caja(p, p.x - 3, h - 1, 7, 8, O, C); p.R(p.x - 1, h + 2, 3, 1, L); } else { p.R(p.x - 1, h + 3, 3, 1, O); p.R(p.x, h + 5, 1, 2, O); } },
    cabeza(p, h) {
      const { R, K, x, lado, dir } = p;
      R(x, h - 3, 1, 4, O);
      if (lado) { const a = lado > 0 ? x - 2 : x - 7; R(a, h - 9, 10, 4, K); R(a + 1, h - 8, 8, 2, C); R(a + 1, h - 8, 8, 1, L); R(lado > 0 ? x + 2 : x - 7, h - 6, 6, 3, K); R(lado > 0 ? x + 3 : x - 6, h - 6, 4, 2, C); ojo(p, x + lado * 1, h - 7, 1, 1, '#2a1a12'); R(x + lado * 6, h - 5, 1, 1, O); }
      else if (dir === 'abajo') { R(x - 3, h - 9, 7, 5, K); R(x - 2, h - 5, 5, 7, K); R(x - 2, h - 8, 5, 3, C); R(x - 2, h - 8, 5, 1, L); R(x - 1, h - 5, 3, 6, C); R(x - 1, h - 5, 1, 5, L); R(x - 2, h - 6, 1, 1, '#2a1a12'); R(x + 2, h - 6, 1, 1, '#2a1a12'); R(x - 1, h, 1, 1, O); R(x + 1, h, 1, 1, O); }   // el hocico largo hacia abajo
      else { R(x - 3, h - 9, 7, 7, K); R(x - 2, h - 8, 5, 5, C); R(x - 2, h - 8, 5, 1, L); }
    } });
}
function bd1(p) {
  const { R, K, x, y, lado, dir, paso, camina, teclea, t, s } = p, B = '#eef1f4', S = '#b3bdc8', C = '#d8402f', sube = camina && paso % 2 ? 1 : 0;
  sombra(p, 6);
  for (const q of [-1, 1]) {                                                     // patitas de pájaro
    const al = camina && paso === (q < 0 ? 1 : 3) ? 2 : 0, xp = x + (lado ? q * (camina ? (paso === 1 ? 3 : paso === 3 ? -3 : 1) : 2) : q * 4);
    R(xp - 1, y - 7, 3, 4, K); R(xp, y - 6, 1, 3, S); R(xp - 2, y - 3 - al, 5, 3, K); R(xp - 1, y - 2 - al, 3, 1, C);
  }
  const h = y - 11 - sube; caja(p, x - 4, h, 9, 6, S, B); R(x - 1, h + 2, 3, 2, C);  // el cuerpo
  const mira = teclea ? Math.round(Math.sin(t * 3 + s * 6)) : !camina && !p.duerme ? Math.round(Math.sin(t * 0.9 + s * 9) * 0.8) : 0, hx = x + (lado ? lado * 2 : mira), hy = h - 7 + (p.duerme ? 2 : 0);
  for (const q of [-1, 1]) { R(hx + q * 6 - 1, hy - 3, 3, 5, K); R(hx + q * 6, hy - 2, 1, 4, q < 0 ? C : S); }                                        // orejas de antena
  R(hx - 7, hy, 15, 8, K); R(hx - 6, hy + 1, 13, 6, B); R(hx - 6, hy + 1, 13, 1, '#ffffff'); R(hx - 6, hy + 6, 13, 1, S);
  if (dir === 'arriba') { R(hx - 3, hy + 2, 7, 3, S); ojo(p, hx, hy + 3, 1, 1, '#7fe7ff'); return; }
  R(hx - 6, hy + 2, 2, 4, C);
  if (lado) { const a = hx + lado * 3; R(a - 2, hy + 1, 5, 5, K); R(a - 1, hy + 2, 3, 3, '#26323d'); ojo(p, a, hy + 3, 1, 1, '#ffffff'); }
  else { R(hx - 4, hy + 1, 6, 6, K); R(hx - 3, hy + 2, 4, 4, '#26323d'); ojo(p, hx - 2, hy + 3, 2, 2, '#ffffff'); R(hx + 3, hy + 2, 4, 4, K); ojo(p, hx + 4, hy + 3, 2, 2, '#7fe7ff'); }
}
function chopper(p) {
  const { R, K, x, y, lado, dir, camina, giro, teclea, t, s } = p, N = '#e98a2c', A = '#f6c04a', B = '#ddd6c6', S = '#a59f90', b = y - (camina && Math.floor(giro / 5) % 2 ? 1 : 0);
  sombra(p, 8);
  if (!lado) for (const q of [-1, 1]) { const xp = q < 0 ? x - 9 : x + 6; R(xp, b - 13, 4, 11, K); R(xp + 1, b - 12, 2, 9, q < 0 ? N : B); R(xp - (q < 0 ? 0 : 1), b - 4, 5, 4, K); R(xp + (q < 0 ? 1 : 0), b - 3, 3, 2, S); }
  R(x - 6, b - 13, 13, 12, K); R(x - 5, b - 12, 11, 10, B); R(x - 5, b - 12, 11, 1, '#f5f0e4'); R(x + 5, b - 11, 1, 9, S);
  if (dir === 'abajo') { R(x - 4, b - 10, 4, 3, N); R(x + 1, b - 10, 4, 3, S); R(x - 4, b - 5, 9, 2, A); R(x, b - 10, 1, 4, K); }
  else if (dir === 'arriba') { R(x - 3, b - 10, 7, 5, N); R(x - 2, b - 9, 5, 3, A); }
  else { R(x - 3, b - 12, 6, 10, K); R(x - 2, b - 11, 4, 8, N); R(x - 2, b - 11, 4, 2, A); R(x - 5, b - 4, 11, 4, K); R(x - 4, b - 3, 9, 2, S); }
  const h = b - 13 + (p.duerme ? 1 : 0);
  R(x - 5, h - 7, 11, 8, K); R(x - 4, h - 6, 9, 6, N); R(x - 4, h - 6, 9, 1, A); R(x - 4, h - 1, 9, 1, B);                                              // la cabeza chaparra
  for (const q of [-1, 1]) { const alza = teclea ? (Math.floor(t * 6 + s * 3 + q) % 2 ? 2 : 0) : p.duerme ? -1 : 0; R(x + q * 5 - 1, h - 10 - alza, 3, 5 + alza, K); R(x + q * 5, h - 9 - alza, 1, 4 + alza, S); }   // sus bracitos
  if (dir === 'arriba') { R(x - 2, h - 4, 5, 2, A); return; }
  const o = x + lado * 2; R(o - 2, h - 5, 4, 4, K); ojo(p, o - 1, h - 4, 2, 2, '#ff6a4a'); if (!lado) R(x + 2, h - 4, 2, 1, B);
}
function droideka(p) {
  const { R, K, x, y, lado, dir, camina, giro, teclea, t, s, disco, alfa } = p, C = '#a5713f', L = '#d69c62', O = '#6e4724', M = '#8a8f98';
  sombra(p, 9);
  if (camina || p.duerme) {                                                      // hecho bola: así rueda (y así duerme)
    const cy = y - 8; disco(x, cy, 8, K); disco(x, cy, 7, C); disco(x, cy, 4, O); disco(x, cy, 2, K);
    for (let i = 0; i < 5; i++) { const an = i * 1.257 + (p.duerme ? 0 : giro / 7) * (lado < 0 ? -1 : 1); R(Math.round(x + Math.cos(an) * 6) - 1, Math.round(cy + Math.sin(an) * 6) - 1, 3, 3, L); }
    if (!p.duerme) R(x - 1, cy - 1, 2, 2, '#ff5a4a'); return;
  }
  for (const [a, h] of [[-8, 7], [7, 7], [-1, 8]]) { R(x + a - 1, y - h, 4, h, K); R(x + a, y - h + 1, 2, h - 2, O); R(x + a - 1, y - 2, 4, 1, M); }   // tres patas
  caja(p, x - 5, y - 13, 11, 7, C, L); R(x - 3, y - 10, 7, 1, O);
  const f = teclea ? Math.floor(t * 8 + s * 4) % 2 : 0;
  for (const q of lado ? [lado] : [-1, 1]) { const xb = q < 0 ? x - 11 : x + 6; R(xb, y - 15 + (q > 0 ? f : 1 - f), 6, 6, K); R(xb + 1, y - 14 + (q > 0 ? f : 1 - f), 4, 4, M); R(q < 0 ? xb : xb + 4, y - 13 + (q > 0 ? f : 1 - f), 2, 2, '#ff8f3a'); }   // sus dos cañones
  R(x - 4, y - 19, 9, 7, K); R(x - 3, y - 18, 7, 5, C); R(x - 3, y - 18, 7, 1, L);                                                                      // el lomo
  const hx = x + lado * 4; R(hx - 2, y - 23, 5, 7, K); R(hx - 1, y - 22, 3, 5, L); if (dir !== 'arriba') { ojo(p, hx - 1, y - 20, 1, 2, '#ff4a3a'); ojo(p, hx + 1, y - 20, 1, 2, '#ff4a3a'); } else R(hx, y - 21, 1, 3, O);
  if (teclea) { const cy = y - 11; for (let i = 0; i < 20; i++) { const an = i / 20 * Math.PI * 2; alfa(0.35 + 0.3 * Math.sin(t * 4 + i)); R(Math.round(x + Math.cos(an) * 14), Math.round(cy + Math.sin(an) * 13), 2, 2, '#8fe3ff'); } alfa(0.1); disco(x, cy, 13, '#5fc8ff'); alfa(1); }   // trabajando, con su escudo
}
function gonk(p) {
  const { R, K, x, y, lado, dir, paso, camina, t, s } = p, C = '#8c9270', L = '#b4ba95', O = '#5f6449', sube = camina && paso % 2 ? 1 : 0;
  sombra(p, 7);
  for (const q of [-1, 1]) { const al = camina && paso === (q < 0 ? 1 : 3) ? 2 : 0, xp = lado ? x + q * (camina ? (paso === 1 ? 3 : paso === 3 ? -3 : 1) : 3) - 2 : q < 0 ? x - 6 : x + 2; R(xp, y - 8, 5, 8 - al, K); R(xp + 1, y - 7, 3, 5 - al, O); R(xp + 1, y - 3 - al, 3, 1, L); }
  const h = y - 20 - sube; R(x - 7, h, 15, 14, K); R(x - 6, h + 1, 13, 12, C); R(x - 6, h + 1, 13, 2, L); R(x + 5, h + 3, 2, 10, O); R(x - 6, h + 8, 13, 1, O);
  if (dir === 'arriba') { for (let i = 0; i < 3; i++) R(x - 3, h + 4 + i * 1.5 | 0, 7, 1, O); R(x - 2, h + 10, 5, 2, O); return; }
  const a = lado ? x + lado * 2 : x; R(a - 4, h + 4, 8, 3, K); ojo(p, a - 3, h + 5, 1, 1, '#ff8f3a'); ojo(p, a - 1, h + 5, 2, 1, Math.floor(t * 3 + s * 7) % 2 ? '#5dff7a' : '#1f5a2a'); ojo(p, a + 2, h + 5, 1, 1, '#7fe7ff');
  R(a - 3, h + 10, 2, 2, K); R(a + 1, h + 10, 2, 2, K); R(x - 3, h - 2, 3, 3, K); R(x - 2, h - 1, 1, 1, L);
}
function bbNegro(p, placa) {
  const { R, K, x, y, lado, dir, camina, giro, t, s, disco } = p, C = '#3a3f4b', L = '#6b7386', cy = y - 7;
  sombra(p, 7); disco(x, cy, 7, K); disco(x, cy, 6, C); R(x - 4, cy - 4, 4, 1, L);
  for (let i = 0; i < 3; i++) { const f = ((camina ? giro / 14 : 0) + i / 3 + 0.12) % 1, u = (f * 2 - 1), w = Math.round(4 * Math.cos(u * 1.4)); if (Math.abs(u) > 0.85 || w < 1) continue; const px = Math.round(x + (lado || 1) * u * 6), py = lado ? cy : Math.round(cy + (dir === 'arriba' ? -1 : 1) * u * 6); R((lado ? px : x) - (w >> 1), (lado ? cy : py) - 1, w, 3, placa); R((lado ? px : x), (lado ? cy : py), 1, 1, C); }
  const h = y - 13, d = x + (camina ? lado * 1 : Math.round(Math.sin(t * 0.8 + s * 8) * 0.8));
  R(d - 3, h - 6, 7, 2, K); R(d - 5, h - 4, 11, 5, K); R(d - 3, h - 5, 7, 2, C); R(d - 4, h - 3, 9, 3, C); R(d - 3, h - 5, 5, 1, L); R(d - 4, h - 1, 9, 1, placa); R(d + 2, h - 9, 1, 4, L);
  if (dir !== 'arriba') { const o = d + lado * 2; R(o - 1, h - 4, 3, 3, K); ojo(p, o, h - 3, 1, 1, '#ff3a3a'); if (!lado) ojo(p, d + 3, h - 3, 1, 1, '#ff8f8f'); }
}
const bb9e = (p) => bbNegro(p, '#aab4c6');
const bb9f = (p) => bbNegro(p, '#d23b45');                                       // su gemelo, con las placas rojas de la Primera Orden
function deo(p) {
  const { R, K, x, y, lado, dir, camina, giro, teclea, t, s, disco } = p, B = '#eef1ea', S = '#b7c2b4', V = '#3f7d56', V2 = '#6fae82', O = '#2b2f36';
  sombra(p, lado ? 7 : 5);
  if (lado) {                                                                    // su rueda, de lado: redonda, con los rayos dando vueltas
    disco(x, y - 7, 7, K); disco(x, y - 7, 6, O); disco(x, y - 7, 4, V); disco(x, y - 7, 2, S);
    for (let i = 0; i < 4; i++) { const an = i * 1.571 + (camina ? giro / 7 : 0.4) * lado; R(Math.round(x + Math.cos(an) * 5), Math.round(y - 7 + Math.sin(an) * 5), 1, 1, '#8d96a5'); R(Math.round(x + Math.cos(an) * 3), Math.round(y - 7 + Math.sin(an) * 3), 1, 1, B); }
  } else { R(x - 3, y - 14, 7, 14, K); R(x - 4, y - 12, 9, 10, K); R(x - 3, y - 12, 7, 10, O); R(x - 1, y - 13, 3, 12, V); for (let i = 0; i < 4; i++) R(x - 3, y - 12 + (i * 3 + (camina ? Math.floor(giro / 2) % 3 : 0)) % 10, 7, 1, '#4b515c'); }
  const h = y - 15 + (p.duerme ? 2 : 0) + (camina && Math.floor(giro / 6) % 2 ? 1 : 0), mira = teclea ? Math.round(Math.sin(t * 4 + s * 5)) : camina || p.duerme ? 0 : Math.round(Math.sin(t * 1.1 + s * 9) * 0.9);
  R(x - 1, h - 2, 3, 4, K); R(x, h - 2, 1, 4, S);                                  // el cuello
  const antenas = (ax) => { for (let i = 0; i < 3; i++) { const al = 3 + (i === 1 ? 1 : 0) + (teclea && Math.floor(t * 6 + i) % 3 === 0 ? 1 : 0); R(ax + i * 2, h - 11 - al, 1, al + 1, i === 1 ? '#d8402f' : K); } };
  if (lado) {                                                                    // la cabeza: un cono acostado, con la cara en la parte ancha
    antenas(x - 2 - lado * 2);
    for (let i = 0; i < 13; i++) { const a = Math.round(1 + i * 0.36), px = x + lado * (i - 6) + mira; R(px, h - 6 - a - 1, 1, a * 2 + 3, K); }
    for (let i = 1; i < 12; i++) { const a = Math.round(1 + i * 0.36), px = x + lado * (i - 6) + mira; R(px, h - 6 - a, 1, a * 2 + 1, i < 4 ? V : i === 8 ? V2 : B); R(px, h - 6 + a, 1, 1, S); }
    const f = x + lado * 7 + mira; R(f - (lado > 0 ? 0 : 1), h - 12, 2, 13, K); R(f, h - 11, 1, 11, S); ojo(p, f, h - 7, 1, 3, '#7fe7ff'); return;
  }
  antenas(x - 2 + mira);
  disco(x + mira, h - 6, 6, K); disco(x + mira, h - 6, 5, B);
  if (dir === 'arriba') { disco(x + mira, h - 6, 3, S); disco(x + mira, h - 6, 1, V); return; }
  disco(x + mira, h - 6, 4, V2); disco(x + mira, h - 6, 3, B); disco(x + mira, h - 6, 2, K); ojo(p, x + mira, h - 7, 1, 2, '#7fe7ff');
}
/* Los astromecánicos: el mismo cuerpo de Arturito; cambian sus colores y la cabeza (domo, domo de cristal o cono) */
function astromecanico(p, { Z, Z2, cabeza }) {
  const { R, K, x, lado, dir, camina, giro, duerme, teclea, t, s } = p, y = p.y - (camina && Math.floor(giro / 5) % 2 ? 1 : 0), B = '#f0f3f6', S = '#b6c0cc';
  sombra(p, 8);
  if (lado) {                                                                    // de lado: el cuerpo recargado hacia atrás y la pata grande enfrente
    const c = x + (camina ? -lado : 0);
    R(c - 5, y - 16, 11, 14, K); R(c - 4, y - 15, 9, 12, B); R(lado > 0 ? c + 2 : c - 4, y - 13, 3, 3, Z); R(lado > 0 ? c + 2 : c - 4, y - 8, 3, 2, S);
    R(c - 3, y - 17, 7, 14, K); R(c - 2, y - 16, 5, 12, S); R(c - 1, y - 15, 3, 9, B); R(c - 1, y - 13, 3, 2, Z);
    R(c - 5, y - 4, 11, 4, K); R(c - 4, y - 3, 9, 2, S); if (camina) { R(x + lado * 6 - 2, y - 3, 5, 3, K); R(x + lado * 6 - 1, y - 2, 3, 1, S); }
  } else {
    R(x - 5, y - 16, 11, 14, K); R(x - 4, y - 15, 9, 12, B);
    if (dir === 'abajo') { R(x - 3, y - 14, 7, 2, Z); R(x - 3, y - 11, 3, 3, Z); R(x + 1, y - 11, 3, 3, Z); R(x - 3, y - 7, 7, 1, S); R(x - 2, y - 5, 5, 2, Z2); R(x, y - 10, 1, 4, S); }
    else { R(x - 3, y - 14, 7, 1, Z); R(x - 3, y - 12, 7, 6, S); R(x - 2, y - 11, 5, 4, B); R(x - 3, y - 5, 7, 2, Z2); }
    for (const q of [-1, 1]) { const px = q < 0 ? x - 9 : x + 6; R(px, y - 16, 4, 13, K); R(px + 1, y - 15, 2, 11, B); R(px + 1, y - 13, 2, 3, Z); R(px - (q < 0 ? 0 : 1), y - 4, 5, 4, K); R(px + (q < 0 ? 1 : 0), y - 3, 3, 2, S); }
    if (camina) { R(x - 1, y - 3, 3, 3, K); R(x, y - 2, 1, 1, S); }
  }
  cabeza(p, y + (duerme ? 1 : 0), lado * 2, S, Z);
  if (teclea) { const u = 3 + Math.floor(t * 6) % 2; R(x + (lado || 1) * 5 - 1, y - 12, 3 + u, 2, K); R(x + (lado || 1) * 5, y - 12, 1 + u, 1, S); }   // el bracito con el que se conecta
}
const domo = (p, h, ox, S, Z) => {
  const { R, K, x, lado, dir, duerme, t, s } = p;
  R(x - 2, h - 23, 5, 1, K); R(x - 4, h - 22, 9, 1, K); R(x - 5, h - 21, 11, 5, K);
  R(x - 2, h - 22, 5, 1, '#e8edf2'); R(x - 4, h - 21, 9, 4, S); R(x - 3, h - 21, 5, 1, '#e8edf2'); R(x - 4, h - 17, 9, 1, Z);
  if (dir !== 'arriba') {
    R(x - 1 + ox, h - 21, 3, 3, K); R(x + ox, h - 20, 1, 1, duerme ? '#26323d' : '#ffffff');
    R(x + 3 - (lado > 0 ? 6 : 0), h - 19, 1, 1, duerme ? '#5a2a26' : Math.floor(t * 3 + s * 9) % 2 ? '#ff5b5b' : '#4fa3ff'); if (!lado) R(x - 4, h - 20, 2, 2, Z);
  } else { R(x - 3, h - 20, 2, 2, Z); R(x + 1, h - 20, 3, 2, Z); }
};
const domoDeCristal = (p, h, ox, S, Z) => {                                      // se le ven los foquitos de adentro
  const { R, K, x, lado, dir, duerme, t, s } = p;
  R(x - 2, h - 23, 5, 1, K); R(x - 4, h - 22, 9, 1, K); R(x - 5, h - 21, 11, 5, K);
  R(x - 2, h - 22, 5, 1, '#d9f1f7'); R(x - 4, h - 21, 9, 3, '#5f8794'); R(x - 4, h - 21, 1, 3, '#bfe3ec'); R(x - 3, h - 21, 2, 1, '#eafaff'); R(x + 4, h - 20, 1, 2, '#8fb9c5');
  R(x - 4, h - 18, 9, 2, Z); R(x - 4, h - 18, 9, 1, '#ffa45c');
  const c = ['#ffd34d', '#ff5b5b', '#7fe7ff', '#5dff7a'];
  for (let i = 0; i < 4; i++) R(x - 2 + i * 2 - (i > 2 ? 1 : 0), h - 19 - (i % 2), 1, 1, duerme ? '#2f4650' : c[(i + Math.floor(t * 2.5 + s * 7)) % 4]);
  if (dir !== 'arriba') { R(x - 1 + ox, h - 20, 3, 4, K); R(x + ox, h - 19, 1, 2, duerme ? '#26323d' : '#ffffff'); if (!lado) { R(x - 4, h - 17, 1, 1, '#f0f3f6'); R(x + 4, h - 17, 1, 1, '#f0f3f6'); } }
  else { R(x - 3, h - 17, 2, 1, '#f0f3f6'); R(x + 2, h - 17, 2, 1, '#f0f3f6'); }
};
const cono = (p, h, ox, S, Z) => {                                               // la cabeza de florero de los R5
  const { R, K, x, lado, dir, duerme, t, s } = p, B = '#f0f3f6';
  R(x - 3, h - 24, 7, 2, K); R(x - 4, h - 22, 9, 3, K); R(x - 5, h - 19, 11, 3, K);
  R(x - 2, h - 23, 5, 1, Z); R(x - 3, h - 22, 7, 3, B); R(x - 4, h - 19, 9, 2, B); R(x + 3, h - 21, 1, 4, S); R(x - 4, h - 17, 9, 1, Z);
  if (dir !== 'arriba') { R(x - 1 + ox, h - 21, 3, 3, K); ojo(p, x + ox, h - 20, 1, 1, '#ff5b4a'); if (!lado) { R(x - 3, h - 21, 1, 3, Z); R(x + 3, h - 21, 1, 3, Z); } R(x + 3 - (lado > 0 ? 6 : 0), h - 18, 1, 1, duerme ? '#5a2a26' : Math.floor(t * 3 + s * 9) % 2 ? '#7fe7ff' : '#ffd34d'); }
  else { R(x - 2, h - 21, 2, 3, Z); R(x + 1, h - 21, 2, 3, Z); }
};
const r2d2 = (p) => astromecanico(p, { Z: '#2f66c4', Z2: '#1f4a96', cabeza: domo });
const r3a2 = (p) => astromecanico(p, { Z: '#f26a1b', Z2: '#b8480d', cabeza: domoDeCristal });
const r5d4 = (p) => astromecanico(p, { Z: '#c9352a', Z2: '#8f2018', cabeza: cono });
/* El de mantenimiento: orugas, un mástil y ojos de binocular, con sus brazos de herramienta (limpia las terminales) */
function treadwell(p) {
  const { R, K, x, lado, dir, camina, giro, duerme, teclea, t, s } = p, y = p.y, M = '#a7a08f', L = '#d3ccba', O = '#6c675a', N = '#d98a2e';
  sombra(p, 9);
  const ve = camina ? Math.floor(giro / 2) % 3 : 0;
  if (lado) { R(x - 9, y - 7, 19, 7, K); R(x - 8, y - 6, 17, 5, '#3c3f47'); for (let i = 0; i < 6; i++) { const q = i * 3 + (lado > 0 ? 2 - ve : ve); if (q < 17) { R(x - 8 + q, y - 6, 1, 1, '#7a7f8a'); R(x - 8 + q, y - 2, 1, 1, '#7a7f8a'); } } for (const q of [-6, 0, 6]) { R(x + q - 1, y - 5, 3, 3, K); R(x + q, y - 4, 1, 1, L); } }
  else for (const q of [-1, 1]) { const xp = q < 0 ? x - 9 : x + 5; R(xp, y - 8, 5, 8, K); R(xp + 1, y - 7, 3, 6, '#3c3f47'); for (let i = 0; i < 2; i++) R(xp + 1, y - 7 + (i * 3 + (dir === 'arriba' ? 2 - ve : ve)) % 6, 3, 1, '#7a7f8a'); }
  caja(p, x - 5, y - 10, 11, 7, M, L); R(x - 3, y - 6, 7, 1, O); R(x - 3, y - 8, 2, 1, N); ojo(p, x + 2, y - 8, 1, 1, Math.floor(t * 3 + s * 5) % 2 ? '#5dff7a' : '#1f5a2a');
  const baja = duerme ? 4 : 0, h = y - 22 + baja; R(x - 1, h + 3, 3, 10 - baja, K); R(x, h + 3, 1, 10 - baja, L);                                          // el mástil
  const br = teclea ? Math.floor(t * 7) % 3 : 0;
  for (const [q, yb, col] of lado ? [[lado, 0, N], [lado, 4, L]] : [[-1, 0, N], [1, 2, L]]) { const a = h + 6 + yb, l = 6 + (q * yb >= 0 ? br : 0); R(q > 0 ? x + 1 : x - l, a - 1, l, 3, K); R(q > 0 ? x + 2 : x - l + 1, a, l - 2, 1, col); R(x + q * l - 1, a - 2, 3, 4, K); R(x + q * l, a - 1, 1, 2, col); }   // brazos de herramienta
  for (const q of lado ? [0] : [-1, 1]) { const ex = x + q * 3 + lado; R(ex - 3, h - 2, 6, 6, K); R(ex - 2, h - 1, 4, 4, M); R(ex - 2, h - 1, 4, 1, L); if (dir !== 'arriba') { R(ex - 1 + lado, h, 2, 2, '#1b2530'); ojo(p, ex - 1 + lado, h, 1, 1, '#9fe8ff'); } }   // ojos de binocular
}

/* w, h: lo que ocupa (para picarle); cabeza: de ahí para arriba va su burbuja */
export const DROIDES = {
  r2d2:     { nombre: 'R2-D2',    color: '#4f8fe6', w: 19, h: 23, pinta: r2d2,     es: 'Droide astromecánico', de: 'Arturito. Se conecta a todo y siempre salva el día.' },
  r3a2:     { nombre: 'R3-A2',    color: '#ff6f2e', w: 19, h: 23, pinta: r3a2,     es: 'Droide astromecánico', de: 'El Arturito naranja, con cúpula de cristal. Sale en la base de Hoth, en El Imperio contraataca.' },
  r5d4:     { nombre: 'R5-D4',    color: '#d8402f', w: 19, h: 24, pinta: r5d4,     es: 'Droide astromecánico', de: 'El blanco con rojo que Luke casi compra en vez de Arturito.' },
  c3po:     { nombre: 'C-3PO',    color: '#e6b030', w: 17, h: 26, pinta: c3po,     es: 'Droide de protocolo', de: 'Citripio. Habla seis millones de idiomas y se preocupa por todo.' },
  k2so:     { nombre: 'K-2SO',    color: '#76819a', w: 15, h: 29, pinta: k2so,     es: 'Droide de seguridad imperial', de: 'El alto y sarcástico de Rogue One.' },
  ig11:     { nombre: 'IG-11',    color: '#cfc8b8', w: 13, h: 33, pinta: ig11,     es: 'Droide cazarrecompensas', de: 'El que cuidó a Grogu en The Mandalorian.' },
  bd1:      { nombre: 'BD-1',     color: '#d8402f', w: 15, h: 21, pinta: bd1,      es: 'Droide explorador', de: 'El chiquito que viaja en la espalda de Cal Kestis.' },
  chopper:  { nombre: 'Chopper',  color: '#e98a2c', w: 19, h: 23, pinta: chopper,  es: 'Droide astromecánico', de: 'El gruñón de Rebels, con sus dos bracitos.' },
  hk47:     { nombre: 'HK-47',    color: '#b8542e', w: 17, h: 28, pinta: hk47,     es: 'Droide asesino', de: 'El rojo de Knights of the Old Republic.' },
  b1:       { nombre: 'B1',       color: '#d9bd86', w: 13, h: 27, pinta: b1,       es: 'Droide de batalla', de: 'El flaco de «Roger, roger».' },
  droideka: { nombre: 'Droideka', color: '#a5713f', w: 23, h: 23, pinta: droideka, es: 'Droide destructor', de: 'Rueda hecho bola y trabaja con su escudo.' },
  gonk:     { nombre: 'Gonk',     color: '#b4ba95', w: 15, h: 22, pinta: gonk,     es: 'Droide de energía', de: 'La cajita con patas que camina diciendo «gonk».' },
  bb9e:     { nombre: 'BB-9E',    color: '#6b7386', w: 15, h: 22, pinta: bb9e,     es: 'Droide de la Primera Orden', de: 'El primo malo de BB-8.' },
  bb9f:     { nombre: 'BB-9F',    color: '#d23b45', w: 15, h: 22, pinta: bb9f,     es: 'Droide de la Primera Orden', de: 'El gemelo de BB-9E, con las placas rojas.' },
  deo:      { nombre: 'D-O',      color: '#6fae82', w: 14, h: 28, pinta: deo,      es: 'Droide de una rueda', de: 'El «cara de cono» de El ascenso de Skywalker: su cabeza es un cono y camina en una sola rueda.' },
  wed15:    { nombre: 'WED-15',   color: '#d98a2e', w: 19, h: 25, pinta: treadwell, es: 'Droide Treadwell de mantenimiento', de: 'El de orugas y ojos de binocular que arreglaba todo en la granja de Luke.' },
};

/* ---------- A quién le toca ----------
   ¿La sesión es de Terrazas? La nube, su laptop y la tableta sí; la laptop de Calleros y lo que diga Calleros, no. Un aviso viejo
   que solo dice «laptop», sin decir cuál, es de Calleros (así lo toma la oficina). */
export function esDeTerrazas(r, tableta = false) {
  if (!r) return false;
  if (/calleros/i.test([r.equipo, r.persona, r.casa].filter(Boolean).join(' '))) return false;
  if (tableta || r.equipo || r.rol === 'programado' || r.rol === 'supervisor') return true;
  return !/laptop/i.test(String(r.dispositivo || r.origen || ''));
}
/* Los proyectos donde todo lo que sale a trabajar son droides, ningún monito: sus hilos y sus agentes. El aviso marca cada hilo con el suyo (`proyecto`). */
export const PUROS_DROIDES = ['deltrack'];
export const soloDroides = (r) => !!r && PUROS_DROIDES.includes(String(r.proyecto || '').trim().toLowerCase());
/* En esos proyectos un encargo no cambia de droide: si el hilo le pasa el trabajo a un agente (o al revés), sigue el mismo. El hilo «x» y
   sus agentes «x~a», «x~b» son de la misma familia; quien llega toma el droide del que ya se fue. Regresa [[de, a]]. */
export function relevos(ids, previo) {
  const familia = (id) => String(id).split('~')[0], estan = new Set(ids), sale = [], usados = new Set(ids.map((id) => previo.get(id)).filter(Boolean));
  const idos = [...previo].filter(([id, c]) => c && !estan.has(id)).reverse();   // primero el más reciente
  for (const id of ids) {
    if (previo.get(id)) continue;
    const de = idos.find(([x, c]) => familia(x) === familia(id) && !usados.has(c));
    if (de) { usados.add(de[1]); sale.push([de[0], id]); }
  }
  return sale;
}
/* Reparte los agentes vivos (sus ids, en el orden en que llegaron): la mitad, redondeada hacia abajo, son droides. Quien ya empezó
   se queda como empezó (previo: id -> droide, o '' si salió normal); un droide que ya nadie usa queda libre para el siguiente.
   descansados = los droides, primero el que lleva más tiempo sin trabajar. Regresa id -> droide o ''.
   todos(id) = ese agente es de un proyecto de puros droides: escoge primero, no cuenta para la mitad de los demás y, si no alcanzó
   droide, toma el siguiente que se libere. */
export function repartir(ids, previo, descansados, todos = () => false) {
  const sale = new Map(), libres = new Set(descansados), cupo = Math.floor(ids.filter((id) => !todos(id)).length / 2);
  let van = 0;
  for (const id of ids) {
    const c = previo.get(id);
    if ((c === '' && !todos(id)) || (c && libres.delete(c))) { sale.set(id, c); if (c && !todos(id)) van++; }
  }
  for (const id of ids) {
    if (sale.has(id) || !todos(id)) continue;
    const c = descansados.find((k) => libres.has(k)) || '';
    libres.delete(c); sale.set(id, c);
  }
  for (const id of ids) {
    if (sale.has(id)) continue;
    const c = van < cupo ? descansados.find((k) => libres.has(k)) || '' : '';
    if (c) { libres.delete(c); van++; }
    sale.set(id, c);
  }
  return sale;
}

/* ---------- Los rieles del Taller 2 ----------
   Al Taller 2 no se entra caminando: su única entrada es la terminal del periférico. De cada alcoba sale un riel, uno por droide,
   que llega a la plataforma de enfrente de la terminal; de ahí hay un tramo corto a la terminal y otro que le da la vuelta al
   holograma, para pasear. Medidas de antes; x negativas = ala oeste. */
export const TERMINAL_DROIDES = { x: -64, y: 1485, plataforma: 1501 };
const VUELTA = [[-64, 1513], [-87, 1513], [-87, 1568], [-41, 1568], [-41, 1513], [-64, 1513]];
export function alcobas(n) {                                             // el centro de cada quien y dónde pone los pies
  const arriba = [[-116, 1485], [-92, 1485], [-36, 1485], [-12, 1485]];
  return arriba.concat(n > 6 ? [[-118, 1565], [-24, 1565], [-98, 1565]] : [[-104, 1565], [-24, 1565]]).slice(0, n);
}
export function rieles(n) {                                              // el riel de cada quien, de su alcoba al centro de la plataforma
  const casas = alcobas(n), sale = [], cx = TERMINAL_DROIDES.x;
  for (const lado of [-1, 1]) {
    const suyos = casas.map(([x, y], i) => ({ x, y, i })).filter((c) => Math.sign(c.x - cx) === lado);
    const lejos = (c) => Math.abs(c.x - cx), deArriba = suyos.filter((c) => c.y < 1500).sort((a, b) => lejos(a) - lejos(b)), deAbajo = suyos.filter((c) => c.y > 1500).sort((a, b) => lejos(b) - lejos(a));
    const orden = deArriba.concat(deAbajo), paso = orden.length > 3 ? 4 : 5;   // arriba primero el de más cerca y abajo el de más lejos: así ninguno se cruza
    orden.forEach((c, k) => { const y = TERMINAL_DROIDES.plataforma + Math.round((k - (orden.length - 1) / 2) * paso); sale[c.i] = [[c.x, c.y], [c.x, y], [cx, y]]; });
  }
  return sale;
}
/* Por dónde se va de un punto a otro sin salirse de los rieles: regresa los puntos, sin el de salida */
export function porRiel(de, a, n) {
  const lineas = rieles(n), cx = TERMINAL_DROIDES.x;
  const eje = [...new Set([TERMINAL_DROIDES.y, TERMINAL_DROIDES.plataforma, VUELTA[0][1]].concat(lineas.map((l) => l[2][1])))].sort((p, q) => p - q).map((y) => [cx, y]);
  let tramos = lineas.concat([eje, VUELTA]).flatMap((l) => l.slice(1).map((q, i) => [l[i], q])).filter(([p, q]) => p[0] !== q[0] || p[1] !== q[1]);
  const subir = ([x, y]) => {                                            // el punto del riel que le queda más cerca; ahí se parte el tramo en dos
    let m = null;
    tramos.forEach(([p, q], i) => {
      const px = Math.max(Math.min(p[0], q[0]), Math.min(Math.max(p[0], q[0]), x)), py = Math.max(Math.min(p[1], q[1]), Math.min(Math.max(p[1], q[1]), y)), d = Math.hypot(px - x, py - y);
      if (!m || d < m.d) m = { d, i, r: [px, py] };
    });
    const [p, q] = tramos[m.i]; tramos.splice(m.i, 1, [p, m.r], [m.r, q]);
    tramos = tramos.filter(([u, v]) => u[0] !== v[0] || u[1] !== v[1]);
    return m.r;
  };
  const inicio = subir(de), fin = subir(a), clave = (p) => p[0] + ',' + p[1], vecinos = new Map(), lejos = new Map([[clave(inicio), 0]]), previo = new Map(), punto = new Map(), por = new Set([clave(inicio)]);
  punto.set(clave(inicio), inicio);
  for (const [p, q] of tramos) for (const [u, v] of [[p, q], [q, p]]) { if (!vecinos.has(clave(u))) vecinos.set(clave(u), []); vecinos.get(clave(u)).push(v); punto.set(clave(u), u); }
  while (por.size) {
    const k = [...por].reduce((m, c) => (lejos.get(c) < lejos.get(m) ? c : m)); por.delete(k);
    if (k === clave(fin)) break;
    for (const v of vecinos.get(k) || []) { const p = punto.get(k), d = lejos.get(k) + Math.hypot(v[0] - p[0], v[1] - p[1]), c = clave(v); if (d < (lejos.get(c) ?? Infinity)) { lejos.set(c, d); previo.set(c, k); por.add(c); } }
  }
  const camino = []; for (let k = clave(fin); k !== undefined; k = previo.get(k)) camino.unshift(punto.get(k));
  const recto = (p, q, r) => (p[0] === q[0] && q[0] === r[0]) || (p[1] === q[1] && q[1] === r[1]);
  return camino.filter((p, i) => i > 0 ? !(i < camino.length - 1 && recto(camino[i - 1], p, camino[i + 1])) : Math.hypot(p[0] - de[0], p[1] - de[1]) > 0.5);
}
export const paseoDelHolograma = () => [[-64, 1568], [-87, 1541], [-41, 1541]];   // enfrente y a los lados
export const vueltaDelHolograma = () => VUELTA.map((p) => p.slice());
