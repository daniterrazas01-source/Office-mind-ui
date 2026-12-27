// Módulos por marca: dónde viven en la red y cómo leerles los códigos.
// Direcciones: opendbc (MIT), OBDb (CC BY-SA 4.0) y direcciones de diagnóstico conocidas del taller.
// Un nombre con "?" es el uso habitual de esa dirección, pero puede variar por modelo.
import { deUds, deKwp, deCorto, deGm, deClase2 } from './dtc.js';
import { aTexto, aHex, hex, NRC, tramas } from './isotp.js';
import { ErrorElm, FORMAS_SEGURAS, FORMAS_RARAS } from './elm.js';
import { nodo, candidatosClase2 } from './gm.js';

const t = (s) => s.trim().split(/;\s*/).filter(Boolean).map((x) => { const [d, ...n] = x.trim().split(' '); return [d, n.join(' ')]; });

export const MAPA = {
  toyota: { dif: 8, lista: t(`7E0 Motor; 7E1 Transmisión; 7E2 Sistema híbrido; 7E3 Batería híbrida; 7B0 ABS y estabilidad; 780 Bolsas de aire; 7A1 Dirección eléctrica; 7C0 Tablero; 7C4 Clima; 792 Tracción 4x4?; 791 Asistencias de manejo; 7D0 Navegación y audio; 7D2 Sistema híbrido; 7D1 ABS; 7D4 Suspensión?; 7A2 Dirección variable?; 7B3 Freno eléctrico?; 700 Motor; 701 Transmisión; 747 Batería híbrida`),
    subs: { cab: '750', rx: '758', lista: t(`40 Carrocería; 0F Radar frontal; 6D Cámara frontal; 2A Presión de llantas; B5 Llave inteligente; 5F Módulo puente; 57 Red de datos; 90 Puerta del conductor; 91 Puerta del pasajero; 92 Puerta trasera izquierda; 93 Puerta trasera derecha; 70 Faros; AD Quemacocos; EC Asiento del conductor; E9 Alimentación; 69 Estacionamiento; 41 Punto ciego`) } },
  ford: { dif: 8, lista: t(`7E0 Motor (PCM); 7E1 Transmisión (TCM); 760 ABS; 737 Bolsas de aire (RCM); 726 Carrocería (BCM); 720 Tablero (IPC); 730 Dirección (PSCM); 716 Módulo puente (GWM); 706 Cámara frontal (IPMA); 764 Radar crucero (CCM); 733 Clima (HVAC); 736 Estacionamiento (PAM); 7D0 Pantalla SYNC (APIM); 727 Audio (ACM); 740 Puerta del conductor (DDM); 741 Puerta del pasajero (PDM); 744 Asiento del conductor (DSM); 724 Columna de dirección (SCCM); 731 Llave (RFA); 732 Palanca electrónica (GSM); 734 Faros (HCM); 751 Portón (RTM); 754 Telemática (TCU); 765 Detección de ocupante (OCS); 7A7 Controles frontales (FCIM); 7C4 Punto ciego izquierdo (SODL); 7C6 Punto ciego derecho (SODR); 791 Remolque (TRM); 703 Tracción 4x4 (AWD); 701 GPS; 746 Convertidor DC/DC; 7E2 Híbrido o cargador (SOBDM); 7E4 Batería híbrida (BECM); 7E6 Inversor (SOBDMC); 783 Amplificador (DSP)`) },
  vag: { dif: 0x6a, vag: true, lista: t(`7E0 01 Motor; 7E1 02 Transmisión; 713 03 Frenos ABS; 715 15 Bolsas de aire; 714 17 Tablero; 710 19 Módulo puente; 70E 09 Central eléctrica; 712 44 Dirección; 746 08 Clima; 70C 16 Volante; 74A 42 Puerta del conductor; 74B 52 Puerta del pasajero; 74C 62 Puerta trasera izquierda; 74D 72 Puerta trasera derecha; 70A 10 Estacionamiento; 757 13 Radar crucero; 74F A5 Cámara frontal; 773 5F Pantalla; 732 B7 Llave; 74E 3C Cambio de carril; 754 55 Faros; 752 65 Presión de llantas; 767 75 Telemática; 711 22 Tracción 4x4; 70F 53 Freno de mano; 73B 36 Asiento del conductor; 745 6D Cajuela; 751 34 Suspensión; 7E5 8C Batería híbrida; 7E6 51 Motor eléctrico; 744 C6 Cargador; 765 81 Palanca`) },
  // GMLAN (2007 en adelante, más o menos): todos los módulos viven entre 241 y 25F, así que se recorre el rango completo y cada uno
  // dice quién es (dato 1A B0). Los 2020 en adelante usan además 29 bits con prioridad 14.
  gm: { dif: 0x400, difMotor: 8, filtro: ['640', '7C0'], gm: true, pri29: '14',
    lista: t(`7E0 Motor (ECM); 7E2 Transmisión (TCM); 241 Carrocería (BCM); 243 Frenos ABS (EBCM); 247 Bolsas de aire (SDM); 24C Tablero (IPC); 242 Dirección (PSCM)?; 244 Radio; 251 Clima (HVAC)?; 24B Cámara frontal?; 249 Alimentación?; 24A Asiento?; 24D Puerta?; 24E Portón?; 248 Punto ciego?; 252 Estacionamiento?; 254 Amplificador?; 258 Telemática?; 245 Suspensión?; 246 Tracción 4x4?; 7E1 Transmisión?; 7E3 Tren motriz?; 7E4 Batería híbrida?; 7E5 Tren motriz?; 7E6 Tren motriz?; 7E7 Batería de alto voltaje?; 24F Módulo 24F; 250 Módulo 250; 253 Módulo 253; 255 Módulo 255; 256 Módulo 256; 257 Módulo 257; 259 Módulo 259; 25A Módulo 25A; 25B Módulo 25B; 25C Módulo 25C; 25D Módulo 25D; 25E Módulo 25E; 25F Módulo 25F`),
    l29: ['11', '18', '1A', '28', '30', '40', '58', '60', '80', '97', '99', 'A0', 'A1', 'A6', 'B0', 'C7', 'CB', '17', '42', '44'].map((x) => [x, nodo(parseInt(x, 16))]) },
  nissan: { dif: 0x20, lista: t(`7E0 Motor (ECM); 7E1 Transmisión o CVT; 740 ABS; 752 Bolsas de aire; 743 Tablero; 745 Carrocería (BCM); 744 Clima; 742 Dirección (EPS); 74D Distribución de energía (IPDM); 747 Audio y navegación; 707 Asistencias de manejo; 74E Tracción 4x4; 74C Llave inteligente?; 746 Audio?; 749 Asiento?; 74A Portón?; 750 Cámara?; 79B Batería de alto voltaje; 797 Sistema eléctrico (VCM); 784 Inversor?; 792 Cargador?; 73F Freno de mano?`) },
  chrysler: { dif: -0x280, difMotor: 8, filtro: ['480', '780'], lista: t(`7E0 Motor (PCM); 7E1 Transmisión (TCM); 7E2 Sistema híbrido; 747 Frenos ABS; 744 Bolsas de aire (ORC); 742 Tablero (IPC); 740 Carrocería?; 753 Radar crucero; 75A Dirección (EPS); 761 Dirección (EPS); 763 Cámara?; 749 Clima (HVAC)?; 74B Radio?; 743 Volante (SCM)?; 74A Puerta?; 754 Estacionamiento?; 75F Llave (RFHM)?; 74E Remolque?; 752 Tracción 4x4?`),
    otros: [['620', '504', 'Carrocería (BCM/TIPM)']],
    l29: t(`10 Motor (PCM); 18 Transmisión (TCM); 28 Frenos ABS; 30 Dirección (EPS); 40 Carrocería (BCM); 60 Tablero (IPC); C0 Bolsas de aire (ORC); 58 Bolsas de aire?; 98 Clima (HVAC)?; 87 Radio; 1A Tracción 4x4?; 2A Radar?; B0 Asistencias?; A0 Puerta?; C7 Llave (RFHM); CA Estacionamiento?; F1 Módulo puente?`) },
  honda: { dif: 8, lista: t(`7E0 Motor; 7E1 Transmisión`), l29: t(`10 Motor (PGM-FI); 1E Transmisión; 1D Transmisión?; 28 Estabilidad y ABS (VSA); 30 Dirección (EPS); 53 Bolsas de aire (SRS); 60 Tablero; 61 Proyector (HUD); 40 Carrocería?; 0B Palanca electrónica; 2B Freno eléctrico; B0 Radar; B5 Cámara; EF Módulo puente; 98 Clima?; 51 Llave?; 47 Portón?; 01 Batería híbrida; 15 Motor eléctrico?; A1 Audio?`) },
  hyundai: { dif: 8, lista: t(`7E0 Motor; 7E1 Transmisión; 7D1 ABS; 7D2 Bolsas de aire; 7D4 Dirección (MDPS); 7C6 Tablero; 7A0 Carrocería (BCM); 7A5 Llave inteligente; 7B3 Clima; 7C4 Cámara; 7D0 Radar; 770 Distribución de energía (IGPM); 780 Audio; 7B7 Punto ciego; 730 Asistencias de manejo; 7D5 Freno de mano?; 7B1 Estacionamiento; 7E2 Sistema eléctrico (VCU); 7E4 Batería de alto voltaje; 7E5 Cargador; 7E3 Inversor; 7C7 Telemática?; 796 Estacionamiento?; 7A1 Puerta del conductor?; 7D6 Presión de llantas?`) },
  mazda: { dif: 8, lista: t(`7E0 Motor; 7E1 Transmisión; 760 ABS; 737 Bolsas de aire; 726 Carrocería; 720 Tablero; 730 Dirección; 733 Clima; 706 Cámara frontal; 764 Radar; 731 Llave; 7C4 Punto ciego izquierdo; 7C6 Punto ciego derecho; 736 Estacionamiento; 7A7 Controles frontales; 703 Tracción 4x4; 734 Faros; 742 Asistencias?; 751 Freno de mano?`) },
  bmw: { dif: 8, lista: t(`7E0 Motor; 7E1 Transmisión`), subs: { cab: '6F1', filtro: ['600', '700'], bmw: true, lista: t(`12 Motor (DME); 18 Transmisión (EGS); 29 Estabilidad (DSC); 01 Bolsas de aire (ACSM); 60 Tablero (KOMBI); 40 Acceso (CAS/FEM); 10 Módulo puente (ZGW); 00 Caja de distribución (JBE); 30 Dirección (EPS); 72 Luces (FRM); 78 Clima (IHKA); 63 Pantalla (HU); 19 Tracción xDrive (VTG); 2A Freno de mano (EMF); 0D Llantas (RDC); 64 Estacionamiento (PDC); 6D Asiento del conductor; 5D Cámara (KAFAS); 21 Radar (ACC); 07 Batería alto voltaje (SME); 1A Motor eléctrico (EME)`) } },
  mercedes: { dif: 8, lista: t(`7E0 Motor; 7E1 Transmisión; 7E2 Sistema híbrido`) },
  renault: { dif: 0x20, lista: t(`7E0 Motor; 7E1 Transmisión; 740 ABS; 752 Bolsas de aire; 743 Tablero; 745 Carrocería (UCH); 744 Clima; 742 Dirección; 74D Distribución (UPC); 747 Audio; 79B Batería de alto voltaje; 7E4 Motor eléctrico; 792 Cargador; 74E Estacionamiento; 755 Freno de mano`) },
  peugeot: { dif: -0x20, difMotor: 8, filtro: ['600', '600'], lista: t(`7E0 Motor; 7E1 Transmisión; 6A8 Motor; 6A9 Transmisión; 6AD ABS; 6B5 Dirección; 752 Carrocería (BSI)?; 772 Bolsas de aire?; 75F Tablero?; 76D Clima?`) },
  mitsubishi: { dif: 8, lista: t(`7E0 Motor; 7E1 Transmisión; 784 ABS?; 780 Bolsas de aire?; 796 Dirección?; 7B6 Tracción 4x4?`), otros: [['620', '504', 'Carrocería (ETACS)'], ['688', '511', 'Clima?'], ['6A0', '514', 'Tablero?'], ['761', '762', 'Batería alto voltaje?']] },
  suzuki: { dif: 8, lista: t(`7E0 Motor; 7E1 Transmisión; 7B0 ABS?; 780 Bolsas de aire?; 7C0 Tablero?`) },
  subaru: { dif: 8, lista: t(`7E0 Motor; 7E1 Transmisión; 7B0 ABS y estabilidad (VDC); 746 Dirección; 787 EyeSight; 780 Bolsas de aire; 752 Carrocería; 783 Tablero; 7C4 Clima?; 751 Llave?; 7D0 Audio?; 7A2 Motor; 7A3 Transmisión; 763 Freno de mano?`) },
  volvo: { dif: 8, lista: t(`7E0 Motor; 7E1 Transmisión; 760 ABS; 737 Bolsas de aire; 726 Carrocería (CEM); 720 Tablero; 730 Dirección; 733 Clima`) },
  jaguar: { dif: 8, lista: t(`7E0 Motor; 7E1 Transmisión; 760 ABS; 737 Bolsas de aire; 726 Carrocería; 720 Tablero; 730 Dirección; 733 Clima; 716 Módulo puente; 736 Estacionamiento; 795 Terreno?; 703 Diferencial trasero?`) },
  mg: { dif: 8, lista: t(`7E0 Motor; 7E1 Transmisión`) },
  chinas: { dif: 8, lista: t(`7E0 Motor; 7E1 Transmisión`) },
  generico: { dif: 8, lista: t(`7E0 Motor; 7E1 Transmisión; 7E2 Módulo 3; 7E3 Módulo 4; 7E4 Módulo 5; 7E5 Módulo 6; 7E6 Módulo 7; 7E7 Módulo 8`), l29: t(`10 Motor; 18 Transmisión; 28 Frenos; 30 Dirección; 40 Carrocería; 60 Tablero`) },
};
/** Redes que no pasan por los pines 6 y 14 y solo alcanza un adaptador STN. */
export const RED_EXTRA = { ford: 'ms', mazda: 'ms', gm: 'sw' };
export const NOMBRE_RED = { ms: 'red media, pines 3 y 11', sw: 'red de un cable, pin 1' };
const CARPETAS = { Engine: 'Motor', Transmission: 'Transmisión', Battery: 'Batería de alto voltaje', Climate: 'Clima', Doors: 'Puertas', Tires: 'Llantas o frenos', Lights: 'Luces', Movement: 'Frenos y movimiento', Electrical: 'Sistema eléctrico', Fuel: 'Combustible', Trips: 'Tablero', Windows: 'Ventanas', Seats: 'Asientos', DPF: 'Motor' };
const num = (h) => parseInt(h, 16);
// Que un módulo deje mudo al adaptador no debe detener el escaneo de los demás.
const vacio = (e) => { if (e.id === 'cerrado') throw e; return []; };

