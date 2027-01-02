# Oficina · Monitoreo (pixel art)

La oficina de siempre (misma planta, mismos monitos, mismas viñetas), copiada de
`KALLEROS/oficina-cloud-monitoreo`, con dos reglas nuevas sobre quién aparece:

- **Supervisores (★)**: los eliges tú en `config/oficina.json`. Nunca se van. Si su sesión no reporta, se quedan dormidos esperando instrucciones (los de la tableta, en la Oficina Terrazas).
- **Visitantes**: cualquier otra sesión. Entran caminando cuando la usas, van al cuarto que toca según lo que hacen y pasan a Descanso cuando paran. A las **24 horas sin actividad** salen de la oficina. En sus últimas 3 horas el gafete dice “se va en X h”.
- **Sacarlas a mano**: la ficha de cada sesión trae abajo «Sacar de la oficina» (para las que ya se borraron en Claude y siguen esperando). Se va con sus agentes y regresa sola cuando la sesión da un aviso nuevo; en «Vista» se ven las que están fuera. Se guarda en cada aparato (`oficina.retiradas`; reglas en `src/reglas.js`): la página no tiene la llave del relevo, así que no puede borrarlas de ahí.

Solo muestra; no edita nada.

## Dónde verla

| | Enlace | Qué muestra |
|---|---|---|
| **Bodega, en Claude** (Artifact; no hace falta abrirla) | https://claude.ai/artifact/KbxrcsXckzZSE5F65iZwCE | Todas tus sesiones de Claude Code (compu, tableta, teléfono, nube), leídas con tu propia cuenta. Privada: solo tú la abres. |
| **Página web / app** (la que se usa) | https://daniterrazas01-source.github.io/Office-mind-ui/ | Lo que publican la laptop de Calleros y la tableta, igual que la oficina anterior. Se instala como app: en Chrome, menú ⋮ → *Instalar app* (iPhone: Compartir → *Agregar a inicio*). |
| **En la compu** | `iniciar_oficina.bat`, o `node collector/recolector.mjs --servir` y abrir `http://localhost:8765/oficina.html` | Las sesiones de Claude Code de esa computadora. |

Datos de ejemplo: agrega `?demo` (o `#demo`) al final de la dirección. Pruebas: `npm test` (solo necesita Node 18 o más nuevo) y `npm run revisar`, la revisión completa (ver «Revisar antes de publicar»).

Para volver a publicar: la página web sale de la rama `gh-pages`; el Artifact se arma con `node tools/armar_artefacto.mjs`.

**Es una sola oficina vista en dos lugares.** Los dos salen de este código, así que todo cambio se publica en los dos en la misma vuelta: primero `git fetch` y partir de lo último de `gh-pages`, luego subir la página y volver a armar el Artifact. Nunca se cambia solo uno. El Artifact no se borra: ahí vive la base con los monitos, sus noticias y su memoria.

## Elegir supervisores

En el Artifact se eligen desde la página: toca un monito y pica **★ Hacer supervisor**. Queda guardado para todos tus aparatos.

En la página web y en la compu, cada supervisor de `config/oficina.json` se amarra a sus sesiones con una de estas llaves:

| Llave | Ejemplo | Agarra |
|---|---|---|
| `id` | `"calleros"` | la sesión que reporta exactamente ese id |
| `proyecto` | `"dragtrim"` | cualquier sesión abierta en una carpeta con ese nombre |
| `titulo` | `"dragtree"` | sesiones cuyo nombre o título contiene ese texto |

Un supervisor es un solo monito: si tiene varias sesiones, muestra la más reciente y las demás no salen como visitantes. `modelo`, `dispositivo` y `persona` dicen cómo se ve mientras no tiene sesión (`"dispositivo": "tableta-android"` lo deja en la Oficina Terrazas).

`venceHoras` (24) y `avisoHoras` (3) cambian el plazo de los visitantes.

## Monitos con tarea programada (◆)

Son permanentes, como los supervisores, pero trabajan solos: cada uno es una tarea programada de Claude que corre cuando le toca, deja su resumen en la base del Artifact y aquí se lee. Viven en un cuarto, salen a trabajar, y avisan con una viñeta cuando traen resumen nuevo. Al tocarlos sale el resumen y los anteriores. En el Artifact se leen de su base; en la página web, del archivo público `monitos.json` de la rama `datos`, que la misma tarea actualiza con `publicar.py`.

El primero es **Nitro**: noticias de arrancones. El segundo es **Pole**: noticias de Fórmula 1 (resultados, calendario, cambios en los equipos), y los dos dan **una ronda al día**: salen a las 3:48 y 3:50 p.m. para que todo se actualice junto a las 4:00 p.m. (hora de Chihuahua). Los dos viven en la Oficina Terrazas y sus noticias se turnan en la pantalla.

Entre tarea y tarea no se quedan quietos: cada pocos minutos cambian de plan. A veces hacen algo por su cuenta (el campo `rutina` de su ficha: lista de `{ area, actividad }`), a veces se quedan en su lugar y a veces se van a Descanso, donde también se pasean. Eso es ambiente; la tarea de verdad es la programada.

### Horario de la oficina

La oficina abre de 6:00 a.m. a 7:30 p.m. (hora del aparato que la ve) y se cambia con el botón **Horario**. En el Artifact se guarda en la base (`oficina/horario`, `{ abre, cierra }`) y lo ven todos; en la página web se guarda en el aparato. **Abierta:** los jefes mandan a sus agentes y cada quien hace lo suyo. **Cerrada:** descansan, se pasean o acomodan cosas (`noche` de cada equipo en `EQUIPOS`), y la oficina se ve de noche: se oscurece y se aclara poco a poco (ver «La luz»). Lo que una sesión o una tarea programada hace de verdad se muestra siempre, a la hora que sea. «Ver cómo se ve de noche» la oscurece 20 segundos para probar. **Gafete corto de noche:** con la oficina cerrada, quien no está trabajando de verdad lleva solo su nombre (sin el modelo ni el renglón de abajo con el esfuerzo o el aparato), para que no se amontonen cuando descansan juntos; quien sí trabaja conserva el gafete completo, y al abrir la oficina todos vuelven a tenerlo.

### Cuarto de Agentes

Debajo de la Ampliación hay un pasillo más (el 5) y tres cuartos. El de la izquierda es el **Cuarto de Agentes** (`agentes`, piso `g`): solo entran los monitos con tarea o agentes (`rol: programado`); si una sesión dice ese cuarto, va a Descanso. Tiene cuatro camas, una por agente y con su color (la azul del Vigía, con buró, junto a la entrada; al fondo la roja de Nitro, la verde de Pole y la amarilla del Ayudante), las dos lavadoras de memoria, tapete con mesita y pufs, y un sillón de cuatro de lado contra la pared derecha, debajo de las lavadoras (`cuartoDeAgentes()`). Las camas son para quien va a dormir (actividad «Durmiendo»): cada quien en la suya (`de` en `LUGARES`), un agente nuevo en la que esté libre y, si se llenan, en el sillón. Cada agente se va ahí **dos veces al día**, 25 minutos, a media mañana y a media tarde (a horas un poco distintas para cada uno, `descansoDeAgente()`); mientras tanto su jefe no lo llama, salvo que su sesión lo necesite de verdad. **Reglas de la noche** (fuera de horario): el periférico se apaga: la banda se detiene, no sale ningún envío solo (se quedan en su buzón; «▶ Ver el viaje» sí lo muestra si lo pides) y nadie viaja por él, salvo quien trabaja de verdad. Además, los agentes no hacen ninguna tarea; duermen, descansan en su cuarto o en Descanso, donde se pasean (`NOCHE_AGENTES`). **De 12 a 5 de la mañana se duermen todos**, cada quien en su cama (`HORA_DE_DORMIR`), salvo quien tenga trabajo de verdad. Los jefes no le dan instrucciones a nadie. Solo trabaja el agente que la sesión de su jefe esté usando de verdad: primero su agente principal (`principal: true` en su ficha; hoy Nitro para DragTree y el Ayudante para Calleros) y los demás siguen descansando. Las tareas programadas de verdad (Pole 3:48, Nitro 3:50 y el mensajero 4:00 p.m.) caen dentro del horario. **Lavadoras de memoria.** En el Cuarto de Agentes hay dos (`lavadora()`, diseño propio: cuerpo de metal, ventanita redonda, pantallita y tanque de burbujas). Quien se baña se mete: deja de verse, gira dentro de la ventanita con su color y el tanque burbujea; al salir trae brillitos y burbujas un rato (`limpioHasta`). Se usan en dos casos:
- **De ambiente:** los primeros 6 minutos de cada uno de los dos descansos del día («Lavándome la memoria», luego «¡Memoria limpia!» y «En mi descanso»).
- **De verdad:** el paso 4B «Baño de memoria» de la tarea de Nitro y de Pole. Cada ronda ya empieza sin contexto (sesión nueva); lo que se arrastra de un día a otro son sus notas de memoria, que leen al empezar. En el baño las recortan («Ya lo conté»: últimos 7 días, máximo 15; «Pendientes»: lo abierto, máximo 8; «Fuentes»: máximo 6; «Instrucciones del jefe» no se toca) y anotan en su ficha `bano: { cuando, quite, quedan }`, que sale en la ficha del monito («Último baño de memoria»). Mientras su aviso diga `area: "agentes"` y «Lavándome la memoria», el monito está en la lavadora.

