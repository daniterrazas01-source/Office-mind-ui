#include "nucleo.h"

// ── Utilería (sin librerías: también se compila para las pruebas) ─────────────────────────────────────
static void copia(void *a, const void *b, int n) { uint8_t *x = (uint8_t *)a; const uint8_t *y = (const uint8_t *)b; while (n-- > 0) *x++ = *y++; }
static void llena(void *a, uint8_t v, int n) { uint8_t *x = (uint8_t *)a; while (n-- > 0) *x++ = v; }
static int largo(const char *s) { int n = 0; while (s[n]) n++; return n; }
static bool igual(const char *a, const char *b) { while (*a && *a == *b) { a++; b++; } return *a == *b; }
static bool empieza(const char *a, const char *b) { while (*b) if (*a++ != *b++) return false; return true; }
static int nibble(char c) { return c >= '0' && c <= '9' ? c - '0' : c >= 'A' && c <= 'F' ? c - 'A' + 10 : -1; }
static bool esHex(const char *s) { if (!*s) return false; for (; *s; s++) if (nibble(*s) < 0) return false; return true; }
static uint32_t deHex(const char *s, int n) { uint32_t v = 0; for (int i = 0; i < n; i++) v = (v << 4) | (uint32_t)nibble(s[i]); return v; }
/** Convierte hexadecimal a bytes. Devuelve cuántos, o -1 si no es hexadecimal parejo o no cabe. */
static int aBytes(const char *s, uint8_t *b, int max) {
  int n = largo(s);
  if (n % 2 || n / 2 > max || (n && !esHex(s))) return -1;
  for (int i = 0; i < n / 2; i++) b[i] = (uint8_t)deHex(s + i * 2, 2);
  return n / 2;
}

// ── Reloj ─────────────────────────────────────────────────────────────────────────────────────────────
static int64_t T;       // microsegundos desde que prendió, sin dar la vuelta
static uint32_t ult32;
static int64_t hora(uint32_t us) {
  int32_t d = (int32_t)(us - ult32);
  if (d > 0) { T += d; ult32 = us; return T; }
  return T + d; // algo que pasó un poquito antes (una trama que esperó en la fila)
}
static const int64_t MS = 1000;

// ── Salida ────────────────────────────────────────────────────────────────────────────────────────────
static char sal[600];
static int nsal;
static struct Ajustes {
  bool eco, esp, enc, lf, caf, cfc, dlc;
  uint8_t proto, activo;  // 0 = buscar solo. 6: 11 bits 500k, 7: 29 bits 500k, 8: 11 bits 250k, 9: 29 bits 250k
  bool automatico;
  int32_t cab;            // dirección puesta con ATSH (11 bits, o los 3 últimos bytes en 29 bits); -1 = la general
  uint8_t cabDig, cp;
  bool filtra; uint32_t fil, mas;
  int32_t cf, cm;
  int32_t fcsh; uint8_t fcshDig; uint8_t fcsd[5], nfcsd, fcsm;
  int16_t cea;
  uint8_t st, at;
} S;
static void vacia() { if (nsal) { ap_escribir(sal, nsal); nsal = 0; } }
static void c1(char c) { if (nsal >= (int)sizeof sal) vacia(); sal[nsal++] = c; }
static void txt(const char *s) { while (*s) c1(*s++); }
static const char HEXA[] = "0123456789ABCDEF";
static void h1(int v) { c1(HEXA[v & 15]); }
static void h2(int v) { h1(v >> 4); h1(v); }
static void dec(int v) { char t[12]; int i = 0; if (v < 0) { c1('-'); v = -v; } do { t[i++] = (char)('0' + v % 10); v /= 10; } while (v); while (i) c1(t[--i]); }
static void fin() { c1('\r'); if (S.lf) c1('\n'); }
static void renglon(const char *s) { txt(s); fin(); }
static void listo() { fin(); c1('>'); vacia(); }
static void contesta(const char *s) { renglon(s); listo(); }

// ── Candado ───────────────────────────────────────────────────────────────────────────────────────────
/** Direcciones donde viven las preguntas de diagnóstico. Las demás son de las computadoras del carro y no se tocan. */
static bool direccionOk(uint32_t id, bool ext) {
  if (!ext) return id == 0x101 || (id >= 0x240 && id <= 0x25f) || (id >= 0x600 && id <= 0x7ff);
  uint32_t a = id >> 16, de = id & 0xff;
  if ((a == 0x18da || a == 0x18db || a == 0x14da || a == 0x14db || a == 0x10da || a == 0x10db) && de >= 0xf0) return true; // F1 y sus vecinos: un aparato de diagnóstico
  return a == 0x17fc || a == 0x18fc || a == 0x1dd0; // Volkswagen, y otras marcas
}
/** Preguntas que solo leen. Borrar códigos (04 y 14) es lo único que cambia algo. */
static bool servicioOk(const uint8_t *b, int n) {
  if (n < 1) return false;
  switch (b[0]) {
    case 0x01: case 0x02: case 0x03: case 0x05: case 0x06: case 0x07: case 0x09: case 0x0a: // OBD2
    case 0x04: case 0x14:                                                                   // borrar códigos
    case 0x12: case 0x13: case 0x17: case 0x18: case 0x19: case 0x1a: case 0x21: case 0x22: // leer códigos y datos
    case 0x3e: case 0xa9:                                                                   // presencia, códigos de GM
    case 0x2a: case 0x2c: case 0xaa: return true;                                           // armar y pedir paquetes de datos (se olvidan al apagar)
    case 0x20: return n == 1;                                                               // regresar a lo normal
    case 0x10: return n == 2 && (b[1] == 0x01 || b[1] == 0x81);                             // sesión normal
  }
  return false;
}
static bool sueltaOk; // la última trama armada a mano (ATCAF0) que abre un mensaje largo sí estaba permitida
static bool tramaOk(const uint8_t *d, int n, int desde) {
  if (n <= desde) return false;
  switch (d[desde] >> 4) {
    case 0: return servicioOk(d + desde + 1, (d[desde] & 15) < n - desde - 1 ? (d[desde] & 15) : n - desde - 1);
    case 1: return sueltaOk = n > desde + 2 && servicioOk(d + desde + 2, 6);
    case 2: return sueltaOk;
    case 3: return true;
  }
  return false;
}