/** Arma la lista de direcciones por revisar para una marca, sumando las que trae OBDb. */
export function candidatos(grupo, senales, completo = false) {
  const m = MAPA[grupo] || MAPA.generico;
  const sal = new Map();
  const poner = (x) => { const k = `${x.cab}/${x.sub ?? ''}`; if (!sal.has(k)) sal.set(k, x); };
  const rxDe = (n) => (n >= 0x7e0 && n <= 0x7e7 ? n + 8 : n + m.dif);
  for (const [d, nombre] of m.lista) poner({ cab: d, rx: hex(rxDe(num(d)), 3), nombre, bits: 11, filtro: num(d) >= 0x7e0 ? ['7E8', '7F8'] : m.filtro || ['700', '700'] });
  for (const [d, r, nombre] of m.otros || []) poner({ cab: d, rx: r, nombre, bits: 11, filtro: [r, '7FF'] });
  if (m.subs) for (const [d, nombre] of m.subs.lista) poner({ cab: m.subs.cab, rx: m.subs.bmw ? hex(0x600 + num(d), 3) : m.subs.rx, sub: num(d), subRx: m.subs.bmw ? 0xf1 : num(d), nombre, bits: 11, filtro: m.subs.filtro || [m.subs.rx, '7FF'] });
  const pri = m.pri29 || '18';
  // Los GM de 29 bits contestan unas veces en 14DAF1xx y otras en 142AF1xx: se acepta cualquiera.
  for (const [d, nombre] of m.l29 || []) poner({ cab: `${pri}DA${d}F1`, rx: m.pri29 ? null : `18DAF1${d}`, nombre, bits: 29 });
  for (const c of senales?.cmds || []) {
    if (c.e || !c.r) continue;
    const g = senales.grupos[c.g];
    if (c.h.length === 3 && c.r.length === 3) poner({ cab: c.h, rx: c.r, nombre: `${CARPETAS[g] || 'Módulo'} ${c.h}`, bits: 11, filtro: num(c.r) >= 0x700 ? ['700', '700'] : [c.r, '7FF'], extra: true });
    else if (c.h.length === 4 && /^DA/.test(c.h)) { const d = c.h.slice(2); poner({ cab: `18DA${d}F1`, rx: `18DAF1${d}`, nombre: `${CARPETAS[g] || 'Módulo'} ${d}`, bits: 29, extra: true }); }
  }
  if (completo) {
    for (let n = 0x700; n < 0x7e8; n++) poner({ cab: hex(n, 3), rx: null, nombre: `Módulo ${hex(n, 3)}`, bits: 11, filtro: ['700', '700'], extra: true });
    if (m.gm) for (let n = 0x240; n < 0x260; n++) poner({ cab: hex(n, 3), rx: hex(n + 0x400, 3), nombre: `Módulo ${hex(n, 3)}`, bits: 11, filtro: m.filtro, extra: true });
    for (let n = 0; n < 0xf0; n++) poner({ cab: `${pri}DA${hex(n)}F1`, rx: m.pri29 ? null : `18DAF1${hex(n)}`, nombre: m.gm ? nodo(n) : `Módulo ${hex(n)}`, bits: 29, extra: true });
  }
  return [...sal.values()].sort((a, b) => a.bits - b.bits);
}

