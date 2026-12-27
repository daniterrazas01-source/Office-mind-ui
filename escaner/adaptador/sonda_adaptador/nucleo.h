// Adaptador OBD casero para Sonda: el núcleo.
// Todo lo que piensa vive aquí y no depende del ESP32: por eso se puede probar en la computadora (ver ../prueba) y es
// exactamente el mismo código que se graba en el chip.
//
// Habla dos idiomas por el mismo Bluetooth:
//   1. ELM327 (comandos AT y preguntas en hexadecimal), para que sirva con Sonda, Torque y cualquier app de OBD.
//   2. Datalog (comandos SD...): se le da la lista de datos y él solo la recorre lo más rápido que el carro aguante,
//      junto con los sensores externos y la señal del nitro, todo con la misma hora exacta.
//
// Candado: solo salen preguntas de lectura (y borrar códigos) hacia direcciones de diagnóstico. Aunque la app se equivoque,
// el chip no manda escrituras, ni activaciones, ni mensajes que se hagan pasar por otra computadora del carro.
#pragma once
#include <stdint.h>

#define SONDA_VERSION "1.0"

extern "C" {
// ── Lo que pone el aparato (el ESP32 de verdad o el de mentira de las pruebas) ──
int ap_mandar(uint32_t id, int ext, int n, const uint8_t *d); // manda una trama CAN; 0 si no se pudo
void ap_red(int kbps, int soloOir);                          // prende la red a esa velocidad; soloOir: sin hacer ningún ruido
int ap_escribir(const char *t, int n);                       // texto para la app; 0 si no cupo
int ap_bateria(void);                                        // voltaje del carro, en milivolts
void ap_sensores(int mascara, int hz);                       // qué entradas leer (bits 0 a 3) y cuántas veces por segundo cada una
int ap_revision(char *t, int max);                           // renglones extra para la autoprueba

// ── Lo que el aparato le avisa al núcleo. us: reloj en microsegundos (da la vuelta solo) ──
void nucleo_inicia(uint32_t us);
void nucleo_texto(const char *t, int n, uint32_t us);
void nucleo_trama(uint32_t id, int ext, int n, const uint8_t *d, uint32_t us);
void nucleo_sensor(int canal, int crudo, uint32_t us);
void nucleo_nitro(int prendido, uint32_t us);
void nucleo_error(int cual, uint32_t us); // 1: nadie en la red recibió lo que mandamos · 2: se oye ruido pero no mensajes
void nucleo_paso(uint32_t us);            // hay que llamarlo seguido
int nucleo_falta(uint32_t us);            // microsegundos para lo siguiente que tiene que hacer; -1 si nada
int nucleo_actividad(void);               // tramas que pasaron desde la última vez que se preguntó (para el foco)
}