// ── Red ───────────────────────────────────────────────────────────────────────────────────────────────
static int redKbps; static bool redMuda; // cómo está prendida la red ahora
static uint32_t tramasTotal, tramasFoco, erroresRed;
static bool redRevisada;                 // ya se comprobó oyendo que la velocidad es la correcta
static void ponRed(int kbps, bool muda) { if (redKbps == kbps && redMuda == muda) return; redKbps = kbps; redMuda = muda; ap_red(kbps, muda); }
static int kbpsDe(int p) { return p >= 8 ? 250 : 500; }
static bool es29(int p) { return p == 7 || p == 9; }

// ── Mensajes largos (ISO-TP) hacia el carro ───────────────────────────────────────────────────────────
struct Envio {
  uint32_t id; bool ext; int16_t cea; uint8_t b[72]; uint8_t n, pos, sn, fase; // fase 0: nada · 1: espera permiso · 2: mandando
  uint8_t bloque; uint32_t separa; int64_t prox;
};
static bool manda8(uint32_t id, bool ext, int cea, const uint8_t *b, int n) {
  uint8_t d[8]; int k = 0;
  if (cea >= 0) d[k++] = (uint8_t)cea;
  copia(d + k, b, n); k += n;
  while (k < 8) d[k++] = 0;
  return ap_mandar(id, ext, 8, d) != 0;
}
/** Manda una pregunta completa. Las de 7 bytes o menos caben en una trama; las demás se parten. */
static bool enviar(Envio &e, uint32_t id, bool ext, int cea, const uint8_t *b, int n) {
  int cabe = cea >= 0 ? 6 : 7;
  e.fase = 0;
  uint8_t t[8];
  if (n <= cabe) { t[0] = (uint8_t)n; copia(t + 1, b, n); return manda8(id, ext, cea, t, n + 1); }
  if (n > (int)sizeof e.b) return false;
  e.id = id; e.ext = ext; e.cea = (int16_t)cea; e.n = (uint8_t)n; copia(e.b, b, n);
  t[0] = (uint8_t)(0x10 | (n >> 8)); t[1] = (uint8_t)n; copia(t + 2, b, cabe - 1);
  e.pos = (uint8_t)(cabe - 1); e.sn = 1; e.fase = 1;
  return manda8(id, ext, cea, t, cabe + 1);
}
static void permiso(Envio &e, const uint8_t *p) { // llegó un control de flujo
  if (e.fase != 1) return;
  int que = p[0] & 15;
  if (que == 1) return;                  // que espere
  if (que > 1) { e.fase = 0; return; }   // no le cabe
  e.bloque = p[1]; int st = p[2];
  e.separa = st <= 0x7f ? st * 1000u : st >= 0xf1 && st <= 0xf9 ? (st - 0xf0) * 100u : 0;
  e.fase = 2; e.prox = T;
}
static void sigueEnvio(Envio &e) {
  while (e.fase == 2 && T >= e.prox) {
    int cabe = e.cea >= 0 ? 6 : 7, k = e.n - e.pos < cabe ? e.n - e.pos : cabe;
    uint8_t t[8]; t[0] = (uint8_t)(0x20 | (e.sn++ & 15)); copia(t + 1, e.b + e.pos, k);
    if (!manda8(e.id, e.ext, e.cea, t, k + 1)) { e.sn--; e.prox = T + MS; return; }
    e.pos = (uint8_t)(e.pos + k);
    if (e.pos >= e.n) e.fase = 0; else if (e.bloque && --e.bloque == 0) e.fase = 1; else e.prox = T + e.separa;
  }
}

// ── ELM327 ────────────────────────────────────────────────────────────────────────────────────────────
enum Modo : uint8_t { LIBRE, OYE_ANTES, ESPERA, MONITOR, REVISION, DATALOG };
static Modo modo;
static char lin[320]; static int nlin; static bool sobra;
static uint8_t preg[72]; static int npreg, cuantas; static bool cruda;
static Envio envio;
static int64_t t0, limite;
static bool fisica, algo; static int completas, abiertas;
static struct Oida { uint32_t id; int total, lleva; uint8_t sn; bool abierta; } oidas[8];
static uint8_t busca; // paso de la búsqueda del protocolo; 0 = no se está buscando
static int oidasAntes; static bool ruido;
static uint8_t velocidades[2]; static uint8_t nvel;

static void porOmision() { llena(&S, 0, sizeof S); S.eco = S.esp = S.caf = S.cfc = true; S.cab = S.cf = S.cm = S.fcsh = -1; S.cp = 0x18; S.cea = -1; S.st = 0x32; S.at = 1; }
static bool son29() { return es29(S.activo ? S.activo : S.proto); }
static uint32_t cabecera() {
  if (!son29()) return S.cab >= 0 && S.cabDig == 3 ? (uint32_t)S.cab : 0x7df;
  if (S.cab < 0 || S.cabDig == 3) return 0x18db33f1;
  return S.cabDig == 8 ? (uint32_t)S.cab & 0x1fffffff : ((uint32_t)(S.cp & 0x1f) << 24) | (uint32_t)S.cab;
}
static bool general(uint32_t id) { return id == 0x7df || id == 0x101 || (id >> 16) == 0x18db || (id >> 16) == 0x14db || (id >> 16) == 0x10db; }
static bool pasa(uint32_t id, bool ext) {
  if (S.filtra) return (id & S.mas) == (S.fil & S.mas) && (modo == MONITOR || ext == son29());
  if (modo == MONITOR) return true;
  return ext ? son29() && (id >> 8) == 0x18daf1 : !son29() && id >= 0x7e8 && id <= 0x7ef;
}

static void muestra(uint32_t id, bool ext, int n, const uint8_t *d) {
  auto b = [](int v) { h2(v); if (S.esp) c1(' '); };
  int sub = S.cea >= 0 ? 1 : 0;
  if (S.enc || modo == MONITOR || !S.caf) {
    if (S.enc) {
      if (ext) for (int i = 24; i >= 0; i -= 8) b((int)(id >> i) & 255); else { h1((int)(id >> 8)); h2((int)id & 255); if (S.esp) c1(' '); }
      if (S.dlc) { h1(n); if (S.esp) c1(' '); }
    }
    for (int i = 0; i < n; i++) b(d[i]);
    fin(); return;
  }
  const uint8_t *p = d + sub; int m = n - sub, tipo = p[0] >> 4;
  if (tipo == 0) for (int i = 1; i <= (p[0] & 15) && i < m; i++) b(p[i]);
  else if (tipo == 1) { h1(p[0]); h2(p[1]); fin(); txt("0:"); if (S.esp) c1(' '); for (int i = 2; i < m; i++) b(p[i]); }
  else if (tipo == 2) { h1(p[0]); c1(':'); if (S.esp) c1(' '); for (int i = 1; i < m; i++) b(p[i]); }
  else for (int i = 0; i < m; i++) b(p[i]);
  fin();
}