export class Modulos {
  constructor(elm, grupo) { this.elm = elm; this.sordos = 0; this.grupo = grupo; this.m = MAPA[grupo] || MAPA.generico; this.metodo = {}; }

  /** Corre algo con el adaptador; si se traba y se cae, espera la reconexión y lo vuelve a correr. */
  async #aguantando(fn, veces = 5) {
    for (let i = 0; ; i++) {
      try { return await this.elm.tarea(fn, 3); } catch (e) {
        const otro = e.id === 'cerrado' && this.esperarElm && i < veces ? await this.esperarElm() : null;
        if (!otro) throw e;
        this.elm = otro;
      }
    }
  }
  /** Los módulos más comunes de la marca: sirven para saber si el adaptador los oye. */
  #comunes() { return candidatos(this.grupo, null).filter((c) => c.bits === 11 && c.sub == null && c.rx && !/^7E/.test(c.cab)).slice(0, 8); }
  async #formas(cuales, avance = () => {}) {
    const obj = this.#comunes(), notas = [];
    if (!obj.length) return notas;
    for (const [i, modo] of cuales.entries()) {
      avance({ hechos: i, total: cuales.length });
      const oidos = await this.#aguantando(() => this.elm.probarForma(modo, obj));
      notas.push(`${modo} ${oidos.length}`);
      if (oidos.length) break;
    }
    return notas;
  }
  /**
   * A petición del usuario: las formas raras de oír a los demás módulos. Pueden trabar a un clon, por eso no son automáticas.
   * Cada una se intenta una sola vez por adaptador. Devuelve { encontrada, notas }.
   */
  async otrasFormas({ avance = () => {}, esperarElm = null } = {}) {
    this.esperarElm = esperarElm;
    const notas = await this.#formas(FORMAS_RARAS, avance);
    return { encontrada: !!this.elm.filtroModo, notas };
  }

  /** ¿Hay alguien en esta dirección? */
  async presente(c) {
    const n = num(c.cab), dif = n >= 0x7e0 && n <= 0x7e7 ? 8 : this.m.dif;
    const de = c.cab.slice(4, 6), prob = c.rx ? [c.rx] : c.bits === 11 ? [hex(n + dif, 3)] : [`${c.cab.slice(0, 4)}F1${de}`, ...(c.cab.startsWith('14') ? [`142AF1${de}`] : [])];
    for (const rx of prob) {
      const op = { cab: c.cab, sub: c.sub, red: c.red, rxProbable: rx, filtro: c.bits === 11 ? c.filtro : c.cab.startsWith('14') ? ['1400F100', '1F00FF00'] : ['18DAF100', '1FFFFF00'], ms: 100 };
      const r = await this.elm.pedir([0x3e, 0x00], op).catch((e) => { if (e.id === 'sin-filtro') { this.sordos++; return null; } return vacio(e); });
      if (!r) return null;
      const m = r.find((x) => x.ecu !== c.cab && (!c.rx || x.ecu === c.rx) && (c.subRx == null || x.sub === c.subRx));
      if (m) return { ...c, rx: m.ecu };
      if (this.elm.filtroModo !== 'cra') break; // Con los demás filtros la primera pregunta ya oyó a cualquiera de los dos.
    }
    return null;
  }
  /** ¿Se puede llegar a módulos fuera del motor? En CAN siempre se intenta; antes de CAN, solo en la red de GM. */
  static alcanza(elm, grupo) { return elm.esCan || (elm.esClase2 && grupo === 'gm'); }

  /** GM hasta 2007: al pedirle sus códigos se sabe también si el módulo existe. */
  async clase2(c) {
    let negativa = null;
    for (const p of ['19D2FF00', '19FFFF00']) {
      const r = await this.elm.pedir(p, { cab: c.cab, rx: c.rx, ms: 160 }).catch(vacio);
      if (r.some((m) => m.bytes[0] === 0x59)) return { ...c, tipo: 'clase2', codigos: deClase2(r) };
      const no = r.find((m) => m.bytes[0] === 0x7f);
      if (!no) return negativa ? { ...c, tipo: null, codigos: [], error: negativa } : null;
      negativa = NRC[no.bytes.at(-1)] || 'servicio no disponible';
    }
    return { ...c, tipo: null, codigos: [], error: negativa };
  }

  async escanear({ senales, completo = false, año = null, avance = () => {}, hallado = () => {}, seguir = () => true, esperarElm = null }) {
    if (!Modulos.alcanza(this.elm, this.grupo)) throw new ErrorElm('viejo', 'Este carro usa un protocolo anterior a CAN. Con este adaptador solo se alcanza la computadora del motor.');
    this.esperarElm = esperarElm;
    const viejo = !this.elm.esCan;
    if (!viejo && !this.elm.cap.lista) { avance({ hechos: 0, total: 1, previo: 'Conociendo tu escáner. Solo tarda la primera vez' }); await this.#aguantando(() => this.elm.examinar()); }
    // Ninguna forma normal le funciona: se prueban las que no tienen riesgo.
    if (!viejo && this.elm.filtroModo === null) { avance({ hechos: 0, total: 1, previo: 'Buscando cómo oír a los demás módulos' }); await this.#formas(FORMAS_SEGURAS); }
    this.sordos = 0;
    // Los GM de 29 bits empiezan en 2019: en uno anterior no tiene caso preguntar ahí.
    const lista = viejo ? candidatosClase2(completo) : candidatos(this.grupo, senales, completo).filter((c) => !(this.m.gm && c.bits === 29 && año && año < 2019));
    // Con un adaptador STN hay una segunda vuelta por la red extra de la marca.
    const red = this.elm.stn ? RED_EXTRA[this.grupo] : null;
    if (red) lista.push(...lista.filter((c) => c.bits === 11 && c.sub == null && !/^7E/.test(c.cab)).map((c) => ({ ...c, red })));
    const vistos = new Set(), sal = [];
    let cortes = 0;
    try {
      for (let i = 0; i < lista.length; i++) {
        if (!seguir()) break;
        const c = lista[i];
        try {
        avance({ hechos: i, total: lista.length, nombre: c.nombre });
        if (c.sub != null && this.elm.cap.cea === false) continue;
        const m = await this.elm.tarea(() => (viejo ? this.clase2(c) : this.presente(c)), 2).catch((e) => { if (c.red && e.id === 'no-entiende') return null; throw e; });
        if (!m || vistos.has(m.rx + (m.sub ?? ''))) continue;
        // El motor y la transmisión de los GM recientes contestan por las dos numeraciones: con una basta.
        if (this.m.gm && ((m.cab === '14DA11F1' && sal.some((x) => x.cab === '7E0')) || (m.cab === '14DA18F1' && sal.some((x) => /^7E[12]$/.test(x.cab))))) continue;
        vistos.add(m.rx + (m.sub ?? ''));
        m.nombre = m.nombre.replace(/\?$/, ' (probable)');
        hallado(m, 'encontrado');
        if (this.m.gm && /^2[45]/.test(m.cab)) m.nombre = await this.elm.tarea(() => this.quienEs(m), 2);
        if (!viejo) Object.assign(m, await this.elm.tarea(() => this.codigos(m), 2));
        sal.push(m);
        hallado(m, 'leido');
        } catch (e) {
          // Se cortó a la mitad: se espera la reconexión y se sigue en el mismo módulo.
          const otro = e.id === 'cerrado' && esperarElm && ++cortes <= 5 ? await esperarElm() : null;
          if (!otro) throw e;
          this.elm = otro; vistos.clear(); for (const x of sal) vistos.add(x.rx + (x.sub ?? ''));
          i--;
        }
      }
    } finally {
      if (!this.elm.cerrado) await this.elm.tarea(() => this.elm.aCasa(), 2).catch(() => {});
    }
    avance({ hechos: lista.length, total: lista.length });
    return sal;
  }

  op(c, ms = 300) { return { cab: c.cab, rx: c.rx, sub: c.sub, red: c.red, ms }; }

  /** Un módulo GMLAN dice su número de diagnóstico, y ese número dice qué es. */
  async quienEs(c) {
    const m = (await this.elm.pedir('1AB0', this.op(c, 200)).catch(vacio)).find((x) => x.bytes[0] === 0x5a && x.bytes[1] === 0xb0);
    const n = m?.bytes[2];
    return n >= 0x10 && n <= 0xcb ? nodo(n) : c.nombre;
  }

  async codigos(c) {
    if (c.bits === 0) { const r = await this.clase2(c); return r ? { tipo: r.tipo, codigos: r.codigos, error: r.error || null } : { tipo: null, codigos: [], error: 'no contestó la lectura de códigos' }; }
    const METODOS = [
      ['uds', '19028F', (b) => deUds(b)], ['uds', '1902FF', (b) => deUds(b)], ['uds', '190209', (b) => deUds(b)],
      ['kwp', '1802FF00', (b) => deKwp(b, this.m.vag)], ['kwp', '1800FF00', (b) => deKwp(b, this.m.vag)],
      ['corto', '1380', (b) => deCorto(b)], ['corto', '13', (b) => deCorto(b)], ['corto', '17FF00', (b) => deKwp(b)],
    ];
    if (this.m.gm && /^2/.test(c.cab)) { const g = await this.codigosGm(c); if (g) return g; }
    const orden = [...METODOS].sort((a, b) => (this.metodo[b[1]] || 0) - (this.metodo[a[1]] || 0));
    let negativa = null;
    for (const [tipo, pet, leer] of orden) {
      const r = await this.elm.pedir(pet, this.op(c, 350)).catch(vacio);
      const ok = r.find((m) => m.bytes[0] === num(pet.slice(0, 2)) + 0x40);
      if (ok) { this.metodo[pet] = (this.metodo[pet] || 0) + 1; return { tipo, codigos: leer(ok.bytes), incompleto: !ok.completa }; }
      const no = r.find((m) => m.bytes[0] === 0x7f);
      if (no) negativa = NRC[no.bytes[2]] || `código ${hex(no.bytes[2])}`;
      // Servicio no soportado: no tiene caso probar sus variantes.
      if (!r.length && tipo === 'uds' && pet !== '19028F') continue;
    }
    // Las computadoras de emisiones (motor, transmisión) siempre contestan por OBD2 aunque no acepten lo demás.
    if (/^7E[0-7]$|^18DA(10|18|1E)F1$/.test(c.cab)) {
      const lee = async (s) => { const m = (await this.elm.pedir([s], this.op(c, 350)).catch(vacio)).find((x) => x.bytes[0] === s + 0x40); return m && deCorto(m.bytes); };
      const g = await lee(3), p = await lee(7);
      if (g || p) return { tipo: 'obd', codigos: [...(g || []), ...(p || []).filter((x) => !g?.some((y) => y.codigo === x.codigo)).map((x) => ({ ...x, pendiente: true, confirmado: false }))] };
    }
    return { tipo: null, codigos: [], error: negativa || 'no contestó la lectura de códigos' };
  }

  /** GM (A9 81): contesta en cuadros sueltos por la dirección 5xx. */
  async codigosGm(c) {
    const rx = hex(num(c.cab) + 0x300, 3);
    const r = await this.elm.pedirSuelto([0xa9, 0x81, 0x12], c.cab, rx, c.red).catch(vacio);
    if (!r.length) return null;
    return { tipo: 'gm', codigos: deGm(tramas(r, 11)) };
  }

  /** Borra los códigos de un módulo. Devuelve { ok, motivo }. */
  async borrar(c) {
    let motivo = 'no contestó';
    for (const p of c.tipo === 'clase2' ? ['14'] : c.tipo === 'kwp' || c.tipo === 'corto' ? ['14FF00', '14FFFF', '14FFFFFF'] : c.tipo === 'gm' || c.tipo === 'obd' ? ['04'] : ['14FFFFFF', '14FF00']) {
      const r = await this.elm.pedir(p, { ...this.op(c, 1000), permisoBorrar: true }).catch(vacio);
      if (r.some((m) => m.bytes[0] === num(p.slice(0, 2)) + 0x40)) return { ok: true };
      const no = r.find((m) => m.bytes[0] === 0x7f);
      if (no) motivo = NRC[no.bytes[2]] || 'rechazado';
      // Módulo de seguridad (FCA 2018+, VAG con SFD…): insistir no sirve.
      if (no?.bytes[2] === 0x33) return { ok: false, motivo: 'el carro lo tiene protegido', protegido: true };
    }
    return { ok: false, motivo };
  }

  /** Placa de datos del módulo: números de parte, versiones, serie. */
  async identidad(c) {
    const DIDS = [['F190', 'VIN guardado'], ['F187', 'Número de parte'], ['F191', 'Número de hardware'], ['F188', 'Número de software'], ['F189', 'Versión de software'], ['F195', 'Versión de software del proveedor'], ['F197', 'Nombre del sistema'], ['F18A', 'Fabricante'], ['F18B', 'Fecha de fabricación'], ['F18C', 'Número de serie'], ['F1A2', 'Versión ASAM'], ['F17C', 'Identificador FAZIT'], ['F113', 'Parte del conjunto'], ['F111', 'Parte de la tarjeta'], ['F124', 'Calibración'], ['F132', 'Número de parte (FCA)']];
    const r = [];
    if (c.bits === 0) return this.#identidadClase2(c);
    if (this.m.gm && c.bits !== 29) { const g = await this.#identidadGm(c); if (g.length) return g; }
    let fallos = 0;
    for (const [did, nombre] of DIDS) {
      const m = (await this.elm.pedir('22' + did, this.op(c)).catch(vacio)).find((x) => x.bytes[0] === 0x62);
      if (!m) { if (++fallos > 5 && !r.length) break; continue; }
      const b = m.bytes.slice(3), txt = aTexto(b);
      const fecha = did === 'F18B' && b.length >= 3 && txt.length < 3 ? aHex(b.slice(0, 4)).replace(/^20(\d\d)(\d\d)(\d\d).*/, '$3/$2/20$1').replace(/^([0-3]\d)(\d\d)(\d\d)\d*$/, '$3/$2/20$1') : null;
      r.push({ nombre, valor: fecha || (txt.length >= b.length * 0.6 ? txt : aHex(b)), did });
    }
    if (!r.length) for (const [id, nombre] of [['90', 'VIN guardado'], ['87', 'Número de parte'], ['91', 'Número de hardware'], ['94', 'Número de software'], ['9B', 'Identificación'], ['80', 'Identificación'], ['C1', 'Número de software'], ['CB', 'Número de parte'], ['B4', 'Serie']]) {
      const m = (await this.elm.pedir('1A' + id, this.op(c)).catch(vacio)).find((x) => x.bytes[0] === 0x5a);
      if (m) { const b = m.bytes.slice(2), txt = aTexto(b); r.push({ nombre, valor: txt.length >= b.length * 0.6 ? txt : aHex(b), did: id }); }
    }
    return r;
  }

  /** GMLAN: servicio 1A. Los números de parte de GM vienen como un número de 4 bytes. */
  async #identidadGm(c) {
    const r = [];
    for (const [id, nombre, forma] of [['90', 'VIN guardado'], ['CB', 'Número de parte', 'num'], ['CC', 'Número de parte base', 'num'], ['C1', 'Número de calibración', 'num'], ['C0', 'Programa de arranque', 'num'], ['99', 'Fecha de programación', 'fecha'], ['B4', 'Número de serie'], ['97', 'Sistema'], ['92', 'Proveedor']]) {
      const m = (await this.elm.pedir('1A' + id, this.op(c)).catch(vacio)).find((x) => x.bytes[0] === 0x5a);
      if (!m) { if (!r.length && id === 'C1') break; continue; }
      const b = m.bytes.slice(2), txt = aTexto(b);
      let valor = txt;
      if (forma === 'num') valor = b.length === 4 && b.some(Boolean) ? String(b.reduce((a, x) => a * 256 + x, 0)) : '';
      if (forma === 'fecha') valor = b.length >= 4 && b[0] >= 0x19 ? `${hex(b[3])}/${hex(b[2])}/${hex(b[0])}${hex(b[1])}` : '';
      if (valor) r.push({ nombre, valor, did: id });
    }
    return r;
  }
  /** Clase 2: modo 3C, un bloque por número. */
  async #identidadClase2(c) {
    const r = [], bloque = async (n) => (await this.elm.pedir([0x3c, n], { cab: c.cab, rx: c.rx, ms: 200 }).catch(vacio)).find((x) => x.bytes[0] === 0x7c && x.bytes[1] === n)?.bytes.slice(2);
    let vin = '';
    for (const n of [1, 2, 3]) { const b = await bloque(n); if (!b) break; vin += aTexto(b); }
    if (/^[A-HJ-NPR-Z0-9]{17}$/.test(vin)) r.push({ nombre: 'VIN guardado', valor: vin, did: '90' });
    // Los demás bloques solo significan lo mismo en la computadora del motor.
    if (c.rx === '10') for (const [n, nombre] of [[0x0a, 'Sistema operativo'], [0x0b, 'Calibración del motor'], [0x0d, 'Calibración de la transmisión'], [0x04, 'Hardware']]) { const b = await bloque(n); if (b?.length === 4 && b.some(Boolean)) r.push({ nombre, valor: String(b.reduce((a, x) => a * 256 + x, 0)), did: hex(n) }); }
    return r;
  }
}
