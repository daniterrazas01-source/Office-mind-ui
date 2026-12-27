# Sonda

App de Android para escanear carros con un adaptador ELM327 (también STN/OBDLink, WiFi y BLE). Lee el motor y los demás
módulos, interpreta lo que encuentra y arma un reporte. No tiene que ver con la oficina virtual: vive en este repositorio
en su propia carpeta.

- **Instalar:** baja `sonda.apk` al teléfono y ábrelo. Android 8 o más nuevo.
- **Sin carro:** Inicio › *Probar con un carro simulado*. En una computadora, sirve la carpeta `app/` y abre `?demo=f150`.

## Cómo está hecha

```
app/motor/   El motor de diagnóstico. JavaScript puro, sin pantalla: se prueba con Node.
  elm.js         habla con el adaptador: fila de comandos, protocolos, filtros, clones
  isotp.js       arma los mensajes largos
  seguridad.js   candado: solo lectura, más borrar códigos con confirmación
  obd.js pids.js servicios OBD2 genéricos (modos 01 a 0A)
  agenda.js      decide qué dato en vivo urge más, para que las RPM vayan en casi cada pregunta
  modulos.js     direcciones de cada marca; escaneo, códigos, identificación y borrado por módulo.
                 Con un adaptador STN también entra a la segunda red de Ford/Mazda (pines 3 y 11) y GM (pin 1)
  gm.js          General Motors: cómo numera sus módulos, códigos U1xxx y modelo por VIN
  senales.js     datos propios de cada marca (OBDb) y PID de Torque en CSV
  dtc.js guias.js diagnostico.js   qué significa y qué revisar
  simulador.js   un ELM327 y once carros de mentira
app/ui/      Las pantallas
app/datos/   Generados con herramientas/armar_datos.mjs
android/     Cáscara nativa: WebView, Bluetooth clásico, BLE, WiFi, voz, compartir, PDF, y un servicio en primer plano
             (Servicio.java) que mantiene viva la conexión al cambiar de app o apagar la pantalla
```

## Comandos

```bash
node --test escaner/test/*.test.mjs      # pruebas del motor
escaner/android/armar.sh                 # arma escaner/sonda.apk (requisitos al inicio del script)
escaner/android/probar.sh                # prueba la parte nativa con las clases de Android 14 y 15 (abrir, conectar, segundo plano, cerrar)
```

Para sacar una versión: subir `versionCode` y `versionName` en el manifiesto, `VERSION` en `app/ui/registro.js` y `version.json`
(con sus notas); `armar.sh` se detiene si no coinciden. La app lee ese `version.json` de esta rama, y si ya no existe, de la
principal, cuando el usuario toca *Más › Acerca de › Buscar versión nueva*.

`android/pruebas.keystore` es una llave de pruebas a la vista, para que una actualización se instale encima de la
anterior. No sirve para publicar en Play Store.

## Clones y cortes de Bluetooth

Lo que se aprendió con un ELM327 mini "v2.1" en un Kia Forte 2018. `test/clones.test.mjs` reproduce cada maña.

- **Un `OK` no prueba nada.** Ese clon contesta `OK` a `ATCF`/`ATCM` y se queda sordo (`NO DATA` a todo) o se traba y tira el
  Bluetooth. Por eso cada comando que cambia algo se comprueba preguntándole `0100` al carro (`Elm.#comprobar`), y los filtros
  también al revés: apuntados a otro lado deben dejar de oír al motor (`#excluye`). El resultado se guarda por adaptador
  (`Elm.perfil`); lo que se estaba probando cuando se trabó queda en `false` y no se repite.
- Para el motor **no se toca ningún filtro**: el de fábrica ya deja pasar 7E8-7EF y 18DAF1xx. Solo se usan para los demás
  módulos, con `ATCRA` o `ATCF`/`ATCM`, según lo que haya pasado la prueba.
- Silencio no es salud: si no se oyó a un módulo se dice que quedó sin revisar, nunca que está bien.
- En vivo se le habla directo a la computadora que tiene el dato. Con ese clon solo se juntan **dos** datos por pregunta: con tres y
  el número de respuestas esperadas (`010D05041`) se queda mudo.
- Lo que se aprende no sale de un tropiezo. Una pregunta que ya había contestado cuenta como mala hasta la tercera falla seguida; un
  "no" de una prueba inofensiva se repite una vez en otra conexión; lo que trabó al adaptador (`traba.*` en el perfil) no se repite.