static void termina(const char *s = nullptr) { envio.fase = 0; modo = LIBRE; busca = 0; if (s) renglon(s); listo(); }
static bool sale() {
  uint32_t id = cabecera(); bool ext = son29();
  if (cruda) return ap_mandar(id, ext, npreg, preg) != 0;
  return enviar(envio, id, ext, S.cea, preg, npreg);
}
static void empiezaEspera() {
  t0 = T; algo = false; completas = abiertas = 0; llena(oidas, 0, sizeof oidas);
  uint32_t id = cabecera(); fisica = !general(id);
  limite = T + (S.st ? S.st * 4 : 4) * MS;
  if (busca && limite < T + 150 * MS) limite = T + 150 * MS;
  modo = ESPERA;
  if (!sale()) { if (busca) limite = T; else termina("CAN ERROR"); }
}
/** Antes de hablar, oye: así nunca se manda nada a la velocidad equivocada, que haría ruido en la red del carro. */
static void oyeAntes(int kbps, int ms) { ponRed(kbps, true); oidasAntes = 0; ruido = false; limite = T + ms * MS; modo = OYE_ANTES; }

static void siguienteBusqueda() {
  // busca: 1 y 2 oyen a 500 y 250. De 3 en adelante pregunta: 11 bits y 29 bits en cada velocidad posible.
  if (busca == 1) { oyeAntes(500, 120); return; }
  if (busca == 2) { oyeAntes(250, 120); return; }
  int k = busca - 3;
  if (k >= nvel * 2) { S.activo = 0; termina("UNABLE TO CONNECT"); return; }
  int v = velocidades[k / 2];
  S.activo = (uint8_t)((v == 2 ? 8 : 6) + (k & 1));
  ponRed(kbpsDe(S.activo), false);
  empiezaEspera();
}
static void pregunta() {
  int p = S.activo ? S.activo : S.proto;
  if (p && p < 6) { contesta("UNABLE TO CONNECT"); return; } // J1850, ISO 9141 y KWP: este aparato no trae esos circuitos
  if (!p) { renglon("SEARCHING..."); S.automatico = true; busca = 1; nvel = 0; siguienteBusqueda(); return; }
  if (!redRevisada) { oyeAntes(kbpsDe(p), 60); return; }
  ponRed(kbpsDe(p), false);
  empiezaEspera();
}
static void acaboDeOir() {
  if (busca) {
    if (oidasAntes >= 3) { velocidades[0] = (uint8_t)busca; nvel = 1; busca = 3; } // ya se sabe la velocidad
    else if (busca == 1) { if (!ruido) velocidades[nvel++] = 1; busca = 2; }
    else { if (!ruido) velocidades[nvel++] = 2; busca = 3; if (!nvel) velocidades[nvel++] = 1; }
    if (busca == 3 && nvel) redRevisada = true;
    siguienteBusqueda(); return;
  }
  if (ruido && !oidasAntes) { termina("CAN ERROR"); return; } // hay alguien hablando a otra velocidad
  redRevisada = true;
  ponRed(kbpsDe(S.activo ? S.activo : S.proto), false);
  empiezaEspera();
}

static void llegoRespuesta(uint32_t id, bool ext, int n, const uint8_t *d) {
  int sub = S.cea >= 0 ? 1 : 0;
  // El permiso para seguir mandando un mensaje largo no es una respuesta.
  if (!cruda && envio.fase == 1 && n > sub + 2 && (d[sub] >> 4) == 3) { permiso(envio, d + sub); sigueEnvio(envio); limite = T + 1000 * MS; return; }
  if (busca) busca = 0;
  algo = true;
  muestra(id, ext, n, d);
  if (cruda || !S.caf) { completas++; limite = T + (S.st ? S.st * 4 : 4) * MS; if (cuantas && completas >= cuantas) termina(); return; }
  if (n <= sub) return;
  const uint8_t *p = d + sub; int m = n - sub, tipo = p[0] >> 4;
  bool suya = false; // es la contestación completa a lo que se preguntó
  if (tipo == 0) {
    int s = m > 1 ? p[1] : 0;
    if (s == 0x7f && m > 3 && p[3] == 0x78) { if (limite < T + 5000 * MS) limite = T + 5000 * MS; vacia(); return; } // "dame tiempo"
    suya = s == preg[0] + 0x40 || (s == 0x7f && m > 2 && p[2] == preg[0]);
    completas++;
  } else if (tipo == 1) {
    Oida *o = nullptr; for (auto &x : oidas) if (x.abierta && x.id == id) o = &x;
    if (!o) for (auto &x : oidas) if (!x.abierta) { o = &x; abiertas++; break; }
    if (o) { o->id = id; o->abierta = true; o->total = ((p[0] & 15) << 8) | p[1]; o->lleva = m - 2; o->sn = 1; }
    if (S.cfc) {
      uint8_t t[8]; int k = 0; uint32_t a;
      if (S.fcsm) { copia(t, S.fcsd, k = S.nfcsd); if (S.fcsm == 2 && S.cea >= 0) { for (int i = k; i > 0; i--) t[i] = t[i - 1]; t[0] = (uint8_t)S.cea; k++; } }
      else { if (S.cea >= 0) t[k++] = (uint8_t)S.cea; t[k++] = 0x30; t[k++] = 0; t[k++] = 0; }
      if (S.fcsm == 1 && S.fcsh >= 0) a = S.fcshDig == 6 ? ((uint32_t)(S.cp & 0x1f) << 24) | (uint32_t)S.fcsh : (uint32_t)S.fcsh;
      else if (fisica) a = cabecera();
      else a = ext ? (id & 0x1fff0000) | ((id & 0xff) << 8) | ((id >> 8) & 0xff) : id - 8;
      while (k < 8) t[k++] = 0;
      if (direccionOk(a, ext) && (t[S.cea >= 0 ? 1 : 0] >> 4) == 3) ap_mandar(a, ext, 8, t);
    }
    limite = T + 1000 * MS;
  } else if (tipo == 2) {
    for (auto &x : oidas) if (x.abierta && x.id == id) {
      x.lleva += m - 1; x.sn++;
      if (x.lleva >= x.total) { x.abierta = false; abiertas--; completas++; suya = true; }
    }
    if (abiertas) limite = T + 1000 * MS;
  }
  vacia();
  if (abiertas) return;
  if (cuantas ? completas >= cuantas : fisica && suya && S.at) { termina(); return; }
  if (!completas) return;
  // Pregunta general: las demás computadoras tienen 50 ms para empezar a contestar.
  int64_t a = t0 + 60 * MS, b = T + 25 * MS;
  if (S.at) limite = a > b ? a : b; else limite = T + (S.st ? S.st * 4 : 4) * MS;
}
static void seAcaboElTiempo() {
  if (busca && !algo) { busca++; siguienteBusqueda(); return; }
  if (algo) termina(); else termina("NO DATA");
}