Un encargo de verdad de su jefe le gana al baño de ambiente. El cuarto de en medio es el Taller 1 (abajo) y el de la derecha sigue libre.

### DragTree: supervisor con su sesión de la computadora de Terrazas

El supervisor **DragTree** está ligado a una sola sesión de la computadora de Terrazas. No usa carpeta propia: la sesión toma el puesto con `oficina_aviso.py --monito DragTree` (`privado` al final para no decir qué hace) y desde ahí avisa con el id fijo `ses-dragtree`. Solo una sesión lo tiene; si otra lo pide, se lo queda. Lo conserva al reabrirla o al limpiarla con `/clear`. Sigue siendo el jefe de Nitro y Pole. Las sesiones de la nube del repositorio `dragtrim` ya no lo mueven: salen como visitantes.

### Calleros: supervisor con su sesión de la laptop

El supervisor **Calleros** tiene su propia sesión de Claude Code, que solo vive en la laptop (carpeta `CALLEROS`, id fijo `ses-calleros` en `config/oficina.json`). Esa carpeta apaga Remote Control (`disableRemoteControl` en su `.claude/settings.json`), para que no se abra desde el teléfono ni la tableta. Su `.claude/oficina.json` le da nombre e id fijos y la marca como privada: el aviso solo manda en qué cuarto anda y con qué modelo, nunca título, carpeta, archivos ni lo que hace. La prepara `laptop/instalar_calleros.py`.

El monito vive en la **Oficina Calleros**, con o sin sesión abierta. **Supervisa a todas las sesiones que trabajan en el Área de Dibujo y Diseño** (video, diseño, Higgsfield, renderizado y 3D), sin importar si están en una laptop, en la tableta o en la nube: si hay alguna y él no está ocupado, se sienta en la Sala de Juntas frente a la tele, que muestra solo esas (`trabajaEnDiseno()`, `enLaptopTrabajando()`, `organizarEquipos()`, `enLaTele()`). Las de la laptop que hacen otra cosa ya no le tocan.

**Hasta cuatro a la vez.** Si trabajan más, Calleros manda llamar a su **Ayudante** (casco amarillo y tablilla), que entra por la puerta y ve a las demás. No tiene oficina ni estrella: su lugar es el **banco alto de la barra de café** del lounge de diseño (`silla: 'barra'`, solo se sienta él). Desde ahí vigila el piso: cada rato voltea hacia una de las que le tocan y anota, sin pararse junto a nadie (`siguienteParada()`, `mirarA()`, `hacerRonda()`; el reparto está en `src/supervision.js`). La tele de la Sala de Juntas muestra solo las cuatro de Calleros. Cuando vuelven a ser cuatro o menos, el Ayudante se queda dos minutos por si alguien solo hizo una pausa, y se va. Es un monito de ambiente: no abre ninguna sesión ni gasta uso.

**De noche** (con la oficina cerrada) Calleros descansa en su oficina y no supervisa: el Ayudante cuida a **todas** las sesiones de Dibujo y Diseño, aunque sea una. Después de haberlas visto a todas, luego cada 10 minutos y cuando alguien deja de trabajar, se levanta y va por el periférico a pasarle el informe, y regresa a su banco (`tocaInforme()`, `darInforme()`): quién sigue, en qué anda y quién ya descansa. Los últimos informes salen en la ficha de los dos; se guardan solo mientras la página está abierta y se borran al abrir la oficina: cada noche empieza en blanco (`TURNO`). Al abrir la oficina regresa la regla de cuatro.

**El Vigía** (audífonos azules) también trabaja de noche: son los ojos de Calleros en la tele. Si hay alguien de diseño trabajando, prende la tele de la Sala de Juntas y se sienta a supervisar desde ahí («Supervisando 3 sesiones», «Revisando que todo vaya bien», `SUPERVISA`); lo mismo sale en una **pantallita en el escritorio de Calleros** (`pantallitaVigia()`), que se asoma unos segundos cada 4 minutos y cuando el Vigía le avisa que alguien empezó o dejó de trabajar (`ponerVigia()`, `seAsoma()`). Cada 12 minutos sale un minuto por un café: mientras, la pantallita se queda sin señal. Tampoco abre sesiones ni gasta uso.

**Los dos hacen el turno completo**: entran al cerrar la oficina y se van cuando abre. Si nadie de diseño está trabajando (pasados dos minutos y entregado el último informe) se van a descansar al **Cuarto de Agentes**, como los demás agentes: duermen, platican o se sientan un rato (`descansoLibre()`, `yaPuedenDescansar()`); de 12 a 5, los dos dormidos. En cuanto alguien empieza, Calleros los llama («¡Ayudante, Vigía! A trabajar»), contestan y se van a su lugar por el periférico. Sus agentes salen como «Agente · Ayudando a Calleros».

Una sesión borrada que siga saliendo se esconde poniendo su id en `ocultas` (`config/oficina.json`).

### DelTrack: el coordinador de un proyecto y sus hilos

**DelTrack** es un supervisor (★, nunca se va) que representa al coordinador del proyecto DelTrack. No tiene sesión que avise: lo que hace sale de sus **hilos** y del reloj, así que no gasta tokens. Con hilos trabajando coordina desde la Oficina Terrazas y va diciendo en qué anda cada uno; sin hilos la frecuenta (seis de cada diez ratos) y el resto pasea por el Centro de Pensado, el Escritorio, la Sala de Juntas o Descanso. No vive ahí: el de casa es DragTree.

Cada hilo que está trabajando es un droide del Taller 2 (ver «Taller 2: los droides agentes»); en su ficha, su encargo es la tarea del hilo y su jefe es DelTrack. También cuenta una sesión suelta cuyo nombre empiece con «DelTrack» (`esDeDelTrack()`), como las de la laptop, aunque corra en la carpeta de Drag Tree. El aviso (`relevo/oficina_aviso.py`) lo marca con `proyecto: "DelTrack"` cuando le llega un mensaje del proyecto o cuando el hilo lo dice con `--tema … --proyecto DelTrack`. Los de Drag Tree siguen siendo de DragTree. Para otro proyecto: su nombre en `CON_JEFE` (el aviso) y un supervisor con `"hilos"` en `config/oficina.json`. Las reglas están en `src/deltrack.js`.

### Follow: seguir a un monito

**Su equipo, en organigrama.** Al tocar un monito, su ficha trae arriba a su jefe (si tiene), en medio a él y abajo a los que trabajan para él: los agentes que está usando, sus ayudantes y, si supervisa, sus sesiones con los suyos (`src/organigrama.js`, `jefeDe()`, `pintarEquipo()`). Cada tarjeta lleva su retrato vivo y lo que hace, y abre la ficha de ese monito. Se rearma solo conforme entran y salen.

**Al abrir la oficina y al regresar a ella, cada quien sale ya en su lugar** (`ACOMODA`, `todosASuLugar()`): hasta que llega el primer aviso fresco de las sesiones nadie entra caminando desde la puerta, y quien iba en camino cuando se escondió la página ya llegó. Si el primer aviso falla se vuelve a pedir a los 3 segundos; sin señal se quedan las sesiones que ya se conocían y, a los tres minutos, el letrero dice «SIN SEÑAL». La pantalla de diseño solo se prende por quien ya está en su lugar, y en la tele de la Sala de Juntas quien va caminando sale «EN CAMINO».

El botón **«◎ Follow»** (el primero de arriba) abre la lista de todos los que están en la oficina (sesiones, agentes, ayudantes y el droide); al elegir uno, la vista lo sigue sola por toda la oficina: sus caminatas, sus viajes por el periférico y sus cambios de cuarto (`seguir()`, `camara()`). También se puede desde la ficha de cualquier monito, agente o del droide («◎ Follow: seguir a …»). Mientras lo sigue: un aro verde bajo sus pies y arriba un aviso «◎ Siguiendo a … · el cuarto donde está», con «Ficha» y «✕ Dejar». Deja de seguirlo con «✕ Dejar», si mueves la vista con un dedo o la rueda, o si el monito se va; pellizcar para acercar sí se puede sin perderlo.

### Agentes que ayudan a una sesión o a un monito

