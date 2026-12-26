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

Lo que se aprendió con un ELM327 mini en un Kia Forte 2018 (la revisión terminaba, los datos en vivo no se sostenían).
`test/clones.test.mjs` reproduce cada maña:

- En vivo se le habla directo a la computadora que tiene el dato, y en un clon solo se juntan los PID que caben en un cuadro.
- Hay un respiro entre comandos. Si aun así se corta leyendo en vivo, ese escáner queda marcado y va más despacio.
- Una respuesta que no llega obliga a retomar el paso antes de seguir; si el chip se reinicia solo, se reconfigura.
- La línea nunca se queda callada: aunque nadie mire datos, se siguen leyendo RPM y velocidad. Con el carro apagado se
  pregunta el voltaje, que contesta el puro escáner, y a los 10 minutos la app se desconecta para no gastar batería.
- El Bluetooth se abre primero en modo seguro (como Torque) y espera medio segundo antes del primer comando. Si una conexión
  dura menos de 90 segundos, la siguiente prueba otro modo.
- Un corte de Bluetooth se reconecta solo y retoma el escaneo donde iba. *Más › Registro de conexión* guarda los últimos
  comandos antes de cada corte.

## Reglas

- **Solo lectura.** `seguridad.js` rechaza todo servicio que escriba, codifique, mueva actuadores o reprograme. Si algún
  día se agrega con un adaptador adecuado, va aparte, con prueba de voltaje y respaldo de lo que se va a cambiar.
- Un nombre de módulo con `?` en `modulos.js` es una suposición razonable; la app lo muestra como "probable".
- Fuentes y licencias en [CREDITOS.md](CREDITOS.md).
