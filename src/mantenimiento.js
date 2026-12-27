// El turno de noche de los droides del Taller 2: con la oficina cerrada, cada uno cuida su zona. Es de ambiente: solo pasa mientras la
// oficina se está viendo, no toca nada de verdad ni gasta tokens. Aquí van las zonas, qué se repara en cada una y cómo se escoge lo
// siguiente. Funciones puras, con pruebas; la página los mueve y dibuja las herramientas.
//
// Cada tarea: en = casilla donde se para (con medidas de antes; negativas = ala oeste) · mira = hacia dónde · blanco = lo que repara
// [x, y del centro, ancho, alto] · hace = con qué herramienta · cuarto · que = lo que está haciendo · dice = lo que dice al empezar.
//   hace: luz (cambia un foco) · soldar · escanear · limpiar · sacudir · enchufar · ajustar (llave y engrane)
const T = (en, mira, blanco, hace, cuarto, que, dice) => ({ en, mira, blanco, hace, cuarto, que, dice });

export const ZONAS = {
  maquinas: { nombre: 'Servidores y Cómputo', tareas: [
    T([-21, 68], 'arriba', [-331, 1056, 36, 34], 'ajustar', 'Servidores', 'Apretando los racks', 'Un tornillo flojo. Inaceptable'),
    T([-16, 68], 'arriba', [-250, 1056, 36, 34], 'escanear', 'Servidores', 'Revisando los racks', 'Revisión de rutina'),
    T([-21, 71], 'arriba', [-330, 1112, 40, 18], 'limpiar', 'Servidores', 'Limpiando los servidores de agentes', 'Aquí hay polvo de agente'),
    T([-15, 70], 'der', [-217, 1122, 12, 14], 'ajustar', 'Servidores', 'Destrabando un ventilador', 'Este ventilador hace ruido'),
    T([-15, 73], 'der', [-217, 1172, 12, 14], 'limpiar', 'Servidores', 'Limpiando los ventiladores', 'Pelusa. Siempre es pelusa'),
    T([-20, 73], 'izq', [-342, 1158, 16, 34], 'soldar', 'Servidores', 'Soldando un cable suelto', 'No parpadeen'),
    T([-16, 77], 'arriba', [-249, 1214, 34, 26], 'enchufar', 'Cómputo', 'Probando las tarjetas de cómputo', 'Probando las tarjetas'),
    T([-19, 81], 'arriba', [-296, 1262, 26, 30], 'escanear', 'Cómputo', 'Midiendo la computadora dorada', 'Está a −273 grados. No la toquen'),
    T([-21, 81], 'arriba', [-327, 1278, 12, 24], 'ajustar', 'Cómputo', 'Calibrando los tubos', 'Calibrando'),
    T([-20, 77], 'arriba', [-318, 1210, 52, 26], 'limpiar', 'Cómputo', 'Limpiando la pantalla grande', 'Todo en calma. Por ahora'),
    T([-20, 82], 'abajo', [-300, 1342, 30, 12], 'soldar', 'Cómputo', 'Reparando una tarjeta en la mesa', 'Una resistencia quemada'),
    T([-17, 83], 'der', [-240, 1364, 20, 34], 'escanear', 'Cómputo', 'Revisando el almacenamiento', 'Contando discos'),
  ] },
  arriba: { nombre: 'De la Oficina Calleros a la Biblioteca', tareas: [
    T([3, 3], 'arriba', [39, 38, 34, 10], 'sacudir', 'Biblioteca', 'Sacudiendo los libros', '¡Cielos, cuánto polvo!'),
    T([8, 3], 'arriba', [136, 38, 34, 10], 'sacudir', 'Biblioteca', 'Acomodando los libros por idioma', 'Los ordeno en seis millones de idiomas'),
    T([17, 3], 'izq', [257, 40, 16, 12], 'limpiar', 'Escritorio', 'Limpiando los monitores', 'Alguien dejó huellas aquí'),
    T([14, 6], 'izq', [209, 87, 16, 12], 'limpiar', 'Escritorio', 'Limpiando los escritorios', 'Migajas en el teclado. ¡Qué horror!'),
    T([29, 5], 'der', [488, 72, 12, 30], 'escanear', 'Internet', 'Revisando la conexión', 'La conexión está estable, creo'),
    T([9, 11], 'arriba', [150, 166, 8, 8], 'luz', 'Pasillo', 'Cambiando un foco del pasillo', 'Este foco parpadea. ¡Estamos perdidos!'),
    T([23, 11], 'arriba', [380, 166, 8, 8], 'luz', 'Pasillo', 'Cambiando un foco del pasillo', '¿Quién sube la escalera? Yo, claro'),
    T([3, 18], 'der', [80, 306, 26, 12], 'limpiar', 'Sala de Juntas', 'Puliendo la mesa de juntas', 'La junta es a las seis. ¡A pulir!'),
    T([11, 15], 'arriba', [192, 229, 8, 8], 'luz', 'Sala de Juntas', 'Cambiando el foco de la sala', 'Sin luz no hay junta'),
    T([25, 16], 'arriba', [408, 246, 12, 20], 'ajustar', 'Descanso', 'Arreglando la cafetera', 'El café debe estar listo a las seis'),
    T([28, 16], 'der', [472, 240, 12, 20], 'soldar', 'Descanso', 'Reparando la maquinita morada', 'Se comió una moneda. Otra vez'),
    T([24, 15], 'arriba', [394, 229, 8, 8], 'luz', 'Descanso', 'Cambiando el foco de Descanso', 'Shh… hay sesiones dormidas'),
    T([11, 29], 'der', [200, 455, 12, 18], 'sacudir', 'Oficina Calleros', 'Sacudiendo los trofeos', 'El trofeo del señor Calleros'),
    T([11, 27], 'arriba', [198, 421, 8, 8], 'luz', 'Oficina Calleros', 'Cambiando el foco de la oficina', 'Con permiso, señor Calleros'),
    T([21, 31], 'der', [384, 500, 34, 24], 'escanear', 'Cerebro Delta', 'Cuidando el sueño del Cerebro', 'Sueña con datos eléctricos'),
  ] },
  terrazas: { nombre: 'Terrazas, Centro de Pensado y Almacén', tareas: [
    T([9, 53], 'izq', [138, 858, 12, 40], 'luz', 'Oficina Terrazas', 'Cambiando un foco del árbol', 'Ámbar fu-fundido. Yo lo cambio'),
    T([4, 56], 'arriba', [74, 868, 60, 16], 'limpiar', 'Oficina Terrazas', 'Puliendo el coche', 'Queda como nu-nuevo'),
    T([5, 57], 'der', [104, 922, 22, 26], 'escanear', 'Oficina Terrazas', 'Midiendo las botellas de nitro', 'Presión co-correcta'),
    T([5, 49], 'izq', [52, 780, 26, 16], 'ajustar', 'Oficina Terrazas', 'Ajustando el motor', 'Una tu-tuerca floja'),
    T([9, 46], 'izq', [133, 726, 16, 12], 'limpiar', 'Oficina Terrazas', 'Limpiando las pantallas', 'Polvo no, gracias'),
    T([24, 56], 'arriba', [391, 850, 22, 26], 'luz', 'Centro de Pensado', 'Cambiando el foco de las ideas', 'Se acabaron las i-ideas. Va otro foco'),
    T([27, 53], 'arriba', [443, 837, 8, 8], 'luz', 'Centro de Pensado', 'Cambiando un foco de la pared', 'Este foco chi-chirría'),
    T([25, 55], 'der', [436, 882, 22, 12], 'limpiar', 'Centro de Pensado', 'Limpiando el escritorio', 'Notas a-acomodadas'),
    T([29, 54], 'arriba', [472, 842, 38, 28], 'escanear', 'Almacén', 'Contando las cajas', 'Cuarenta y u-una, cuarenta y dos…'),
    T([29, 56], 'der', [488, 906, 12, 16], 'ajustar', 'Almacén', 'Asegurando las cajas', 'Esta caja se mu-mueve'),
  ] },
  video: { nombre: 'Edición de Video y Higgsfield', tareas: [
    T([72, 69], 'izq', [1136, 1094, 28, 12], 'limpiar', 'Edición de Video', 'Limpiando las pantallas', 'Brrr. Huellas de dedos'),
    T([73, 69], 'der', [1200, 1094, 28, 12], 'enchufar', 'Edición de Video', 'Respaldando los videos', 'Bip. Respaldo en curso'),
    T([71, 73], 'der', [1194, 1170, 60, 34], 'escanear', 'Edición de Video', 'Calibrando los colores de la tele', 'Más rojo. Siempre más rojo'),
    T([71, 65], 'arriba', [1153, 1012, 60, 30], 'limpiar', 'Edición de Video', 'Puliendo la pantalla grande', 'Brrr-bop. Se ve mi reflejo'),
    T([69, 78], 'arriba', [1112, 1226, 12, 30], 'soldar', 'Higgsfield', 'Soldando la torre que genera', 'Chispas. Me gustan las chispas'),
    T([72, 80], 'izq', [1136, 1286, 28, 12], 'ajustar', 'Higgsfield', 'Ajustando los brazos de las pantallas', 'Bip. Torcida dos grados'),
    T([70, 84], 'der', [1190, 1346, 60, 30], 'escanear', 'Higgsfield', 'Revisando la tele de Higgsfield', 'Buscando pixeles muertos'),
  ] },
  render: { nombre: 'Renderizado, Diseño y el Lounge', tareas: [
    T([72, 98], 'arriba', [1168, 1553, 24, 24], 'enchufar', 'Renderizado', 'Revisando la granja de render', '¡Bip-biup! Temperatura normal'),
    T([73, 94], 'der', [1206, 1482, 40, 26], 'limpiar', 'Renderizado', 'Limpiando la pantalla de render', '¡Biup! Quedó brillante'),
    T([69, 92], 'arriba', [1112, 1461, 8, 8], 'luz', 'Renderizado', 'Cambiando el foco de Renderizado', '¡Wuuu! Foco nuevo'),
    T([61, 82], 'arriba', [983, 1292, 36, 10], 'ajustar', 'Diseño', 'Cargando tinta en la impresora', 'Falta azul. ¡Bip!'),
    T([59, 83], 'izq', [913, 1308, 46, 26], 'escanear', 'Diseño', 'Calibrando la tele de diseño', 'Bip… bip… calibrando'),
    T([58, 78], 'arriba', [912, 1232, 24, 12], 'limpiar', 'Diseño', 'Limpiando las tabletas de dibujo', '¡Biup-biup!'),
    T([58, 69], 'arriba', [952, 1090, 36, 18], 'ajustar', 'Lounge', 'Apretando el futbolito', 'El portero estaba flojo'),
    T([61, 65], 'arriba', [971, 1022, 14, 14], 'ajustar', 'Lounge', 'Limpiando la cafetera del lounge', '¡Bip! Descalcificando'),
  ] },
  tres: { nombre: 'Diseño 3D', tareas: [
    T([48, 67], 'arriba', [781, 1040, 20, 18], 'ajustar', 'Diseño 3D', 'Nivelando la impresora 3D', '¡Wah wah! Está chueca'),
    T([50, 67], 'arriba', [813, 1040, 20, 18], 'limpiar', 'Diseño 3D', 'Limpiando la boquilla', '¡Bah! Plástico pegado'),
    T([52, 67], 'arriba', [840, 1040, 16, 20], 'escanear', 'Diseño 3D', 'Midiendo la resina', '¡Wah! Huele raro'),
    T([50, 71], 'der', [838, 1126, 34, 14], 'limpiar', 'Diseño 3D', 'Limpiando las piezas terminadas', '¡Wah-wah! No se toca'),
    T([49, 72], 'arriba', [769, 1122, 48, 28], 'soldar', 'Diseño 3D', 'Reparando la pantalla de 3D', '¡Bah bop! ¡Chispas!'),
    T([49, 74], 'izq', [777, 1176, 12, 24], 'enchufar', 'Diseño 3D', 'Limpiando la memoria de la compu', '¡Wah wah waah!'),
    T([53, 74], 'izq', [841, 1176, 12, 24], 'soldar', 'Diseño 3D', 'Cambiando un ventilador', '¡Wah! Otro ventilador'),
  ] },
};
export const ZONA_DE = { bb9e: 'maquinas', k2so: 'maquinas', c3po: 'arriba', deo: 'terrazas', bb9f: 'video', r3a2: 'render', chopper: 'tres' };
export const AL_ACABAR = {
  bb9e: ['Bip. Reparado', 'Brrr. Orden restaurado'], k2so: ['Reparado. De nada', 'Hay 97 % de que aguante la noche'], c3po: ['¡Impecable, si me permiten!', 'Qué alivio, ya quedó'],
  deo: ['Li-listo', 'Ya no re-rechina'], bb9f: ['Bip-bop. Listo', 'Brrr. Perfecto'], r3a2: ['¡Biup-bip!', '¡Wuuu! Listo'], chopper: ['¡Wah! Ya quedó', '¡Bah bop! Listo'],
};
export const AL_DESPERTAR = {                                             // cuando suena la alarma en su cuarto
  bb9e: ['¡Bip! Alerta', '¡Brrr! En posición'], k2so: ['Alguien llegó. Disimulen', 'Yo ya estaba despierto'], c3po: ['¡Cielos! ¡Rápido, a trabajar!', '¡Estamos perdidos! Ah, no, es el turno'],
  deo: ['¿Ya e-es hora?', 'Ho-hola. Ya voy'], bb9f: ['¡Brrr! ¡Presente!', '¡Bip-bop! Listo'], r3a2: ['¡Biup-biup! ¡Vamos!', '¡Wuuu!'], chopper: ['¡Wah! ¿Otra vez?', '¡Bah! Cinco minutos más'],
};
export const zonaDe = (droide) => ZONAS[ZONA_DE[droide]] || null;

/* Lo siguiente que le toca: algo de su zona que no esté haciendo otro, que no acabe de hacer y donde no estorbe a nadie */
export function escogerTarea(droide, { ocupadas = new Set(), antes = [], libre = () => true } = {}, azar = Math.random) {
  const zona = zonaDe(droide); if (!zona) return null;
  const hay = zona.tareas.filter((t) => !ocupadas.has(t) && libre(t)), nuevas = hay.filter((t) => !antes.includes(t)), de = nuevas.length ? nuevas : hay;
  return de.length ? de[Math.floor(azar() * de.length) % de.length] : null;
}