Si una sesión o un monito está usando un agente (subagente), el agente sale como su propio monito, «**Agente**», con «**Ayudando a …**» en el gafete, la burbuja con lo que hace y un **hilo punteado** que lo une a quien ayuda (`ayudantesDe()`, `hilosAyuda()`). **Cada agente se va al lugar de su propio trabajo, no al de su jefe** (`areaDeAgente()`): el que renderiza a Renderizado, el que genera con IA a Higgsfield, el que busca en la web a Internet, el que revisa a la Biblioteca; si su encargo no dice nada claro, se queda en el área de su jefe. Con el aviso del 22 de diciembre (`relevo/oficina_aviso.py`) una sesión que orquesta manda a **todos** sus agentes por separado (id `sesión~agente`, con su encargo por nombre, hasta 12) y ella dice «Coordinando a N agentes»; cada uno se quita al terminar. Al cerrar el turno sin agentes en segundo plano se quitan todos, y la página tampoco cree en un agente cuya sesión ya quedó esperando después de su último aviso (`agenteAcabado`). Con avisos anteriores solo sale el último que hizo algo y se va a los 3 minutos sin noticias. Llega por `ayudante_actividad`, `ayudante_area` y `ayudante_visto`: los mandan solos los hooks de las sesiones (relevo y tableta) y un monito los puede escribir en su ficha. Las sesiones que abrió otra sesión (`parent_session_id`, en «Todas mis sesiones») salen como ayudantes de esa sesión mientras trabajan. A los jefes de equipo (DragTree, Calleros) los sigue ayudando su agente de siempre (Nitro, el Ayudante), sin uno extra.

### Detalles de Descanso y de la Oficina Terrazas

**Descanso** tiene dos sillones frente a frente, con la mesita en medio (el rojo de arriba y uno azul de espaldas abajo), y uno morado junto a la planta, frente a la maquinita: doce lugares para que los que descansan se sienten y no anden por cualquier lado.

La **Oficina Terrazas** es mitad programador, mitad mecánico (`estanteArchivos()`, `tableroHerramientas()`, `escritorioTerrazas()`, `tallerDragTree()`):

- **Arriba, el escritorio:** pared de tablillas de nogal, duela de roble con tapetes (azul bajo el escritorio, rojo junto a los estantes, uno en la entrada y hule bajo el motor), el estante negro (una carpeta de color por cada archivo reciente de la sesión, hasta 30; mientras sobren repisas, abajo van el respaldo, unos manuales y un carrito), el tablero con la herramienta colgada y el escritorio con dos pantallas que prenden cuando alguien se sienta: código y la curva de potencia. La escotilla del túnel de abajo sigue junto al sable azul.
- **En medio:** el motor V8 en su soporte, conectado a la tableta del carrito.
- **Abajo, el taller:** el carro (un deportivo negro tipo Corvette, `CARRO`) en el dinamómetro, la gaveta, dos tanques de nitro (blanco y azul) y un block V8. Cuando alguien trabaja ahí corre el árbol de luces, y con la verde las llantas giran en los rodillos y la pantalla de datos va sacando la curva; a un lado salen la reacción (azul) y el tiempo (rojo).

En las paredes de los lados están los dos **sables de luz** (`prepararSables()`, `sables()`): el azul a la izquierda, con la empuñadura hasta la tira de luz del piso y apuntando hacia arriba, y el rojo a la derecha, con la empuñadura junto a la pared del fondo y apuntando hacia abajo. De día solo se ve la empuñadura. De noche son la única luz de la parte de arriba (ahí no se cuelgan lámparas) y los dos alumbran con la misma fuerza (`luzDeSables()`), solo hasta la tira de luz del piso; de ahí para abajo el taller tiene su luz blanca cálida, sin azul ni rojo. Se prenden como en la película: al entrar alguien, la hoja sale poco a poco de la empuñadura (`SALE_SABLE`, 1.9 s) y con ella sube la luz del cuarto y la tira del piso; cuando sale el último, se guardan igual (`GUARDA_SABLE`).

### La luz

Como en la vida real (`src/luces.js`, sección "La luz" de `oficina.html`):

- **Los pasillos siempre están iluminados.**
- **De día está prendido todo lo que tiene uso**, haya gente o no: oficinas, fuentes, talleres, Descanso, el Cuarto de Agentes… Nada más los cuartos **libres** y los que están **en obra** (`SIN_USO`: letras `v` y `a` del mapa) quedan en penumbra (`DE_DIA`), y se prenden si alguien entra. Cuando a un cuarto libre se le dé uso, basta con cambiarle la letra del piso.
- **De noche, cada cuarto se prende con su gente.** Vacío está oscuro y parejo (`NOCHE_CUARTO`), con lo justo para distinguirlo, como junto al periférico en el Área de Dibujo, y sin haces de luz por las puertas. Cuando entra un monito se prende, con un titubeo, y se apaga 1.5 s después de que sale el último. Al anochecer se apaga solo lo que nada más estaba prendido por ser de día (`deDia`), y al amanecer vuelve a prenderse, sin titubeo.
- **De noche, donde duermen queda a media luz** (`TENUE`): en Descanso, el Cuarto de Agentes y el lounge de diseño siempre están así, estén dormidos o nada más descansando (`reposo`). BB-8 no prende nada: trae su propia luz. Quien viaja por el periférico tampoco. Servidores y Cómputo queda igual, a media luz, mientras haya alguien trabajando.
- **El Área de Dibujo y Diseño** es un solo espacio, así que cada zona tiene sus luces (`ZONAS_LUZ`) y la franja del periférico hace de pasillo.
- **Las lámparas se acomodan solas** (`acomodarApliques`): al abrir, la página compara la pared pelona con la amueblada y las pone nada más donde está libre, nunca encima de un librero, una ventana, un cuadro o una estación. Si se mueve un mueble, no hay que tocar nada.
- **A oscuras se ve** la luz de la calle que entra por las ventanas (`VENTANAS`), las pantallas y lo que brilla solo (`BRILLAN`: el cerebro, el arcade, las lavadoras…).

### Las alas: la oficina es una T invertida

Del pasillo 4 para abajo la oficina se abre a los dos lados: el **Ala Oeste** y el **Ala Este** (botones «Ala Oeste» y «Ala Este» arriba; al abrir, la vista queda centrada en el cuerpo de en medio). En el código: `NUCLEO` (32 columnas del cuerpo de en medio), `ALA` (23 columnas del ala oeste), `ALA_ESTE` (el doble: el Ala Este tiene dos tramos iguales, cada uno con su pasillo), `COLS = ALA + NUCLEO + ALA_ESTE`; todo lo del cuerpo de en medio se sigue escribiendo con sus medidas de siempre y se dibuja recorrido `OX` pixeles (`mueble()`, `enBandas()`, `bloquear()` y `mudar()` lo hacen solos). Lo de las alas se escribe igual, con columnas negativas para el oeste.

Cada ala tiene su pasillo de en medio, de arriba a abajo, y tres pisos de cuartos a los dos lados (uno de afuera y uno de adentro): arriba Este 1 está **libre** y donde estaba Este 2 está el **Área de Diseño 3D**, en medio **ampliación en obra** (Este 3 y 4; la de adentro tiene puerta a la Ampliación de en medio) y abajo **libres** (Este 5 y 6). En el Ala Oeste: **Servidores** (Oeste 1) y **Cómputo** (Oeste 3) son una sola sala, sin pared ni división, con sus dos letreros a los lados de la puerta; todo lo que se prende ahí es un dato (ver «Servidores y Cómputo»); Oeste 2 está **libre**, Oeste 4 tiene la **fuente grande**, Oeste 5 la **fuente chica** y abajo adentro está el **Taller 2**. El segundo tramo del Ala Este repite lo mismo: Este 7 y 8 libres, Este 9 y 10 en obra, Este 11 y 12 libres, con su pasillo y su terminal (Ala Este 2) (abajo adentro del oeste, junto al Cuarto de Agentes: banco de trabajo, herramientas y dos bases de carga libres para el próximo droide). Los pasillos 4 y 5 cruzan todo el ancho.

**Moverse a los lados:** arriba solo está el cuerpo de en medio, así que ahí la vista no se va a los lados (con zoom sí, pero solo dentro del cuerpo). Cuando se baja hasta las alas se suelta y aparecen flechas a los lados («◀ Ala Oeste», «Ala Este ▶», «◀ Centro», «Ala Este 2 ▶») que llevan suave a cada tramo. Al subir de nuevo, si la vista quedó de lado, regresa sola al centro cuando dejas de moverte (`vigilarLados()`).

**El periférico** sigue: en el pasillo 4 se abre en dos ramales anchos (con tapa de vidrio) hacia las alas, baja por el pasillo de en medio de cada ala hasta su terminal (Ala Oeste, Ala Este) y por el pasillo 5 un tramo une las dos alas por abajo. Hay estación en todos los cuartos de las alas, en los tres cuartos libres de en medio (D, E y F), en el Taller y en el espacio libre H (`src/tunel.js`: `ESTACIONES`, `TRONCALES`, `RAMALES`, `ANCHOS`; la oficina lo recorre con `desplazar(ALA)`). Los cuartos libres dicen su nombre en el letrero («OESTE 1 · LIBRE»); cuando se les dé uso, se les pone en `espacios` como a los demás.

### Servidores y Cómputo

Todo se calcula en `sala()` una vez por segundo con los monitos que están en la oficina; las reglas (`repartirSala`, `rutaCable`, `medirPotencia`, `origenDe`) están en `src/servidores.js`.

