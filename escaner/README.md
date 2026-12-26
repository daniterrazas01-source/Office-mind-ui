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
  modulos.js     direcciones de cada marca; escaneo, códigos, identificación y borrado por módulo.
                 Con un adaptador STN también entra a la segunda red de Ford/Mazda (pines 3 y 11) y GM (pin 1)
  senales.js     datos propios de cada marca (OBDb) y PID de Torque en CSV
  dtc.js guias.js diagnostico.js   qué significa y qué revisar
  simulador.js   un ELM327 y siete carros de mentira
app/ui/      Las pantallas
app/datos/   Generados con herramientas/armar_datos.mjs
android/     Cáscara nativa: WebView, Bluetooth clásico, BLE, WiFi, voz, compartir, PDF
```

## Comandos

```bash
node --test escaner/test/*.test.mjs      # pruebas del motor
escaner/android/armar.sh                 # arma escaner/sonda.apk (requisitos al inicio del script)
```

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
- En vivo se le habla directo a la computadora que tiene el dato, y en un clon solo se juntan los PID que caben en un cuadro.
- Siempre se le está preguntando algo al carro, aunque nadie mire: los LED del adaptador muestran que está vivo. Con el carro
  apagado se pregunta el voltaje y a los 10 minutos la app se desconecta para no gastar batería.
- Una respuesta que no llega obliga a retomar el paso antes de seguir; si el chip se reinicia solo, se reconfigura.
- El Bluetooth se abre primero en modo seguro y espera medio segundo antes del primer comando. Un corte se reconecta solo y
  retoma el escaneo donde iba.
- *Más › Registro de conexión* guarda los últimos comandos antes de cada corte. Con ese archivo se encontró todo lo anterior:
  pedirlo siempre antes de suponer.

## Reglas

- **Solo lectura.** `seguridad.js` rechaza todo servicio que escriba, codifique, mueva actuadores o reprograme. Si algún
  día se agrega con un adaptador adecuado, va aparte, con prueba de voltaje y respaldo de lo que se va a cambiar.
- Un nombre de módulo con `?` en `modulos.js` es una suposición razonable; la app lo muestra como "probable".
- Fuentes y licencias en [CREDITOS.md](CREDITOS.md).