// ── Datalog ───────────────────────────────────────────────────────────────────────────────────────────
struct Plaza { uint8_t num, tipo, ctx, n; uint8_t q[24]; uint16_t cada; uint8_t fallas; uint32_t id; bool ext; int64_t ult; }; // tipo 1: pregunta · 2: solo oír
struct Platica { // una computadora del carro: se le hace una pregunta a la vez, pero a varias computadoras al mismo tiempo
  uint32_t tx, rx; bool ext, usada, tocaRapido; int8_t plaza; int64_t limite, llego; Envio e; uint8_t r[160]; int nr, total; uint8_t sn;
};
struct Arranque { uint8_t ctx, n; uint8_t b[24]; };
static Plaza plazas[72]; static int nplazas;
static Platica pl[6]; static int npl;
static Arranque arr[16], finales[4]; static int narr, nfin;
static int senMascara, senHz; static bool verNitro;
static int paso; static int64_t otroArranque, ultOida, segundo; // paso: por cuál mensaje de arranque va; -1 = ya terminó
static uint32_t cuentaTramas, cuentaPreg, perdidas; static int nitroUlt;

static bool leeDir(const char *s, uint32_t &id, bool &ext) { int n = largo(s); if ((n != 3 && n != 8) || !esHex(s)) return false; id = deHex(s, n); ext = n == 8; return true; }
static int contexto(uint32_t tx, uint32_t rx, bool ext) {
  for (int i = 0; i < npl; i++) if (pl[i].tx == tx && pl[i].ext == ext) { if (rx) pl[i].rx = rx; return i; }
  if (npl >= (int)(sizeof pl / sizeof *pl)) return -1;
  llena(&pl[npl], 0, sizeof pl[0]); pl[npl].tx = tx; pl[npl].ext = ext; pl[npl].plaza = -1;
  pl[npl].rx = rx ? rx : ext ? (tx & 0x1fff0000) | ((tx & 0xff) << 8) | ((tx >> 8) & 0xff) : tx + 8;
  return npl++;
}
/** Un renglón del datalog: ":" plaza, hora en décimas de milisegundo, datos y una suma para saber que llegó completo. */
static void dato(int num, int64_t cuando, const uint8_t *d, int n) {
  char t[2 + 6 + 2 * 170 + 6]; int k = 0; uint8_t s = 0;
  auto p = [&](uint8_t v) { t[k++] = HEXA[v >> 4]; t[k++] = HEXA[v & 15]; s = (uint8_t)(s + v); };
  uint32_t h = (uint32_t)(cuando / 100) & 0xffffff;
  t[k++] = ':'; p((uint8_t)num); p((uint8_t)(h >> 16)); p((uint8_t)(h >> 8)); p((uint8_t)h);
  for (int i = 0; i < n; i++) p(d[i]);
  uint8_t x = s; t[k++] = HEXA[x >> 4]; t[k++] = HEXA[x & 15]; t[k++] = '\r';
  if (!ap_escribir(t, k)) perdidas++;
}
static void sueltaPlatica(Platica &c) { c.plaza = -1; c.usada = false; c.total = c.nr = 0; c.e.fase = 0; }
static bool pregunta(Platica &c, int plaza, const uint8_t *b, int n, int ms) {
  c.nr = c.total = 0; c.plaza = (int8_t)plaza; c.usada = true; c.limite = T + ms * MS;
  if (enviar(c.e, c.tx, c.ext, -1, b, n)) { cuentaPreg++; return true; }
  sueltaPlatica(c); return false;
}
static const int ARRANQUE = 100; // plaza de mentira para los mensajes de arranque
static void sigueArranque() {
  if (paso < 0) return;
  if (paso >= narr) { paso = -1; ultOida = T; return; }
  Platica &c = pl[arr[paso].ctx];
  // AA (empieza a mandar los paquetes) no lleva respuesta: solo se espera tantito por si la rechaza.
  if (!c.usada) pregunta(c, ARRANQUE, arr[paso].b, arr[paso].n, arr[paso].b[0] == 0xaa ? 15 : 200);
}
static void contestaron(Platica &c) {
  int i = c.plaza;
  if (i == ARRANQUE) { // F2: número de mensaje y lo que contestó el carro
    uint8_t d[8]; d[0] = (uint8_t)paso; int n = c.nr > 7 ? 7 : c.nr; copia(d + 1, c.r, n); dato(0xf2, c.llego, d, n + 1);
    sueltaPlatica(c); paso++; return;
  }
  Plaza &p = plazas[i]; p.fallas = 0;
  dato(p.num, c.llego, c.r, c.nr);
  sueltaPlatica(c);
}
static bool esSuya(const Platica &c) { // ¿contesta a lo que se le preguntó, o es una respuesta que llegó tarde?
  if (c.plaza < 0 || !c.nr) return false;
  const uint8_t *q = c.plaza == ARRANQUE ? arr[paso].b : plazas[c.plaza].q; int nq = c.plaza == ARRANQUE ? arr[paso].n : plazas[c.plaza].n;
  if (c.r[0] == 0x7f) return c.nr > 1 && c.r[1] == q[0];
  if (c.r[0] != (uint8_t)(q[0] + 0x40)) return false;
  if (q[0] == 0x01) { for (int i = 1; i < nq; i++) if (c.r[1] == q[i]) return true; return false; }
  if (q[0] == 0x22) { for (int i = 1; i + 1 < nq; i += 2) if (c.r[1] == q[i] && c.r[2] == q[i + 1]) return true; return false; }
  if (q[0] == 0x21 || q[0] == 0x1a || q[0] == 0x2c) return c.r[1] == q[1];
  return true;
}
static void tramaDatalog(uint32_t id, bool ext, int n, const uint8_t *d, int64_t cuando) {
  for (int i = 0; i < npl; i++) {
    Platica &c = pl[i];
    if (c.rx != id || c.ext != ext || !c.usada || n < 2) continue;
    int tipo = d[0] >> 4;
    if (tipo == 3) { permiso(c.e, d); sigueEnvio(c.e); return; }
    if (tipo == 0) {
      int k = d[0] & 15; if (k > n - 1) k = n - 1;
      copia(c.r, d + 1, k); c.nr = k; c.llego = cuando;
      if (!esSuya(c)) { c.nr = 0; return; }
      if (c.nr > 2 && c.r[0] == 0x7f && c.r[2] == 0x78) { c.limite = T + 2000 * MS; c.nr = 0; return; }
      contestaron(c);
    } else if (tipo == 1) {
      c.total = ((d[0] & 15) << 8) | d[1]; c.nr = n - 2; copia(c.r, d + 2, n - 2); c.sn = 1; c.llego = cuando;
      if (c.total > (int)sizeof c.r || !esSuya(c)) { c.nr = c.total = 0; return; }
      uint8_t t[3] = {0x30, 0, 0}; manda8(c.tx, c.ext, -1, t, 3); c.limite = T + 250 * MS;
    } else if (tipo == 2 && c.total) {
      if ((d[0] & 15) != (c.sn & 15)) { c.total = 0; c.nr = 0; return; } // se perdió un pedazo: se vuelve a pedir
      c.sn++;
      for (int k = 1; k < n && c.nr < c.total; k++) c.r[c.nr++] = d[k];
      if (c.nr >= c.total) contestaron(c); else c.limite = T + 250 * MS;
    }
    return;
  }
  for (int i = 0; i < nplazas; i++) if (plazas[i].tipo == 2 && plazas[i].id == id && plazas[i].ext == ext) {
    ultOida = T;
    if (plazas[i].cada && cuando - plazas[i].ult < plazas[i].cada * MS) return;
    plazas[i].ult = cuando; dato(plazas[i].num, cuando, d, n);
    return;
  }
}
static int cadaDe(const Plaza &p) { return p.fallas >= 3 && p.cada < 1000 ? 1000 : p.cada; } // al que no contesta se le pregunta menos
static void pasoDatalog() {
  for (int i = 0; i < npl; i++) {
    Platica &c = pl[i];
    sigueEnvio(c.e);
    if (!c.usada || T < c.limite) continue;
    if (c.plaza == ARRANQUE) { if (arr[paso].b[0] != 0xaa) { uint8_t d = (uint8_t)paso; dato(0xf2, T, &d, 1); } sueltaPlatica(c); paso++; continue; }
    Plaza &p = plazas[c.plaza]; if (p.fallas < 200) p.fallas++;
    dato(p.num, T, nullptr, 0); // sin datos: no contestó
    sueltaPlatica(c);
  }
  // Si los paquetes que el carro manda solo dejan de llegar (se apagó y prendió), se vuelven a armar.
  bool oye = false; for (int i = 0; i < nplazas; i++) oye |= plazas[i].tipo == 2;
  if (narr && oye && paso < 0 && T - ultOida > 700 * MS && T >= otroArranque) { paso = 0; otroArranque = T + 1500 * MS; }
  sigueArranque();
  if (paso < 0) for (int k = 0; k < npl; k++) {
    if (pl[k].usada) continue;
    // Los que tienen su tiempo (cada tantos ms) pasan en cuanto les toca, pero nunca dos seguidos: entre uno y otro va uno rápido.
    // Los rápidos (cada 0) se turnan todo lo demás.
    int rapido = -1, lento = -1; int64_t espera = -1, urge = 0;
    for (int i = 0; i < nplazas; i++) {
      Plaza &p = plazas[i];
      if (p.tipo != 1 || p.ctx != k) continue;
      int64_t cada = cadaDe(p) * MS, va = T - p.ult;
      if (!cada) { if (va > espera) { rapido = i; espera = va; } }
      else if (va >= cada && (lento < 0 || va * 100 / cada > urge)) { lento = i; urge = va * 100 / cada; }
    }
    int cual = lento >= 0 && (rapido < 0 || !pl[k].tocaRapido) ? lento : rapido;
    pl[k].tocaRapido = cual == lento;
    if (cual >= 0) { if (pregunta(pl[k], cual, plazas[cual].q, plazas[cual].n, 90)) plazas[cual].ult = T; else plazas[cual].ult = T - plazas[cual].cada * MS + 5 * MS; }
  }
  if (T >= segundo) {
    int v = ap_bateria(); uint8_t d[9] = {(uint8_t)(cuentaTramas >> 8), (uint8_t)cuentaTramas, (uint8_t)(cuentaPreg >> 8), (uint8_t)cuentaPreg, (uint8_t)(perdidas >> 8), (uint8_t)perdidas, (uint8_t)(v >> 8), (uint8_t)v, (uint8_t)(erroresRed > 255 ? 255 : erroresRed)};
    dato(0xf0, T, d, 9); cuentaTramas = cuentaPreg = 0; segundo += 1000 * MS;
  }
}
static void corre() {
  int p = S.activo ? S.activo : S.proto;
  if (nplazas && (p < 6 || !redRevisada)) { contesta("SIN CARRO"); return; }
  if (nplazas) ponRed(kbpsDe(p), false);
  for (int i = 0; i < npl; i++) sueltaPlatica(pl[i]);
  for (int i = 0; i < nplazas; i++) { plazas[i].ult = T - 60000 * MS + i; plazas[i].fallas = 0; }
  paso = narr ? 0 : -1; otroArranque = T + 1500 * MS; ultOida = T; segundo = T + 1000 * MS; cuentaTramas = cuentaPreg = perdidas = 0;
  renglon("OK"); vacia(); modo = DATALOG;
  ap_sensores(senMascara, senHz);
  if (verNitro) { uint8_t d = (uint8_t)nitroUlt; dato(0xe8, T, &d, 1); }
  pasoDatalog();
}
static void detiene() {
  ap_sensores(0, 0);
  for (int i = 0; i < nfin; i++) { Platica &c = pl[finales[i].ctx]; sueltaPlatica(c); enviar(c.e, c.tx, c.ext, -1, finales[i].b, finales[i].n); c.e.fase = 0; }
  for (int i = 0; i < npl; i++) sueltaPlatica(pl[i]);
  modo = LIBRE; fin(); contesta("FIN");
}
static void borraLista() { nplazas = npl = narr = nfin = 0; senMascara = senHz = 0; verNitro = false; }