- **Solo cuenta quien trabaja de verdad.** Los que viven en la oficina (DragTree, Calleros, Nitro, Pole…) no salen aquí mientras descansan.
- **Los 5 servidores grandes son de las sesiones** (y de los monitos de la oficina que trabajan): cada una prende el suyo con su carita y las primeras letras de su nombre; al terminar se apaga. Se llena en su color según su esfuerzo (`capacidadDe`: bajo 20 %, medio 40, alto 60, extra alto 80, máximo o ultracode 100) y desde 70 % (`MUCHO`) se pone morado pixeleado, como el ultracode.
- **Los 7 chicos (AG1 a AG7) son de los agentes.** Cuando una sesión pide uno, sale un cable de su servidor grande por el piso (`rutaCable`, `CABLES`), llega al chico y lo prende; los dos quedan del mismo color. Al terminar, el cable se recoge. Si la sesión acaba antes que sus agentes, su servidor sigue prendido y conectado (con tres puntitos, `espera`, si la sesión ya se cerró). Un agente del que no se sabe quién lo pidió prende el suyo en azul claro, sin cable.
- Cada quien regresa a su mismo servidor (`repartirSala`, `LUGAR_DE`); si no alcanzan, se comparten y se turnan la pantalla. Al picar: la lista, con los agentes debajo de su sesión, y de ahí a la ficha de cada uno.
- **El aire** (`elAire()`): cuatro abanicos en la pared que da al periférico y su termostato. Giran más rápido y la temperatura sube (`temperatura`: de 18° a 30°) con la potencia.
- **La pantalla:** quién trabaja, con el color de su servidor y su esfuerzo (los agentes, con el cuadrito más chico); si alguien renderiza, alterna con una animación de render. La onda es azul claro y toma el color del tipo de trabajo (`TIPOS`, `tipoDeTrabajo`); si hay varios, se turnan.
- **El globo:** la conexión de la oficina (azul bien, rojo sin señal), con un punto por monito trabajando. Al picar: desde dónde se conecta cada quien y si los monitos con horario ya entregaron su nota.
- **La computadora cuántica:** la potencia, que es la suma del esfuerzo de los que trabajan (cuatro al máximo = 100 %). La columna izquierda dice cuántos trabajan y la derecha la potencia. En azul fijo.
- **La mesa, las torres, las baterías y los tubos:** una tarjeta por servidor (cinco grandes y siete chicas); renders y video; servidores libres (la izquierda, los grandes; la otra, los chicos); y cuántos trabajan con cada modelo (H, S, O, F).

### Área de Dibujo y Diseño (antes Estudio de Clipping)

Desde el 20 de diciembre se llama **Área de Dibujo y Diseño** (botón «Diseño» arriba; estación «Diseño (entrada)»). Ahí va todo lo creativo: clips, edición de video, videos de GTA, fondos de pantalla, fotografía, dibujo, diseño, animación y render. `esDeClipping()` lo reconoce por el nombre, título o proyecto (`ES_CLIPPING`). Por dentro las claves siguen diciendo «clipping».

#### Lo de antes (Estudio de Clipping)

El segundo tramo del Ala Este es el **Estudio de Clipping**, para los agentes que harán clips de video (botón «Clipping» arriba). Piso oscuro de cuarto de edición (`q`) y un lounge con duela (`r`); `estudioClipping()`. Es **abierto**: del pasillo 4 hasta abajo del Centro de diseño no hay paredes (el pasillo de en medio, con el periférico bajo el piso de vidrio, queda adentro y los agentes se pasean por todo); está cerrado hacia el resto del pasillo 4 y **solo se entra por abajo**, desde el pasillo 5. Lo que iba en las paredes que se quitaron va en la pared de arriba (neón, foquitos, storyboard) o de pie (el storyboard de la aux 2). Las zonas siguen siendo las mismas pero sin letrero propio (es una sola área; `oculto: true` en `AREAS`); solo Diseño aux 3, que conserva su cuarto, tiene letrero. **Piso de startup:** duela de madera clara en todo el estudio y cada zona marcada en el piso (`alfombrasClipping()`, en la capa fija): tapete cálido en el lounge, losetas azules en aux 1, losetas grafito en el centro de diseño, tapete verde salvia en aux 2, concreto pulido en el set de grabación y losetas lila en aux 3. La pantalla grande va en la pared de arriba, arriba a la derecha del pasillo (el clip vertical y su línea de tiempo; se prende cuando alguien trabaja en el centro de diseño o en aux 1). Detalles: refri de vidrio con bebidas junto al café, cabina para llamadas, más plantas, y en el lounge dos sillones (uno rojo y uno verde agua) para que quepan todos.

**Quién vive ahí:** toda sesión o monito cuyo nombre, título o proyecto diga «clip» (clipping, clips…) vive en el estudio (`esDeClipping()`, `EN_ESTUDIO`): trabaja en la estación que le toca (ver abajo) y cuando espera o descansa se va al lounge, no a Descanso ni al Cuarto de Agentes.
Desde el 22 de diciembre el espacio abierto son **cuatro estaciones**, cada una para lo suyo (`estudioClipping()`; las claves siguen con su nombre de antes). `estacionDeDiseno()` escoge la estación por lo que la sesión dice que hace y, si eso no dice nada («Editando app.js»), por su nombre:

- **Edición de video** (`diseno aux 1`, azul): dos computadoras con la línea de tiempo y, abajo, la pantalla que va corriendo el video (`teleVideo()`). Videos, clips y fondos animados.
- **Diseño** (`diseno aux 2`, verde): dos computadoras con tableta de dibujo, el muro de ideas, la impresora de pósters y su pantalla (`teleArte()`) con dos pufs. Dibujo, logos, fotografía y diseño en general.
- **Higgsfield** (`centro de diseno`, grafito): cuatro computadoras de imagen y video con IA; en las pantallas la imagen va saliendo del ruido (`ruido()`, `generadorIA()`). Cualquier sesión que use Higgsfield se sienta aquí: el aviso (`relevo/oficina_aviso.py`) manda «Creando con Higgsfield» cuando usa sus herramientas. Su pantalla (`teleIA()`) queda abajo de las mesas, donde estaba el set de pantalla verde.
- **Renderizado** (`diseno aux 3`, lila; antes Diseño aux 3): dos computadoras, la granja de render y su pantalla (`teleRender()`). Render y exportar videos. Se baja por un paso ancho sin puerta; el pedazo de pasillo 5 que quedaba en medio ya es parte del área y un muro (columna 68, filas 87–89) lo separa del periférico, así que **toda el área tiene una sola entrada**, la del periférico.
- **Lounge de diseño** (`lounge de diseno`): pegado al periférico de arriba. Tres sillones (uno de cuatro, junto al refri, y dos de tres), dos pufs, futbolito, refri y barra de café: doce lugares para sentarse, más el banco del Ayudante.
- Los muebles son `mesaEdicion()` (roble con patas de metal y dos pantallas delgadas; lo que hay encima cambia según la estación), la silla `moderna`, `letreroEstacion()` (mampara de tablillas con el nombre) y las alfombras de `alfombrasClipping()`.
- **Área de Diseño 3D** (`diseno 3d`, terracota; `salaTresD()`): donde estaba Este 2, unida al área por un paso de tres casillas (columna 54, filas 72–74). Este 2 y Este 4 van **volteados de tamaño** en el mapa (`if (lado === 1)`): arriba el grande, abajo Este 4, chico y en obra. Ya no tiene puerta al pasillo 4, así que toda el área sigue con una sola entrada. Es un cuarto aparte para la luz.
  - Se modela en dos computadoras (`mesa3D()`) y se ve en la pantalla (`tele3D()`): primero los alambres, luego las caras. Las piezas (`PIEZAS`, `pieza3D()`) son las mismas en las pantallas, las impresoras y la mesa.
  - Se imprime en tres impresoras (`IMPRESORAS`): cerrada, abierta y de resina. Cada una empieza una pieza cuando un monito está enfrente y la termina aunque se vaya (`PIEZA_TARDA` segundos); la pantalla y la tableta dicen cuánto lleva. La que sale pasa a la mesa (`TERMINADAS`), donde está el escáner. Son de la oficina: no están conectadas a una impresora de verdad.
  - Quién va: lo que diga 3D, Blender, CAD, STL, three.js… (`ES_3D`) o imprimir (`ES_IMPRESION`, directo a una impresora). Hacer el render sigue en Renderizado, y una imagen o un video con IA, en Higgsfield. El aviso manda «Modelando en 3D» cuando una sesión usa Blender o el 3D de Higgsfield.
- El cuarto de abajo de adentro (Este 11) sigue libre. En el área abierta hay **una sola estación** del periférico, «Diseño (entrada)», junto a la entrada de abajo (la de arriba se quitó para que la pantalla grande, `PANTALLA_DISENO`, llegue hasta el periférico); Renderizado tiene la suya y la terminal del pasillo se llama Estudio de Clipping y lugares para los monitos, así que un agente o una sesión ya puede ir ahí diciendo el cuarto (también entiende «clipping», «edición» y «lounge»).