- Un clon que contesta `?` a lo que no conoce es sincero y vale la pena probarle `ATCF`/`ATCM`. Al que contesta `OK` a todo, no:
  las formas raras de filtrar (`FORMAS_RARAS`) solo se prueban si el usuario lo pide en *Módulos*.
- Las pruebas del adaptador parten siempre de la pregunta general (`#general`). Con la dirección de un módulo que no existe todavía
  puesta, un adaptador bueno salía reprobado.
- Siempre se le está preguntando algo al carro, aunque nadie mire: los LED del adaptador muestran que está vivo. Con el carro
  apagado se pregunta el voltaje y a los 10 minutos la app se desconecta para no gastar batería.
- Una respuesta que no llega obliga a retomar el paso antes de seguir; si el chip se reinicia solo, se reconfigura.
- El Bluetooth se abre primero en modo seguro y espera medio segundo antes del primer comando. Un corte se reconecta solo y
  retoma el escaneo donde iba. Si se trabó de verdad, la app dice cómo revivirlo y lo sigue intentando 4 minutos.
- *Más › Registro de conexión* guarda los últimos comandos antes de cada corte. Con ese archivo se encontró todo lo anterior:
  pedirlo siempre antes de suponer.

- *Más › Prueba completa* ejercita todo en unos 40 segundos y deja un informe para compartir. Incluye si el adaptador trae la red
  J1850, que se puede saber en cualquier carro.

## General Motors

| Años | Red | Qué se alcanza |
|---|---|---|
| 2000 a 2007, más o menos | J1850 VPW, "Clase 2", pin 2 | Todos los módulos: `ATSH6CxxF1` y `19D2FF00`. Datos propios con `22PPPP01`, VIN con `3C01`-`3C03`, borrar con `14`. Muchos clones chicos no traen esta red. |
| 2007 a 2019 | GMLAN de 11 bits, pines 6 y 14 | Motor y transmisión en 7E0/7E2 con cualquier escáner. Los demás viven en 241-25F, contestan en +0x400 y dan sus códigos (`A98112`) en +0x300: hace falta un escáner que filtre bien. |
| 2007 a 2019 | GMLAN de un cable, pin 1 | Puertas, radio, clima en varios modelos. Solo con adaptador STN (OBDLink MX+) o equivalente. |
| 2020 en adelante | CAN de 29 bits con prioridad 14 | `14DAxxF1`, contestan en `14DAF1xx` o `142AF1xx`. |

El número de un módulo (10 motor, 28 ABS, 40 carrocería, 58 bolsas de aire…) es el mismo en las cuatro, y también en los códigos
U1xxx, donde va en decimal: U1064 = 64 = 0x40. Todo está en `app/motor/gm.js`.

## Lo que puede atorarnos

- **Instalar APK fuera de Play Store.** Google va a exigir que quien publica una app esté verificado. Empezó el 30 de septiembre de
  2026 en cuatro países y sigue el resto en 2027. Salidas: la cuenta gratuita para aficionados (hasta 20 equipos) o el "flujo
  avanzado" de cada teléfono. [Detalles](https://developer.android.com/developer-verification).
- **La llave de firma es pública.** Sirve para pruebas. Si la app se reparte a otras personas hay que cambiarla por una privada, y
  eso obliga a desinstalar: guardar antes un respaldo (*Más › Ajustes*).
- **La app vive en una rama de otro proyecto.** Si la rama se borra, el aviso de versión nueva busca en la principal. Lo mejor es que
  tenga su propio repositorio; basta poner la dirección nueva en `version.json` (`apk`).
- **Carros 2027 en adelante.** La norma nueva (SAE J1979-2, "OBDonUDS") retira el modo 01. Falta agregarla.
- **Carros con puerta de seguridad** (FCA 2018+, VW con SFD y otros): leer se puede, borrar no siempre.

## Reglas

- **Solo lectura.** `seguridad.js` rechaza todo servicio que escriba, codifique, mueva actuadores o reprograme. Si algún
  día se agrega con un adaptador adecuado, va aparte, con prueba de voltaje y respaldo de lo que se va a cambiar.
- Un nombre de módulo con `?` en `modulos.js` es una suposición razonable; la app lo muestra como "probable".
- Fuentes y licencias en [CREDITOS.md](CREDITOS.md).