/** Parte "a,b,c" en pedazos. */
static int parte(char *s, char **p, int max) { int n = 0; p[n++] = s; for (; *s; s++) if (*s == ',' && n < max) { *s = 0; p[n++] = s + 1; } return n; }
static void comandoSD(char *c) {
  char *p[6]; char que = c[0]; int n = parte(c + 1, p, 6);
  if (que == 'I') { contesta("SONDA " SONDA_VERSION " P72 C6 A4 N1"); return; } // cuántas plazas, computadoras a la vez, entradas y señal de nitro
  if (que == 'X') { borraLista(); contesta("OK"); return; }
  if (que == 'R') { corre(); return; }
  if (que == 'T') { modo = REVISION; busca = 0; oyeAntes(500, 250); modo = REVISION; return; }
  if (que == 'A' && n == 2 && esHex(p[0]) && esHex(p[1])) { senMascara = (int)deHex(p[0], largo(p[0])) & 15; senHz = (int)deHex(p[1], largo(p[1])); contesta("OK"); return; }
  if (que == 'N' && (igual(p[0], "0") || igual(p[0], "1"))) { verNitro = p[0][0] == '1'; contesta("OK"); return; }
  uint32_t id, rx = 0; bool ext, e2; uint8_t b[24]; int k;
  if (que == 'P' && n == 5 && largo(p[0]) == 2 && esHex(p[0]) && leeDir(p[1], id, ext) && (!*p[2] || (leeDir(p[2], rx, e2) && e2 == ext)) && esHex(p[3]) && largo(p[3]) <= 4 && (k = aBytes(p[4], b, sizeof b)) > 0) {
    if (!direccionOk(id, ext) || !servicioOk(b, k) || b[0] == 0x04 || b[0] == 0x14) { contesta("NO PERMITIDO"); return; }
    int x = contexto(id, rx, ext);
    if (x < 0 || nplazas >= (int)(sizeof plazas / sizeof *plazas)) { contesta("LLENO"); return; }
    Plaza &z = plazas[nplazas++]; llena(&z, 0, sizeof z); z.num = (uint8_t)deHex(p[0], 2); z.tipo = 1; z.ctx = (uint8_t)x; z.n = (uint8_t)k; copia(z.q, b, k); z.cada = (uint16_t)deHex(p[3], largo(p[3]));
    contesta("OK"); return;
  }
  if (que == 'O' && n >= 2 && largo(p[0]) == 2 && esHex(p[0]) && leeDir(p[1], id, ext) && (n == 2 || (esHex(p[2]) && largo(p[2]) <= 4))) {
    if (nplazas >= (int)(sizeof plazas / sizeof *plazas)) { contesta("LLENO"); return; }
    Plaza &z = plazas[nplazas++]; llena(&z, 0, sizeof z); z.num = (uint8_t)deHex(p[0], 2); z.tipo = 2; z.id = id; z.ext = ext; z.cada = n > 2 ? (uint16_t)deHex(p[2], largo(p[2])) : 0;
    contesta("OK"); return;
  }
  if ((que == 'M' || que == 'F') && n == 2 && leeDir(p[0], id, ext) && (k = aBytes(p[1], b, sizeof b)) > 0) {
    if (!direccionOk(id, ext) || !servicioOk(b, k) || b[0] == 0x04 || b[0] == 0x14) { contesta("NO PERMITIDO"); return; }
    int x = contexto(id, 0, ext); bool a = que == 'M';
    if (x < 0 || (a ? narr >= (int)(sizeof arr / sizeof *arr) : nfin >= (int)(sizeof finales / sizeof *finales))) { contesta("LLENO"); return; }
    Arranque &z = a ? arr[narr++] : finales[nfin++]; z.ctx = (uint8_t)x; z.n = (uint8_t)k; copia(z.b, b, k);
    contesta("OK"); return;
  }
  contesta("?");
}