### Taller 1: BB-8 y los droides de limpieza

Junto al Cuarto de Agentes está el **Taller 1** (`taller`, piso `w`, `tallerDeDroides()`): la casa de los droides que cuidan la oficina. A la izquierda, el **rack** donde duermen los de limpieza y, enfrente, la **compactadora**; a su derecha, la tarima con los cubos de hoy. También están la base de carga de BB-8 (su gabinete trae la pila), la **máquina de reparación** (dos postes, viga y un brazo que suelda), una mesa de trabajo con un domo de repuesto y el tablero de herramientas.

La **compactadora** (`dibujarCompactadora()`, `cicloCompacta()`) es una sola para los tres droides: cae la carga por la tolva, dos paredes dentadas se juntan echando chispas mientras suben los foquitos de presión, y sale un cubo al rojo por la compuerta de abajo. El montón de adentro crece con lo que se ha tirado hoy. Sus dos números: a la izquierda cuántas cosas van hoy y a la derecha lo que hay en la papelera. Quieta, de vez en cuando se asoma un ojo, como en la de la Estrella de la Muerte.

**BB-8** es el droide rodante con la estética de BB-8: esfera blanca que rueda con paneles naranjas que giran, domo con franjas naranjas, ojo negro grande y uno chico, y dos antenas. Su gafete solo dice su nombre y el porcentaje de pila. No viene en los datos: vive en la página (`crearDroide()`, `droide()`, `dibujarDroide()`); su lógica pura está en `src/droide.js` (con pruebas). Qué hace:
- **Patrulla** pasillos y cuartos (menos el Cuarto de Agentes), pita (notitas ♪) y escanea; a veces revisa sus refacciones en la mesa.
- **Limpia** tres veces al día: 10:00 a.m., 3:00 p.m. y media hora antes de cerrar (`rondas()`); si nadie tenía la oficina abierta a esa hora, lo hace en cuanto alguien la abra. Aspira la basura y la lleva a la compactadora del Taller 1. Le tocan los avisos de la oficina con más de 4 días y los envíos sueltos con más de 3 (`basura()`); los resúmenes viejos del Almacén, las noticias pasadas y las terminales son de R2-D2 y MSE-6 (abajo). **Nunca tira** lo que menciona un proyecto protegido (de inicio Drag Tree, Calleros y Cerebro Delta; se cambian en su panel). A quién va dirigido un envío (`para`, `de`) no cuenta como mención: antes, como casi todo resumen lleva un envío a «calleros» o «cerebro delta», que también son cuartos, todo salía protegido y el Almacén nunca se vaciaba.
- Lo que tira va a la **papelera** (colección `papelera`, con los datos completos): se puede **rescatar** 7 días desde su panel (y ya no lo vuelve a tirar, `perdonados`); después la compactadora lo borra para siempre en su siguiente ronda.
- **Su batería es de verdad** (ver «La batería de los droides»): cuando baja de 25 % se va a su base y carga hasta llenarse; a la **1:00 p.m.** pasa 10 minutos en la máquina de reparación; **de noche hiberna** en su base (lente apagada, zZ). Si otro droide se queda sin pila a medio camino, va y le pasa de la suya.

Su panel (tocar a BB-8, su base, la compactadora o la máquina) muestra qué hace, lo que va a recoger, «Mandarlo a limpiar ahora», los proyectos protegidos y la papelera. Su configuración va en el documento `oficina/droide` (`protegidos`, `ultimaLimpieza`, `perdonados`, `bitacora`). En la página web (sin base) lo que recoge solo se esconde en ese aparato; se tira de verdad cuando la oficina se abre en Claude. `?depurar` deja ver por dentro desde la consola (`window.oficinaDepurar`).

#### Los droides de limpieza (R2-D2 y MSE-6)

Viven en el **Taller 1**, apagados en un **rack** con una bahía para cada uno (pantalla con lo que trae pendiente, tira de luz y pila). Cuando hay algo que recoger parpadea el foco del rack, despiertan, van, cargan **máximo 3 cosas por vuelta** (`MAX_CARGA`; se ven encima de ellos), las tiran en la **compactadora** (unos 10 segundos, uno a la vez) y regresan a dormir y recargarse. La tarima junta un cubo por vuelta del día. Son puro código de la página: **no gastan tokens**.

| | R2-D2 | MSE-6 |
|---|---|---|
| Cómo va | por el periférico | por los pasillos, rápido |
| Archivos | lo de más de 24 h en las terminales (se ve amontonado al pie de cada una) | las ediciones y notas de más de 3 días de la Sala de Noticias (la última de cada monito se queda) y los resúmenes de más de 7 días del Almacén |
| Piso | Servidores, Cómputo y Cerebro Delta | Dibujo y Diseño, y Centro de Pensado |

- **Ritmo** (`cadencia()`): reparte sus vueltas en lo que queda de la jornada, una cada 4 a 30 minutos; nunca acaban de corrido. Sin nada que recoger, o con la oficina cerrada, duermen. No andan de paseo.
- **La basura del piso** (`MIGAS`: papeles, bocetos, cables, pelusa, vasos) sale solo donde alguien está trabajando de verdad, y en Servidores y Cómputo según los servidores prendidos. Máximo 4 por cuarto y 14 en total.
- **Con la página cerrada** no se dibujan, pero al abrirla se ponen al día con las vueltas que alcanzaban en horario de oficina (`vueltasMientras()`, máximo 2 días).
- **Qué se borra**: lo de las terminales y Noticias son copias (el resumen original sigue en el Almacén). Los resúmenes del Almacén pasan por la papelera y se rescatan 7 días. Lo que menciona un proyecto protegido no lo tocan.
- **Es por aparato**: la memoria está en `localStorage` (`oficina.limpieza`). La página web no puede borrar de `monitos.json` (rama `datos`), que guarda los últimos 30 resúmenes de cada monito.

Sus reglas puras están en `src/limpieza.js` (con pruebas). Su panel (tocar al droide, el rack o la tarima) dice qué le falta, cuánto trabajo es, sus últimas vueltas y trae «Mandarlo a una vuelta ahora».

### La batería de los droides

Las reglas están en `src/bateria.js` (con pruebas); la página solo mueve y dibuja (sección «La batería de los droides» de `oficina.html`).

- **Baja con lo que hacen** (`GASTA`: andar, llevar cosas, soldar…) y **sube solo donde cargan**: BB-8 en su base, R2-D2 y MSE-6 en su rack, los del Taller 2 en su alcoba. Rápido hasta 80 % y despacio al final. Cada droide tiene su batería (`BATERIA`): cuánto dura, en cuánto carga y su carácter (Chopper es terco, C-3PO se va antes, MSE-6 a veces sale sin que le alcance).
- **Se organizan por ella:** los de limpieza no salen si no les alcanza para ir y regresar (van aprendiendo cuánto gastan en una vuelta); a una sesión se manda primero a los que traen buena pila; el que ayuda a una sesión no la deja, se enchufa ahí mismo.
- **Sin pila** se apagan donde estén y BB-8 va a pasarles corriente; si no puede llegar, a los 100 segundos prenden con la reserva.
- **Sigue corriendo con la oficina cerrada** (`mientrasNoSeVe`), se guarda en cada aparato (`oficina.baterias`) y no gasta tokens. De un día a otro amanecen llenos.
- Se ve en el gafete cuando andan fuera, en su panel y en «Baterías · Droides» (tocar la batería de cualquiera).

### Taller 2: los droides agentes

El **Taller 2** (`taller 2`, piso `s`, `tallerDos()`) es una sala de la Estrella de la Muerte. Ahí viven los droides que se vuelven agentes de las sesiones de **Terrazas** (la nube, la laptop de Terrazas y la tableta; `esDeTerrazas()`). En las de Calleros todos los agentes son normales.

- **La mitad son droides** (`repartir()`): con 1 agente, normal; con 2, un droide; con 4, dos. La cuenta es entre todos los agentes de Terrazas que haya en ese momento. Quien ya empezó un encargo se queda con él hasta acabar, y primero sale el que lleva más descansando. Son los mismos agentes con otra pinta: **no gastan tokens de más**.
- **En DelTrack, puros droides** (`PUROS_DROIDES`, `soloDroides()`): todo lo que el proyecto pone a trabajar sale de aquí directo, **sus hilos y sus agentes**; nunca un monito (`hilosADroides()`). El jefe de todos es DelTrack.
  - Mientras los agentes de un hilo trabajan salen ellos y no el hilo: dos agentes son dos droides y nadie se va a la Sala de Juntas a supervisar. El encargo no cambia de droide al pasar del hilo a su agente, ni al regreso (`relevos()`).
  - Cuando un hilo acaba su turno, su droide regresa al taller (no queda nadie sentado esperando). Si está pidiendo permiso, sí se queda a la vista.
  - Escogen primero y no cuentan para la mitad de los demás. Son siete: si hacen falta más, esos esperan sin salir hasta que se libere uno. Para otro proyecto: su nombre en la lista.
