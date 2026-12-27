# Adaptador OBD2 casero para Sonda

Un ESP32 con un transceptor CAN, 4 entradas para sensores y una entrada aislada para el nitro. Le habla a la app Sonda por Bluetooth o por USB.
**Solo lee.** El programa del chip rechaza cualquier orden que escriba en el carro; lo único que modifica algo es borrar códigos, que la app pide confirmar.

Estado: el programa compila para el ESP32, corre completo en el emulador contra carros simulados y la placa pasa todas las revisiones. **Nadie lo ha armado ni conectado a un carro todavía.** Que alguien que sepa de electrónica revise el diseño antes de usarlo.

| Carpeta | Qué hay |
|---|---|
| `sonda_adaptador/` | El programa. `nucleo.cpp` decide todo y se prueba en la computadora; `aparato.cpp` toca los pines. |
| `programa/sonda-adaptador.bin` | El programa ya compilado, para cargarlo en la dirección `0x0`. |
| `placa/fabricar/` | Los gerbers para mandar hacer la placa y el archivo de KiCad. |
| `placa/ver/` | Página con la placa y el diagrama: se toca una pista y dice qué hace. |
| `prueba/` | El chip y el carro de mentira, y el emulador de Espressif. |

## Prueba con 5 cables, sin placa

ESP32 DevKit V1, módulo SN65HVD230 y un enchufe OBD2. La corriente entra por el USB.

| De | A |
|---|---|
| ESP32 3V3 | módulo 3V3 |
| ESP32 GND | módulo GND y pin 5 del enchufe |
| ESP32 TX2 | módulo CTX |
| ESP32 D4 | módulo CRX |
| módulo CANH / CANL | pines 6 / 14 del enchufe |

Al módulo se le quita su resistencia de 120 ohms (marcada 121 o 120, junto a CANH y CANL): la red del carro ya trae las suyas.

## Cargar el programa

1. En Chrome de computadora: <https://espressif.github.io/esptool-js/>. Conectar el ESP32 por USB y tocar **Connect**. Si no conecta, dejar apretado BOOT.
2. **Flash Address** `0x0`, elegir `programa/sonda-adaptador.bin`, **Program**.
3. Reiniciar el ESP32. En la tableta aparece como **SONDA OBD**.

En Sonda, *Más › Probar el escáner › Revisar cómo quedó armado* dice si oye la red del carro, si contesta el lector de sensores y si ve el nitro.

## Pines

| ESP32 | Va a |
|---|---|
| D4 / TX2 | CRX / CTX del módulo CAN |
| D21 / D22 | SDA / SCL del ADS1115 |
| D34 | batería, con 68 k y 10 k |
| D23 | nitro, por el PC817 (0 = abierto) |
| RX2 / D18 / D19 | focos azul (Bluetooth), verde (carro), naranja (nitro) |

Enchufe: 16 = 12 V, 4 y 5 = tierra, 6 = CAN alta, 14 = CAN baja. Conector GX16-8: 1 = 5 V, 2 = tierra, 3 a 6 = A1 a A4 (0 a 5 V), 7 = nitro +, 8 = nitro −.
El MP1584 se ajusta a 5.0 V **antes** de soldarlo. No conectar el USB y el carro al mismo tiempo.

## Alcance

- Lee la red CAN de alta velocidad (pines 6 y 14): todos los carros vendidos en EE. UU. desde 2008 y muchos desde 2004.
- No trae J1850 (GM y Ford viejos), línea K, la red de un cable de GM ni la segunda red de Ford. La fila «para crecer» de la placa deja 8 pines para agregarlas.
- Se duerme a los 15 minutos con el motor apagado y sin nadie conectado. Conviene desconectarlo si el carro va a estar parado semanas.

## Protocolo

Se porta como un ELM327 v1.5 (`STI` contesta `SONDA 1.0`). Para grabar hay órdenes propias:

| Orden | Qué hace |
|---|---|
| `SDI` / `SDT` | identidad / autoprueba |
| `SDX` | borra la lista |
| `SDP<lugar>,<tx>,<rx>,<ms>,<datos>` | pregunta que se repite |
| `SDO<lugar>,<id>[,<ms>]` | oír un mensaje |
| `SDM<tx>,<datos>` / `SDF<tx>,<datos>` | mensajes al empezar / al terminar |
| `SDA<máscara>,<hz>` / `SDN0\|1` | sensores / nitro |
| `SDR` | empieza; cualquier tecla lo detiene |

Cada renglón: `:` lugar (2) hora en décimas de milisegundo (6) datos, suma (2). Lugares E0 a E3 sensores, E8 nitro, F0 estadística, F2 arranque.

## Compilar y probar

- Programa: `arduino-cli compile -b esp32:esp32:esp32doit-devkit-v1 sonda_adaptador` (núcleo esp32 3.0.7).
- Núcleo contra Sonda: `prueba/armar.sh` y `node --test ../test/adaptador.test.mjs ../test/datalog.test.mjs`.
- Emulador: `node prueba/emulador.mjs qemu-system-xtensa programa.merged.bin puente_can.so camaro`.
- Placa: `python3 placa/placa.py CARPETA freerouting.jar`, luego `python3.12 placa/prueba_fabrica.py`, `python3 placa/diagrama.py` y `python3 placa/datos.py CARPETA`.