// ── Autoprueba: para saber si quedó bien armado sin saber de electrónica ──
static int revOidas[2]; static bool revRuido[2];
static void sigueRevision() {
  int k = redKbps == 500 ? 0 : 1; revOidas[k] = oidasAntes; revRuido[k] = ruido;
  if (k == 0) { oyeAntes(250, 250); modo = REVISION; return; }
  int v = ap_bateria(); txt("BATERIA "); dec(v / 1000); c1('.'); dec(v % 1000 / 100); fin();
  for (int i = 0; i < 2; i++) { txt(i ? "CAN 250: " : "CAN 500: "); dec(revOidas[i]); txt(revRuido[i] && !revOidas[i] ? " mensajes, hay ruido" : " mensajes"); fin(); }
  char t[200]; int n = ap_revision(t, sizeof t); for (int i = 0; i < n; i++) c1(t[i]);
  redRevisada = false; redKbps = 0;
  termina();
}

// ── Comandos ──────────────────────────────────────────────────────────────────────────────────────────
static void pon(bool ok) { contesta(ok ? "OK" : "?"); }
static void filtroManual() {
  if (S.cf < 0 && S.cm < 0) { S.filtra = false; return; }
  S.filtra = true; S.fil = S.cf < 0 ? 0 : (uint32_t)S.cf; S.mas = S.cm < 0 ? (S.cf > 0x7ff ? 0x1fffffff : 0x7ff) : (uint32_t)S.cm;
}
static void protocolo(int p, bool autom) {
  if (p != S.proto || p != S.activo) redRevisada = redRevisada && redKbps == (p ? kbpsDe(p) : 0);
  S.proto = (uint8_t)(autom ? 0 : p); S.activo = (uint8_t)(p >= 6 && p <= 9 ? p : p ? p : 0); S.automatico = autom;
  S.cab = -1; S.cp = 0x18;
}
static void comandoAT(const char *a) {
  int n = largo(a);
  auto uno = [&](const char *q) { return n == largo(q) + 1 && empieza(a, q) && (a[n - 1] == '0' || a[n - 1] == '1'); };
  bool v = a[n ? n - 1 : 0] == '1';
  if (igual(a, "Z") || igual(a, "WS")) { uint8_t pr = S.proto, ac = S.activo; porOmision(); S.proto = pr; S.activo = pr ? ac : 0; borraLista(); fin(); fin(); contesta("ELM327 v1.5"); return; }
  if (igual(a, "I")) { contesta("ELM327 v1.5"); return; }
  if (igual(a, "@1")) { contesta("SONDA OBD " SONDA_VERSION); return; }
  if (igual(a, "D")) { uint8_t pr = S.proto, ac = S.activo; porOmision(); S.proto = pr; S.activo = ac; pon(true); return; }
  if (igual(a, "RV")) { int m = ap_bateria(); dec(m / 1000); c1('.'); dec(m % 1000 / 100); contesta("V"); return; }
  if (igual(a, "IGN")) { contesta("ON"); return; }
  if (uno("E")) { S.eco = v; pon(true); return; }
  if (uno("L")) { S.lf = v; pon(true); return; }
  if (uno("S")) { S.esp = v; pon(true); return; }
  if (uno("H")) { S.enc = v; pon(true); return; }
  if (uno("D")) { S.dlc = v; pon(true); return; }
  if (uno("CAF")) { S.caf = v; pon(true); return; }
  if (uno("CFC")) { S.cfc = v; pon(true); return; }
  if (empieza(a, "AT") && n == 3 && a[2] >= '0' && a[2] <= '2') { S.at = (uint8_t)(a[2] - '0'); pon(true); return; }
  if (uno("M") || uno("V") || uno("R") || uno("KW") || igual(a, "AL") || igual(a, "NL") || igual(a, "BI") || igual(a, "PC") || igual(a, "FE")) { pon(true); return; }
  if (empieza(a, "ST") && n == 4 && esHex(a + 2)) { S.st = (uint8_t)deHex(a + 2, 2); pon(true); return; }
  if ((empieza(a, "SP") || empieza(a, "TP")) && n >= 3) {
    const char *q = a + 2; bool au = false; if (*q == 'A' && q[1]) { au = true; q++; }
    if (largo(q) != 1 || nibble(*q) < 0 || nibble(*q) > 10) { pon(false); return; }
    int p = nibble(*q); if (p == 10) p = 0;
    protocolo(p, au || !p); if (!p) S.activo = 0;
    pon(true); return;
  }
  if (igual(a, "DPN")) { if (S.automatico) c1('A'); h1(S.activo ? S.activo : S.proto); contesta(""); return; }
  if (igual(a, "DP")) { static const char *N[] = {"AUTO", "ISO 15765-4 (CAN 11/500)", "ISO 15765-4 (CAN 29/500)", "ISO 15765-4 (CAN 11/250)", "ISO 15765-4 (CAN 29/250)"}; int p = S.activo ? S.activo : S.proto; if (S.automatico && p) txt("AUTO, "); contesta(N[p >= 6 && p <= 9 ? p - 5 : 0]); return; }
  if (empieza(a, "SH") && esHex(a + 2) && (n == 5 || n == 8 || n == 10)) { S.cabDig = (uint8_t)(n - 2); S.cab = (int32_t)deHex(a + 2, n - 2); pon(true); return; }
  if (empieza(a, "CP") && n == 4 && esHex(a + 2)) { S.cp = (uint8_t)deHex(a + 2, 2); pon(true); return; }
  if (empieza(a, "CF") && esHex(a + 2) && (n == 5 || n == 10)) { S.cf = (int32_t)deHex(a + 2, n - 2); filtroManual(); pon(true); return; }
  if (empieza(a, "CM") && esHex(a + 2) && (n == 5 || n == 10)) { S.cm = (int32_t)deHex(a + 2, n - 2); filtroManual(); pon(true); return; }
  if (igual(a, "AR") || igual(a, "CRA")) { S.cf = S.cm = -1; S.filtra = false; pon(true); return; }
  if (empieza(a, "CRA") && (n == 6 || n == 11)) { // con X se acepta cualquier número en ese lugar
    uint32_t f = 0, m = 0; for (int i = 3; i < n; i++) { int x = a[i] == 'X' ? -2 : nibble(a[i]); if (x == -1) { pon(false); return; } f = (f << 4) | (uint32_t)(x < 0 ? 0 : x); m = (m << 4) | (x < 0 ? 0u : 15u); }
    S.cf = (int32_t)f; S.cm = (int32_t)(m & (n == 6 ? 0x7ff : 0x1fffffff)); filtroManual(); pon(true); return;
  }
  if (empieza(a, "FCSH") && esHex(a + 4) && (n == 7 || n == 10 || n == 12)) { S.fcshDig = (uint8_t)(n - 4); S.fcsh = (int32_t)deHex(a + 4, n - 4); pon(true); return; }
  if (empieza(a, "FCSD")) { int k = aBytes(a + 4, S.fcsd, 5); if (k > 0) S.nfcsd = (uint8_t)k; pon(k > 0); return; }
  if (empieza(a, "FCSM") && n == 5 && a[4] >= '0' && a[4] <= '2') { int k = a[4] - '0'; if (k == 1 && (S.fcsh < 0 || !S.nfcsd)) { pon(false); return; } S.fcsm = (uint8_t)k; pon(true); return; }
  if (igual(a, "CEA")) { S.cea = -1; pon(true); return; }
  if (empieza(a, "CEA") && n == 5 && esHex(a + 3)) { S.cea = (int16_t)deHex(a + 3, 2); pon(true); return; }
  if (igual(a, "CS")) { txt("T:00 R:00 F:"); dec((int)erroresRed); contesta(""); return; }
  if (igual(a, "MA")) { // oír todo lo que pasa por la red; no manda nada
    int p = S.activo ? S.activo : S.proto; if (p < 6) { contesta("UNABLE TO CONNECT"); return; }
    ponRed(kbpsDe(p), true); modo = MONITOR; return;
  }
  pon(false);
}
static void linea() {
  lin[nlin] = 0; nlin = 0;
  if (sobra) { sobra = false; contesta("?"); return; }
  if (empieza(lin, "AT")) { comandoAT(lin + 2); return; }
  if (igual(lin, "STI")) { contesta("SONDA " SONDA_VERSION); return; } // así lo reconoce la app
  if (empieza(lin, "SD") && lin[2]) { comandoSD(lin + 2); return; }
  if (!lin[0]) { if (!npreg) { listo(); return; } pregunta(); return; } // Enter solo: repite la última pregunta
  int n = largo(lin); npreg = 0;
  if (!esHex(lin)) { contesta("?"); return; }
  cuantas = 0; if (n % 2) { cuantas = nibble(lin[n - 1]); lin[n - 1] = 0; } // el dígito suelto dice cuántas respuestas esperar
  int k = aBytes(lin, preg, sizeof preg);
  cruda = !S.caf;
  int sub = S.cea >= 0 ? 1 : 0;
  if (k < 1 || (cruda && k > 8)) { contesta("?"); return; }
  if (cruda ? !tramaOk(preg, k, sub) : !servicioOk(preg, k)) { contesta("?"); return; }
  uint32_t id = cabecera(); if (!direccionOk(id, son29())) { contesta("?"); return; }
  npreg = k;
  pregunta();
}
static void tecla(char c) {
  if (c == '\n' || !c) return;
  if (modo != LIBRE) { // cualquier tecla interrumpe
    Modo m = modo;
    if (m == DATALOG) { detiene(); return; }
    termina(m == MONITOR || m == ESPERA ? "STOPPED" : nullptr); return;
  }
  if (S.eco) { c1(c); if (c == '\r' && S.lf) c1('\n'); }
  if (c == '\r') { linea(); return; }
  if (c == ' ' || c == '\t') return;
  if (c >= 'a' && c <= 'z') c = (char)(c - 32);
  if (nlin >= (int)sizeof lin - 1) { sobra = true; return; }
  lin[nlin++] = c;
}

