// Puente para el emulador: hace creer a QEMU que hay una red CAN de Linux, cuando del otro lado está nuestro carro de mentira.
// Uso: gcc -shared -fPIC -o puente_can.so puente_can.c -ldl ; LD_PRELOAD=./puente_can.so PUENTE_CAN=/ruta/del/socket qemu-system-xtensa …
#define _GNU_SOURCE
#include <dlfcn.h>
#include <net/if.h>
#include <stdarg.h>
#include <stdlib.h>
#include <string.h>
#include <sys/ioctl.h>
#include <sys/socket.h>
#include <sys/un.h>
#include <unistd.h>
static int canFd = -1;
#define REAL(nombre) static __typeof__(&nombre) real; if (!real) real = (__typeof__(&nombre))dlsym(RTLD_NEXT, #nombre)
int socket(int d, int t, int p) {
  REAL(socket);
  if (d != PF_CAN) return real(d, t, p);
  struct sockaddr_un a = {.sun_family = AF_UNIX}; strncpy(a.sun_path, getenv("PUENTE_CAN"), sizeof a.sun_path - 1);
  int s = real(AF_UNIX, SOCK_STREAM, 0); if (connect(s, (struct sockaddr *)&a, sizeof a)) { close(s); return -1; }
  return canFd = s;
}
int bind(int s, const struct sockaddr *a, socklen_t n) { REAL(bind); return s == canFd ? 0 : real(s, a, n); }
int setsockopt(int s, int l, int o, const void *v, socklen_t n) { REAL(setsockopt); return s == canFd ? 0 : real(s, l, o, v, n); }
int ioctl(int s, unsigned long q, ...) {
  va_list l; va_start(l, q); void *x = va_arg(l, void *); va_end(l); REAL(ioctl);
  if (s == canFd && canFd >= 0) { if (q == SIOCGIFINDEX) ((struct ifreq *)x)->ifr_ifindex = 1; if (q == SIOCGIFMTU) ((struct ifreq *)x)->ifr_mtu = 16; return 0; }
  return real(s, q, x);
}
ssize_t read(int s, void *b, size_t n) { // una trama a la vez, aunque lleguen varias juntas
  REAL(read); if (s != canFd || canFd < 0) return real(s, b, n);
  size_t k = 0; while (k < 16) { ssize_t r = real(s, (char *)b + k, 16 - k); if (r <= 0) return r; k += r; } return 16;
}