- **Quiénes son**: BB-9E y su gemelo BB-9F (con las placas rojas; nombre inventado, para que ninguno se repita), C-3PO, K-2SO, R3-A2 (el Arturito naranja de la base de Hoth), Chopper y D-O. R2-D2 no: él limpia (Taller 1). Es la lista `EQUIPO_DROIDES`, en `oficina.html` (caben siete). Los dibujos, nombres y colores de todos los que hay para escoger están en `DROIDES`, en `src/droides.js`. Ningún nombre se repite.
- **El gafete**: libre trae nada más su nombre; cuando una sesión lo toma, trae el de cualquier agente, con el color de su modelo, y su ficha dice qué encargo tiene. Al acabar vuelve a su puro nombre.
- **No tiene puerta**: se entra y se sale solo por la **terminal de los droides** (`terminalDroides()`), una compuerta donde estaba la puerta; el periférico pasa justo detrás, por el pasillo 5. Se abre sola cuando uno llega o se va.
- **Los rieles** (`rieles()`, `porRiel()`): uno por droide, de su color, de su alcoba a la plataforma de enfrente de la compuerta; otro le da la vuelta al holograma y es por donde pasean los que están libres (máximo dos a la vez). Nunca se salen de ellos.
- **El holograma** trae abajo un foquito por droide, prendido el que anda trabajando. De noche se apaga y los libres duermen.

#### Su turno de noche

Con la oficina cerrada, los droides del Taller 2 que estén libres le dan mantenimiento cada quien a su zona (`turnoDeNoche()`; zonas y tareas en `src/mantenimiento.js`):

| Quién | Qué cuida |
|---|---|
| BB-9E y K-2SO | Servidores y Cómputo |
| C-3PO | De la Oficina Calleros para arriba: Cerebro Delta, Sala de Juntas, Descanso, el pasillo, Internet, Escritorio y Biblioteca |
| D-O | Oficina Terrazas, Centro de Pensado y Almacén |
| BB-9F | Edición de Video y Higgsfield |
| R3-A2 | Renderizado, Diseño y el lounge |
| Chopper | Diseño 3D |

**Se despiertan cuando alguien entra.** De noche los encuentras dormidos en su alcoba: suena la alarma en el Taller 2 (luz roja que da vueltas y el holograma avisando «LLEGO ALGUIEN · A SUS PUESTOS», `tocarAlarma()`, `dibujarAlarma()`), se despiertan uno por uno y salen por su terminal, por el periférico, cada quien a su zona. Si no se está viendo ese cuarto, abajo puede salir el botón «Alarma en el Taller 2 · Ver»: se prende o se apaga en el menú del horario, en cada aparato (`oficina.botonAlarma`; si no se ha escogido, en el teléfono no sale y en tablet y compu sí). Si se deja de ver la oficina más de dos minutos se regresan a dormir y, al volver, otra vez la alarma. Si la oficina cierra mientras la estás viendo, pasa lo mismo con «TURNO DE NOCHE».

Algo empieza a fallar (sale un aviso amarillo; si es un foco, parpadea), el droide va, lo repara con su herramienta (soldar, cambiar un foco, escanear, limpiar, sacudir, enchufarse o apretar) y queda con palomita verde. Cuando cambia un foco se prende el cuarto un momento para probarlo. Cuando le baja la pila regresa a su alcoba a cargarla y luego vuelve a su turno. Traen su propia luz: no prenden los cuartos, y entre cuartos de su zona van caminando. **Es puro ambiente**: solo avanza mientras la oficina se ve, no toca nada de verdad ni gasta tokens. Si una sesión pide agentes y le toca a uno, suelta todo y se va con ella (`dejarTurno()`). Al abrir la oficina todos regresan al taller. En su ficha sale cuántos arreglos lleva esa noche en ese aparato (`oficina.turno`).

La memoria de a quién le tocó cada droide y cuántos encargos lleva es por aparato (`localStorage` `oficina.droides`). Las pruebas están en `test/droides.test.mjs`.

### Vistas de los monitos (botón «Vista»)

Con muchos monitos en un cuarto, los gafetes y las burbujas se encimaban. Ahora cada quien elige cómo verlos (se guarda en su aparato, `localStorage` `oficina.vista`); las reglas del acomodo están en `src/gafetes.js` y sus pruebas en `test/gafetes.test.mjs`:

- **Automática** (la de inicio): como las etiquetas de un mapa. Si caben, sale todo; si no, los de ese cuarto salen solo con su nombre: en fila, en dos renglones intercalados o en una tarjeta con un renglón por monito (los del sillón, de izquierda a derecha). Las burbujas salen donde no tapan nada y se turnan cada 6 segundos (`TURNO_S`); las que dicen lo mismo en un cuarto se juntan en una con «×6». Al acercar la vista salen más datos.
- **Lista a un lado**: cada monito trae un número y la lista (a la izquierda en la compu, abajo en el teléfono) dice quién es, qué hace y con qué modelo; tocar un renglón lo sigue. La oficina se recorre para que la lista no tape nada.
- **Solo nombres**, **Todo completo** (como era antes) y **Oficina limpia** (sin textos).

Al que se sigue, o al que tiene su ficha abierta, siempre se le ve todo y al frente. El tamaño de las burbujas está en el mismo panel.

### Modelo y esfuerzo: el gafete y el monito

**El color del gafete dice el modelo** (media diagonal, `MODELOS[…].fondo`): morado Opus, verde azul Sonnet, verde Haiku, dorado Fable y gris si no se sabe. El cuerpo también: entre más fuerte el modelo, más mamado (Haiku flaquito, Sonnet marcado, Opus un poco más alto y con cejas y capa, Fable mamadísimo).

Hay **tres tipos de gafete** y cada quien escoge el suyo en el botón «Vista» (se guarda en su aparato, `localStorage` `oficina.gafete`): **A** mitad en diagonal (el de inicio), **B** diagonal que se llena con el esfuerzo y **C** esquina y barrita de 5 partes con el esfuerzo (`GAFETES`, `ponerGafete`).

**El pelo dice el esfuerzo** (`nivelDe`, `PELO`, `FORMAS`, `MELENA`); la transformación empieza en extra alto:

| Esfuerzo | Cómo se ve |
|---|---|
| bajo | ojos a medio abrir y un mechón caído, del color de su modelo |
| medio y alto | copete corto, del color de su modelo (alto se ve igual que medio; en su ficha sí dice cuál es) |
| extra alto | pelo **rojo** en picos cortos y cinta de guerrero; aura de flama roja con electricidad |
| máximo | pelo **azul** en picos, apenas más alto; aura de flama azul, más alta que la roja |
| ultracode | copete **morado**, corto, liso y peinada hacia atrás, con un brillo que la recorre; el aura es el morado pixeleado de los servidores: flama de cuadritos, unos y ceros, circuitos en el piso |

La cinta siempre es del color de su modelo. Con gorra, el pelo se le sale (en máximo y ultracode ya no le cabe). **El pelo se queda siempre** para saber su nivel; **lo de alrededor** (flama, rayos, unos y ceros) **solo sale mientras trabaja** y al parar se apaga en dos segundos y medio (`auraDe`). Vale para cualquiera que mande los campos `modelo` y `esfuerzo` (`low`, `medium`, `high`, `xhigh`, `max`); sin esfuerzo sale como medio. Con letras («Opus en alto ▮▮▮▯▯») está en su ficha, en la vista «Lista a un lado» y en la de «Todo completo».

### Equipos: quién manda a quién

| Jefe (supervisor) | Su territorio | Su agente |
|---|---|---|
| **DragTree** (su sesión de la computadora de Terrazas) | Oficina Terrazas y Centro de Pensado; supervisa todo lo de arrancones | **Nitro** (y Pole) |
| **Calleros** (sesión de la computadora de Calleros) | Oficina Calleros y Cerebro Delta; supervisa el Área de Dibujo y Diseño | El agente que vive en la Oficina Calleros (`monitos/ayudante-calleros`, nombre provisional) |

**DragTree está al pendiente de arrancones** (`src/arrancones.js`, `cuidarArrancones`): le tocan las sesiones que en su nombre, título o carpeta digan Drag Tree, dragtrim, arrancones o Rooster, trabajen donde trabajen, con los agentes que usen; si además son de diseño, las trae él y no Calleros. No sale de su oficina ni se les pone encima: los ve en su segunda pantalla (un renglón por sesión y por agente), cada cuatro minutos le echa un ojo a una y dice en qué va, y se entera cuando alguien empieza o termina. De noche, igual. Si su propia sesión está trabajando, hace lo suyo y la pantalla sigue prendida.

**Un agente sale desde que lo piden.** Su aviso llega hasta que usa su primera herramienta; mientras, entra un «Agente» que está «Recibiendo el encargo» (hasta 90 segundos) y luego toma su nombre (`PIDIO`, `heredarAgente`).

Un monito es del equipo del jefe de su `casa`. Los equipos están en `EQUIPOS`, en `oficina.html`. Pasan dos cosas distintas:

- **De verdad.** Cuando la sesión del jefe trabaja y usa un ayudante (subagente), ese trabajo lo hace su agente en la oficina. Si el aviso de la sesión trae `ayudante_actividad` y `ayudante_area` (lo que hace el ayudante), el agente hace eso mismo en el cuarto que toca y el jefe dice «Coordinando a …». Si solo se sabe que pidió ayuda («Pidiendo ayuda a un ayudante»), el agente se va con él: «Ayudando a DragTree». En la ficha del agente dice «encargo de …, de su sesión».
- **De ambiente.** Mientras la sesión del jefe espera, no se queda quieto: revisa lo suyo, se pasea, llama a su agente para darle instrucciones (salen de su nota de pendientes) o lo manda a un cuarto. Sale del reloj, no de la sesión; la ficha dice «por su cuenta».

Para que llegue el detalle del ayudante, el aviso de la sesión tiene que ser el de esta versión: `para-dragtrim/.claude/hooks/oficina_terrazas.py` (va en el repositorio `dragtrim`) y `relevo/oficina_aviso.py` (para el relevo de Cloudflare). El programa viejo de la laptop de Calleros no manda ese detalle: con él solo se ve cuando Calleros pide ayuda.

Lo que sí leen los monitos de verdad en su ronda es la nota de memoria `instrucciones-del-jefe` de cada uno: ahí van las reglas de su sección.

Para agregar otro, desde cualquier sesión de Claude Code en la nube:

1. Crear su ficha en la base del Artifact, colección `monitos`, con `ArtifactData`: `nombre`, `descripcion`, `casa` (cuarto donde vive: `terrazas`, `descanso`, `calleros`…), `aspecto` (`gorra_roja`, `lentes`, `audifonos`, `bufanda`, `moño`…), `modelo`, `esfuerzo` (`low`, `medium`, `high`, `xhigh` o `max`), `horario` (texto para leer), `frases` (lo que dice de vez en cuando), `estado: "listo"`.
2. Crear la tarea programada (`create_trigger`, sesión nueva en cada corrida) con un mensaje como el de Nitro: avisar `estado: "trabajando"` con su `area` y `actividad` (y en ese mismo aviso su `esfuerzo`, que sale de `echo $CLAUDE_EFFORT`), hacer el trabajo, guardar el resumen en `monitos/<id>/reportes/<AAAA-MM-DD>` (`titulo`, `fecha`, `intro`, `puntos[]` con `titulo`, `resumen`, `fuente`, `url`, `cierre`, `creado`) y terminar con `estado: "listo"`.

### Las tres teles grandes

- **Sala de Juntas** (`teleSala`): un cuadro por agente con una escena del área que usa. Salen los agentes que ayudan a una sesión y, cuando Calleros o DragTree dicen que andan vigilando, supervisando o coordinando, las sesiones que le tocan a cada uno (de 4 en 4). Sin nadie, la hora y cuántos trabajan.
- **Área de Dibujo y Diseño** (`pantallaDiseno`): se ve cómo editan un video, una foto, un dibujo o un render, según lo que dice la actividad.
- **Internet** (`pantallaGrande`): una pestaña por sesión con lo que busca; cambia si descarga, lee una página, compara precios o busca música o video. Sin nadie, lo último que se buscó desde que se abrió la página.

Al tocarlas se abre la lista. Las escenas son adornos: lo real es quién, en qué área y qué dice su actividad.

Una sesión que usa varios agentes a la vez puede decir cuáles con `ayudantes: [{ "nombre", "area", "actividad" }]` (hasta 6) en su documento de `visitas`; cada uno sale como monito y en la tele.

## Memoria, archivo y pantalla

Tres cuartos trabajan con lo que dejan los monitos programados. Los tres se pueden tocar:

- **Centro de Pensado (memoria).** La computadora guarda las notas de `monitos/<id>/memoria` (`pendientes`, `ya-contado`, `fuentes`). El monito las lee al empezar su tarea y las actualiza al terminar; así recuerda de un día para otro aunque cada corrida sea una sesión nueva.
- **Almacén (archivo).** Guarda los resúmenes de cada día (`monitos/<id>/reportes/<AAAA-MM-DD>`). En los anaqueles hay una caja por día guardado.
- **Sala de Noticias (pantalla).** Es el cuarto grande de arriba (el Centro de Pensado y el Almacén quedaron abajo); la pantalla ocupa toda la pared, así que se entra de lado, por el gran pasillo. La letra crece sola hasta donde quepa la noticia completa (`ajustarLetraPantalla()`) y abajo se anuncian las dos cosas que siguen. Va por **secciones**: una por monito (campo `seccion` de su ficha: Arrancones, Fórmula 1) y una de la Oficina (avisos de la colección `avisos` y tareas). Cambia cada 5 minutos, una sección a la vez: tres rondas de las secciones de los monitos y una de la Oficina. Dentro de cada sección salen primero las noticias más nuevas, alternadas con sus cápsulas. Una noticia con más de 7 días (según su campo `cuando`) ya no sale en pantalla; queda en «Noticias anteriores» de su sección al tocar la pantalla. Al tocar la pantalla se abre la cartelera con **pestañas arriba**, una por sección (Nitro · Arrancones, Pole · Fórmula 1, Oficina), con cuántas noticias trae cada una y un punto en la que está en pantalla; se ve una a la vez y recuerda la última que elegiste en ese aparato. De vez en cuando, el monito de la sección presenta su noticia junto a la pantalla. Las reglas están en `src/pantalla.js`, con pruebas.

Para anunciar un cambio de la oficina en la pantalla, agrega un documento a `avisos` con `ArtifactData`.

La página web recibe todo esto con el **mensajero**: una segunda tarea programada (4:00 p.m., hora de Chihuahua, cuando ya acabaron Nitro y Pole) que copia la base del Artifact a `monitos.json` en la rama `datos` (monitos, resúmenes, memoria y avisos). Abre una **sesión nueva cada día**, con Haiku: así no carga lo de días pasados (cerca de 1 centavo de dólar por ronda). Sus instrucciones traen todo lo que necesita, y la tarea debe tener este repositorio en **Repositorio**; sin él no puede subir nada (error 403). La tarea anterior, que seguía siempre en la misma conversación, está apagada, no borrada.

## Sesión maestra

La sesión de Claude Code «Oficina virtual pixel art mejorada» es la sesión maestra de la oficina: ahí se deciden los horarios, las reglas de los agentes y los cambios. Lo que se acuerda queda en este README y en el código.

## El periférico y los envíos

El periférico es una sola línea que recorre la oficina de arriba a abajo: sale de **Internet**, cruza el pasillo 1, pasa por debajo de la **Sala de Juntas**, cruza el pasillo 2, baja entre la **Oficina Calleros** y el **Cerebro Delta**, sigue por el **túnel central** (su parte ancha, en el gran pasillo), cruza el pasillo 4, pasa por debajo del cuarto libre de en medio y termina en la **Ampliación**. Toda la línea es del mismo grueso que el túnel central (dos casillas), va hundida en el piso con tapa de vidrio y se camina por encima; debajo de los muros no se ve. Empieza y termina en una **terminal**: una boca de túnel en Internet y otra en la Ampliación. De él salen ramales delgados y cortos a Calleros, Cerebro Delta, **Oficina Terrazas**, **Centro de Pensado** (que también atiende al almacén) y **Sala de Noticias**. En cada uno hay una **estación** con buzón: siete en total.

Los supervisores y los monitos con tarea programada (los que nunca se van) también lo usan para moverse: cuando les queda más corto, caminan a la estación de su cuarto, viajan como cápsula y salen por la estación de destino.

Los pasillos 1 y 2 son de cuatro casillas de ancho. El mapa se escribió con dos y se le agregaron filas: lo de siempre sigue escrito con sus medidas de antes y se dibuja recorrido (`FILA()`, `PY()`, `enBandas()` en `oficina.html`); el periférico y sus estaciones ya usan las medidas de ahora.

La **Ampliación** es la zona grande de hasta abajo, en obra y sin cuartos.

Un **envío** es algo que un monito o una sesión le manda a otro cuarto. Se escribe en uno de dos lugares:

- En el campo `envios` del resumen del día de un monito (`monitos/<id>/reportes/<AAAA-MM-DD>`): una lista de `{ para, tipo, titulo, texto, url }`, más `enviado` con la hora. Salen del cuarto donde vive el monito. Así lo hace Nitro, y así llegan también a la página web, porque el mensajero ya copia los resúmenes.
- Como documento suelto en la colección `envios` de la base del Artifact, para cualquier sesión:

```json
{ "de": "terrazas", "para": "almacen", "tipo": "archivo", "autor": "Nitro",
  "titulo": "Resumen del 15 de noviembre", "texto": "…", "url": "", "creado": "2026-11-15T13:30:00Z" }
```