// ── Entradas ──────────────────────────────────────────────────────────────────────────────────────────
void nucleo_inicia(uint32_t us) {
  ult32 = us; T = 0; nsal = nlin = npreg = 0; sobra = false; modo = LIBRE; busca = 0; redKbps = 0; redMuda = false; redRevisada = false; tramasTotal = tramasFoco = erroresRed = 0; nitroUlt = 0;
  envio.fase = 0; porOmision(); borraLista();
}
void nucleo_texto(const char *t, int n, uint32_t us) { hora(us); for (int i = 0; i < n; i++) tecla(t[i]); vacia(); }
void nucleo_trama(uint32_t id, int ext, int n, const uint8_t *d, uint32_t us) {
  int64_t cuando = hora(us);
  tramasTotal++; tramasFoco++; cuentaTramas++;
  if (n > 8) n = 8;
  switch (modo) {
    case OYE_ANTES: case REVISION: oidasAntes++; if (modo == OYE_ANTES && oidasAntes >= 3) acaboDeOir(); break;
    case ESPERA: if (n > 0 && pasa(id, ext != 0)) llegoRespuesta(id, ext != 0, n, d); break;
    case MONITOR: if (pasa(id, ext != 0)) { muestra(id, ext != 0, n, d); if (nsal > 400) vacia(); } break;
    case DATALOG: tramaDatalog(id, ext != 0, n, d, cuando); pasoDatalog(); break;
    default: break;
  }
  vacia();
}
void nucleo_sensor(int canal, int crudo, uint32_t us) {
  int64_t cuando = hora(us); if (modo != DATALOG) return;
  uint8_t d[2] = {(uint8_t)(crudo >> 8), (uint8_t)crudo}; dato(0xe0 + canal, cuando, d, 2);
}
void nucleo_nitro(int prendido, uint32_t us) {
  int64_t cuando = hora(us); nitroUlt = prendido ? 1 : 0;
  if (modo == DATALOG && verNitro) { uint8_t d = (uint8_t)nitroUlt; dato(0xe8, cuando, &d, 1); }
}
void nucleo_error(int cual, uint32_t us) {
  hora(us); erroresRed++;
  if (cual == 2) { ruido = true; return; }
  if (modo == ESPERA && !algo) { if (busca) limite = T; else termina("CAN ERROR"); }
  vacia();
}
void nucleo_paso(uint32_t us) {
  hora(us);
  if (modo == ESPERA) sigueEnvio(envio);
  if (modo == DATALOG) pasoDatalog();
  else if (T >= limite) { if (modo == OYE_ANTES) acaboDeOir(); else if (modo == ESPERA) seAcaboElTiempo(); else if (modo == REVISION) sigueRevision(); }
  vacia();
}
int nucleo_falta(uint32_t us) {
  hora(us); int64_t m = -1;
  auto ve = [&](int64_t t) { int64_t f = t > T ? t - T : 0; if (m < 0 || f < m) m = f; };
  if (modo == OYE_ANTES || modo == ESPERA || modo == REVISION) ve(limite);
  if (modo == ESPERA && envio.fase == 2) ve(envio.prox);
  if (modo == DATALOG) {
    ve(segundo); bool oye = false;
    for (int i = 0; i < npl; i++) { if (pl[i].usada) ve(pl[i].limite); if (pl[i].e.fase == 2) ve(pl[i].e.prox); }
    for (int i = 0; i < nplazas; i++) { Plaza &p = plazas[i]; oye |= p.tipo == 2; if (p.tipo == 1 && paso < 0 && !pl[p.ctx].usada) ve(p.ult + cadaDe(p) * MS); }
    if (paso >= 0 && paso < narr && !pl[arr[paso].ctx].usada) ve(T + 2 * MS); // no se pudo mandar: se reintenta
    if (narr && oye && paso < 0) { int64_t a = ultOida + 700 * MS + 1; ve(a > otroArranque ? a : otroArranque); }
  }
  return m < 0 ? -1 : m > 1000000000 ? 1000000000 : (int)m;
}
int nucleo_actividad(void) { int n = (int)tramasFoco; tramasFoco = 0; return n; }
