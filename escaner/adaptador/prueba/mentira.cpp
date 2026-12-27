// El núcleo del adaptador, compilado para correr en la computadora (WebAssembly). Lo demás lo pone chip.mjs.
#include "../sonda_adaptador/nucleo.h"
static uint8_t bufer[1024];
extern "C" {
uint8_t *mem(void) { return bufer; }
void texto(int n, uint32_t us) { nucleo_texto((const char *)bufer, n, us); }
void trama(uint32_t id, int ext, int n, uint32_t us) { uint8_t d[8]; for (int i = 0; i < 8; i++) d[i] = bufer[i]; nucleo_trama(id, ext, n, d, us); }
}