- `de` y `para`: `internet`, `calleros`, `cerebro delta`, `terrazas`, `centro de pensado` (o `almacen`, `memoria`), `noticias` y `ampliacion`. Si falta `de`, sale del cuarto donde vive el `autor`; los de tipo `noticias` de un resumen salen de Internet.
- `tipo`: `archivo`, `nota`, `noticias`, `aviso` o `dato`. Cambia el dibujo del paquete.
- Cuando el envío es nuevo (menos de 15 minutos), el paquete se ve viajar por el periférico. Al abrir la oficina también se repite una vez el viaje de lo que llegó en el último día y sigue sin leerse.
- La estación de destino levanta su banderita y prende el foquito verde hasta que se toca y se lee el buzón. Cada tarjeta trae «▶ Ver el viaje» para repetirlo. Al tocar el tronco sale la lista de todos los envíos.
- Un monito cuya actividad menciona el túnel o el buzón se para en la estación de su cuarto.

La oficina no inventa envíos: solo muestra los que están en la base. Nitro manda cuatro al terminar su ronda (resumen al almacén, titulares a la Sala de Noticias, lo más importante a la Oficina Calleros y, si lo hay, un dato al Cerebro Delta). Cualquier sesión de Claude con la herramienta `ArtifactData` puede mandar uno suelto escribiendo en `envios`. La geometría y las reglas están en `src/tunel.js`, con pruebas.

Pendiente: los envíos sueltos (colección `envios`) se ven en el Artifact, pero en la página web solo cuando el mensajero copie esa colección. `publicar.py` ya la sabe leer; falta agregarle a la tarea del mensajero el inciso `d) action "query", collection "envios", query {"order_by": {"field": "creado", "direction": "desc"}, "limit": 40}` y el inciso `e) action "list", collection "visitas"` (las sesiones con pase). Se agrega en las instrucciones de su tarea programada.

## Sesiones con pase

**Procesos largos:** si una sesión cierra su turno y deja algo corriendo (un video en 4K, sus agentes), el hook lo ve en `background_tasks` del evento `Stop` y avisa `trabajando` con `modo: "segundo plano"`. Como ya no hay avisos hasta que acaba, la página se lo cree hasta 3 horas (`enSegundoPlano`). Un servidor de pruebas prendido no cuenta (`NO_TERMINA`).

El Artifact muestra solas las sesiones de Claude Code en la nube y las de Remote Control. Para cualquier otra, el botón **＋ Sesión** de la oficina da un texto (el pase) que se pega como mensaje en esa sesión. La sesión se registra escribiendo un documento en la colección `visitas` de la base del Artifact (`nombre`, `area`, `actividad`, `estado`, `modelo`, `equipo`, `sesion`, `actualizado`) y lo actualiza cuando cambia de tarea. La oficina la muestra como visitante: trabajando hasta media hora después de su último aviso, y se va a las 24 horas. Si dice de qué sesión es (`sesion`) y esa ya salía sola, no se duplica. **Paseando:** si se le pide a la sesión que vaya a un cuarto o se pasee, escribe `estado: "paseando"` con `area` y `actividad`; su monito va a ese cuarto y se queda ahí hasta 3 horas o hasta que la muevan otra vez (el paso 5 del pase lo explica). Sirve en sesiones que tengan la herramienta `ArtifactData`. Las reglas están en `src/sesiones.js` (`agenteDeVisita`, `conVisitas`), con pruebas.

## Relevo para la página web

`relevo/` trae armado, sin instalar, el servicio de Cloudflare que deja que la página web vea todas las sesiones. Los pasos están en `relevo/INSTALAR.md`.

## Cómo funciona

- **Rendimiento con zoom:** el lienzo tiene un tope de ~8 millones de pixeles (`MAX_PIXELES`, hasta 3 por pixel del mapa; el navegador agranda el resto sin suavizar) y cada cuadro solo dibuja la parte que se ve (`leerVista()`), con un margen. El pellizco se aplica una vez por cuadro. Antes, con zoom el lienzo llegaba a 31 millones de pixeles y en el teléfono se trababa. `?depurar` guarda cuánto tarda cada cuadro en `oficinaDepurar.TIEMPOS`.

- `oficina.html` es la oficina. Lee el estado cada 2 s en la laptop y cada 15 s desde el teléfono. Las noticias (`monitos.json`) las pide cada 5 minutos, que es lo que GitHub tarda en renovarlas.
- **Abre al instante:** lo último que se supo se queda en el aparato (`recordar()`, `abrirConLoUltimo()`): la oficina abre con todos en su lugar y el letrero dice «Conectando…» hasta que contesta internet. La página también sale de lo guardado (`sw.js`); la versión nueva se baja por detrás y, ya completa, la oficina se vuelve a abrir sola con ella (`estrenar()`). Si la estás usando, espera a que la escondas.
- `src/reglas.js` decide quién se ve: supervisores fijos y visitantes sin vencer. Son funciones puras con pruebas en `test/`.
- `src/sesiones.js` traduce la lista de sesiones de Claude Code a monitos; el Artifact la pide cada 30 s con el conector «Claude Code Remote» de quien lo abre. Solo lee.
- `collector/recolector.mjs` lee las sesiones de Claude Code de la computadora (`~/.claude/projects`) y arma `estado.json`: un monito por sesión, con su cuarto, lo que hace, su modelo y su última actividad.
- El **túnel subterráneo** une la Oficina Terrazas con el Centro de Pensado: quien va de un cuarto al otro baja por la escotilla y sale por la otra. Es el camino secreto (`PASADIZO`): cruza el gran pasillo por abajo, baja y dobla hacia el Centro de Pensado, y las losas de vidrio del piso se prenden por donde va pasando. Por el **túnel central** viajan los envíos (ver arriba).
- `src/dragtree.js` pone en la Oficina Terrazas a DragTree, la sesión de la computadora de Terrazas.
- `para-dragtrim/` es el aviso viejo de la tableta (hook de Claude Code), por si el relevo no está. Ahora conserva las sesiones 24 h en vez de 30 min, para que la oficina decida cuándo se van.
- Desde el teléfono (GitHub Pages) la página lee los mismos archivos públicos que antes; se pueden cambiar con `"nube": { "estado": "…", "terrazas": "…" }` en la configuración.

## Subir una versión nueva

### Revisar antes de publicar

`npm run revisar` (menos de un minuto; usa Playwright) hace todo esto y termina con «Todo bien» o «NO PUBLICAR»:

| Revisión | Qué cuida |
|---|---|
| `test/*.test.mjs` | Las piezas sueltas de `src/` |
| `test/navegador/basico` | A todos los lugares se puede llegar; cada quien está en el cuarto de lo que hace; una sesión llega, pide agentes y se va; con el cuarto lleno todos caben |
| `test/navegador/senal` | Mala señal, regresar de otra app y abrir con lo último que se supo: nadie desaparece |
| `test/navegador/noche` | Quién duerme y en qué cama, la alarma y el turno de los droides, cerrar y abrir |
| `test/navegador/bateria`, `bateria-casos` | La batería de los droides: se mueve, se guarda, van a cargar, se ayudan y aguanta una memoria dañada |
| `test/navegador/sacar` | El botón «Sacar de la oficina»: se va con sus agentes, sigue fuera al volver a abrir y regresa al usarse |
| `test/navegador/revoltijo` | Sesiones y agentes al azar: nadie trabaja escondido, ninguna pantalla prendida sin nadie, nadie atorado, ningún dibujo que falle |
| `test/navegador/pantallas` | Menús, fichas y vistas en teléfono, tablet y compu; la copia de un solo archivo |
| `test/navegador/actualizacion` | Pasar de una versión a la siguiente |
| `tools/comparar.mjs` | **Qué cuartos cambiaron** contra lo último guardado, de día y de noche, con fotos de antes y después en `dist/comparar/` |

La oficina se abre con datos de mentira y un reloj propio (`test/navegador/_oficina.mjs`), así minutos enteros se prueban en segundos y siempre igual. `node tools/publicar.mjs` revisa todo y solo si pasa lo sube y espera a que GitHub lo publique.

Antes de publicar cualquier cambio de `oficina.html`, `src/` o `config/`: `node tools/version.mjs`. Sube el número en `sw.js`,
en los `import` y en `VERSION` (la prueba `version.test.mjs` revisa que digan lo mismo).

Por qué: GitHub deja que el navegador reuse un archivo hasta 10 minutos. Sin el número, un aparato podía abrir la página nueva con
un archivo viejo de `src/` y la oficina se quedaba en «Conectando…», con los letreros pero sin dibujo. Con `?v=` cada versión
pide sus propios archivos y no se mezclan.

- `src/lecturas.js`: cada dirección de datos va por su cuenta; una lenta o caída no detiene la entrada. Las noticias se piden cada 5 minutos.
- Si una parte de la oficina falla (un droide, las luces…), lo demás se sigue viendo y conectando.
- Si de plano no arranca, vuelve a bajar todo sola una vez; si ni así, arriba sale «Toca aquí para reintentar».
- Abre siempre con lo guardado, con mala señal o sin internet; la versión nueva se baja por detrás y se estrena sola.
- En la ficha del globo («Conexión de la oficina») dice qué versión estás viendo.
