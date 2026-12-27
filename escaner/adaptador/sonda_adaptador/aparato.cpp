// Adaptador OBD casero para Sonda: la parte que toca el aparato (ESP32 clásico, DevKit V1 de 30 pines).
// Todo lo que decide está en nucleo.cpp, que es lo que se prueba en la computadora. Aquí solo se conectan los cables:
//
//   D4  ← CRX del módulo CAN        TX2 (17) → CTX del módulo CAN
//   D21 ↔ SDA del ADS1115           D22 → SCL del ADS1115
//   D34 ← batería del carro, bajada con 68 k y 10 k
//   D23 ← nitro, por el optoacoplador (0 = prendido)
//   RX2 (16) → foco azul (Bluetooth)   D18 → foco verde (carro)   D19 → foco naranja (nitro)
//
// CTX no va en D5 a propósito: ese pin hace ruido al encender y se metería a la red del carro. CRX va en D4 porque ese pin puede
// despertar al chip cuando el carro vuelve a hablar.
#include <Arduino.h>
#include <BluetoothSerial.h>
#include <Wire.h>
#include <driver/rtc_io.h>
#include <driver/twai.h>
#include <esp_sleep.h>
#include <freertos/stream_buffer.h>
#include "nucleo.h"

static const gpio_num_t CAN_TX = GPIO_NUM_17, CAN_RX = GPIO_NUM_4;
static const int BATERIA = 34, NITRO = 23, F_BLUETOOTH = 16, F_CARRO = 18, F_NITRO = 19;
static const uint8_t ADS = 0x48;

#ifdef SIN_BLUETOOTH // el emulador de Espressif no imita el Bluetooth: ahí se le habla por el cable USB (ver ../prueba/emulador.mjs)
struct { bool hasClient() { return false; } int available() { return 0; } int read() { return -1; } size_t write(const uint8_t *, size_t n) { return n; } void end() {} void enableSSP(bool, bool) {} void onConfirmRequest(void (*)(uint32_t)) {} void confirmReply(bool) {} void begin(const char *, bool, bool) {} } bt;
#else
BluetoothSerial bt;
#endif
static uint32_t ahora() { return (uint32_t)esp_timer_get_time(); }

// ── Lo que pasa afuera se forma aquí con la hora exacta en que pasó; el núcleo lo atiende en orden ──
struct Suceso { uint8_t tipo, ext, n, canal; uint32_t us, id; int16_t valor; uint8_t d[8]; }; // tipo 1: trama · 2: sensor
static QueueHandle_t cola;
static volatile uint32_t noCupo;

// ── Red CAN ──
static SemaphoreHandle_t puertaCan;
static volatile bool redViva; static int kbpsAhora; static bool mudaAhora;
static void apagaRed() { redViva = false; xSemaphoreTake(puertaCan, portMAX_DELAY); twai_stop(); twai_driver_uninstall(); xSemaphoreGive(puertaCan); }
static void prendeRed(int kbps, bool muda) {
  apagaRed(); kbpsAhora = kbps; mudaAhora = muda;
  if (!kbps) return;
  twai_general_config_t g = TWAI_GENERAL_CONFIG_DEFAULT(CAN_TX, CAN_RX, muda ? TWAI_MODE_LISTEN_ONLY : TWAI_MODE_NORMAL);
  g.rx_queue_len = 96; g.tx_queue_len = muda ? 0 : 24;
  g.alerts_enabled = TWAI_ALERT_BUS_ERROR | TWAI_ALERT_ERR_PASS | TWAI_ALERT_BUS_OFF | TWAI_ALERT_RX_QUEUE_FULL;
  twai_timing_config_t t500 = TWAI_TIMING_CONFIG_500KBITS(), t250 = TWAI_TIMING_CONFIG_250KBITS();
  twai_filter_config_t f = TWAI_FILTER_CONFIG_ACCEPT_ALL();
  if (twai_driver_install(&g, kbps == 250 ? &t250 : &t500, &f) == ESP_OK && twai_start() == ESP_OK) redViva = true;
}
static void tareaCan(void *) {
  for (;;) {
    if (!redViva) { vTaskDelay(1); continue; }
    twai_message_t m; bool hay = false;
    xSemaphoreTake(puertaCan, portMAX_DELAY);
    if (redViva) hay = twai_receive(&m, pdMS_TO_TICKS(5)) == ESP_OK;
    uint32_t us = ahora();
    xSemaphoreGive(puertaCan);
    if (!hay || m.rtr) continue;
    Suceso s = {}; s.tipo = 1; s.us = us; s.id = m.identifier; s.ext = m.extd; s.n = m.data_length_code > 8 ? 8 : m.data_length_code; memcpy(s.d, m.data, s.n);
    if (xQueueSend(cola, &s, 0) != pdTRUE) noCupo = noCupo + 1;
  }
}
static void cuidaRed() {
  uint32_t a = 0; if (!redViva || twai_read_alerts(&a, 0) != ESP_OK || !a) return;
  if (mudaAhora) { if (a & TWAI_ALERT_BUS_ERROR) nucleo_error(2, ahora()); return; }
  if (a & (TWAI_ALERT_ERR_PASS | TWAI_ALERT_BUS_OFF)) { prendeRed(kbpsAhora, false); nucleo_error(1, ahora()); } // nadie nos oye: se empieza de nuevo en vez de insistir
}

// ── Sensores externos (ADS1115) ──
static volatile int mascara, porSegundo; static SemaphoreHandle_t puertaI2c; static bool hayLector;
static bool escribeAds(uint8_t reg, uint16_t v) { Wire.beginTransmission(ADS); Wire.write(reg); Wire.write(v >> 8); Wire.write(v & 255); return Wire.endTransmission() == 0; }
static bool leeAds(uint8_t reg, int16_t &v) { Wire.beginTransmission(ADS); Wire.write(reg); if (Wire.endTransmission() || Wire.requestFrom(ADS, (uint8_t)2) != 2) return false; v = (int16_t)((Wire.read() << 8) | Wire.read()); return true; }
/** Una lectura: escala de 4.096 V (0.125 mV por paso), 860 por segundo. */
static bool mide(int canal, int16_t &v, uint32_t &us) {
  xSemaphoreTake(puertaI2c, portMAX_DELAY);
  bool ok = escribeAds(1, 0x8000 | ((4 + canal) << 12) | (1 << 9) | (1 << 8) | (7 << 5) | 3);
  us = ahora() + 600; // la mitad de lo que tarda la lectura
  if (ok) { delayMicroseconds(1000); int16_t c = 0; for (int i = 0; i < 8; i++) { if (!(ok = leeAds(1, c)) || (c & 0x8000)) break; delayMicroseconds(80); } ok = ok && leeAds(0, v); }
  xSemaphoreGive(puertaI2c); return ok;
}
static void tareaSensores(void *) {
  int64_t toca = 0;
  for (;;) {
    int m = mascara, hz = porSegundo;
    if (!m || !hz || !hayLector) { toca = 0; vTaskDelay(pdMS_TO_TICKS(10)); continue; }
    int64_t t = esp_timer_get_time(); if (!toca || t - toca > 200000) toca = t;
    if (t < toca) { vTaskDelay(1); continue; }
    toca += 1000000 / hz;
    for (int c = 0; c < 4; c++) if (m & (1 << c)) { Suceso s = {}; s.tipo = 2; s.canal = c; if (mide(c, s.valor, s.us)) xQueueSend(cola, &s, 0); }
    vTaskDelay(1);
  }
}

// ── Lo que se le contesta a la app: una fila, para que un Bluetooth lento no detenga la lectura ──
static StreamBufferHandle_t salida; static volatile bool porUsb;
static void tareaSalida(void *) {
  static uint8_t b[512];
  for (;;) {
    size_t n = xStreamBufferReceive(salida, b, sizeof b, portMAX_DELAY);
    if (!n) continue;
    if (porUsb) Serial.write(b, n); else if (bt.hasClient()) bt.write(b, n);
  }
}

// ── Lo que el núcleo pide ──
extern "C" {
int ap_mandar(uint32_t id, int ext, int n, const uint8_t *d) {
  if (!redViva || mudaAhora) return 0;
  twai_message_t m = {}; m.identifier = id; m.extd = ext ? 1 : 0; m.data_length_code = n; memcpy(m.data, d, n);
  return twai_transmit(&m, 0) == ESP_OK;
}
void ap_red(int kbps, int soloOir) { prendeRed(kbps, soloOir != 0); }
int ap_escribir(const char *t, int n) { if (xStreamBufferSpacesAvailable(salida) < (size_t)n) return 0; return xStreamBufferSend(salida, t, n, 0) == (size_t)n; }
int ap_bateria(void) {
  static uint32_t cuando; static int mv;
  if (!mv || millis() - cuando > 100) { int s = 0; for (int i = 0; i < 8; i++) s += analogReadMilliVolts(BATERIA); mv = (int)(s / 8 * 7.8f); cuando = millis(); } // (68 k + 10 k) / 10 k
  return mv;
}
void ap_sensores(int m, int hz) { mascara = m; porSegundo = hz > 200 ? 200 : hz; }
int ap_revision(char *t, int max) {
  int n = snprintf(t, max, "LECTOR %s\rNITRO %d\r", hayLector ? "SI" : "NO", digitalRead(NITRO) ? 0 : 1);
  if (hayLector) for (int c = 0; c < 4 && n < max - 20; c++) { int16_t v = 0; uint32_t us; if (mide(c, v, us)) n += snprintf(t + n, max - n, "A%d %d mV\r", c + 1, (int)((int32_t)v * 125 / 1000 * 25 / 15)); }
  if (noCupo && n < max - 24) n += snprintf(t + n, max - n, "NO CUPIERON %lu\r", (unsigned long)noCupo);
  return n;
}
}

// ── Dormir: el conector del carro siempre tiene corriente y esto gasta batería ──
static const int CARRO_PRENDIDO = 13000; // milivolts: con el motor encendido el alternador da más que esto
static uint32_t ultimoUso;
static void aDormir() {
  rtc_gpio_pullup_en(CAN_RX); rtc_gpio_pulldown_dis(CAN_RX);
  esp_sleep_enable_ext0_wakeup(CAN_RX, 0);          // despierta en cuanto el carro vuelve a hablar
  esp_sleep_enable_timer_wakeup(10ULL * 1000000ULL); // y cada 10 segundos revisa si ya encendieron el motor
  esp_deep_sleep_start();
}
static void duerme() { apagaRed(); bt.end(); for (int p : {F_BLUETOOTH, F_CARRO, F_NITRO}) digitalWrite(p, LOW); aDormir(); }
static void cuidaBateria() {
  static uint32_t rev; if (millis() - rev < 1000) return; rev = millis();
  if (bt.hasClient() || porUsb || ap_bateria() > CARRO_PRENDIDO) { ultimoUso = millis(); return; }
  if (millis() - ultimoUso > 15UL * 60000UL) duerme(); // 15 minutos con el motor apagado y sin nadie conectado
}

// ── Focos y nitro ──
static void cuidaFocos() {
  static uint32_t t; static bool parpadeo; if (millis() - t < 60) return; t = millis(); parpadeo = !parpadeo;
  digitalWrite(F_BLUETOOTH, bt.hasClient() || porUsb ? HIGH : (millis() / 500) & 1);
  digitalWrite(F_CARRO, nucleo_actividad() && parpadeo ? HIGH : LOW);
}
static void cuidaNitro() {
  static bool va; static uint32_t cambio; bool on = !digitalRead(NITRO);
  if (on == va || ahora() - cambio < 400) return; // brincos del contacto
  va = on; cambio = ahora(); digitalWrite(F_NITRO, va); nucleo_nitro(va, cambio);
}

void setup() {
  analogSetPinAttenuation(BATERIA, ADC_11db);
  if (esp_sleep_get_wakeup_cause() == ESP_SLEEP_WAKEUP_TIMER && ap_bateria() < CARRO_PRENDIDO) aDormir(); // todavía apagado: a seguir durmiendo
  for (int p : {F_BLUETOOTH, F_CARRO, F_NITRO}) pinMode(p, OUTPUT);
  pinMode(NITRO, INPUT_PULLUP);
  Serial.setRxBufferSize(1024); Serial.begin(921600);
  cola = xQueueCreate(256, sizeof(Suceso)); salida = xStreamBufferCreate(12288, 1);
  puertaCan = xSemaphoreCreateMutex(); puertaI2c = xSemaphoreCreateMutex();
  Wire.begin(21, 22, 400000); int16_t v; hayLector = leeAds(1, v);
  nucleo_inicia(ahora());
  bt.enableSSP(false, false); // no tiene pantalla ni teclas: se empareja con solo aceptar en la tableta
  bt.onConfirmRequest([](uint32_t) { bt.confirmReply(true); });
  bt.begin("SONDA OBD", false, true);
  xTaskCreatePinnedToCore(tareaCan, "can", 4096, nullptr, 18, nullptr, 1);
  xTaskCreatePinnedToCore(tareaSensores, "sensores", 4096, nullptr, 5, nullptr, 1);
  xTaskCreatePinnedToCore(tareaSalida, "salida", 4096, nullptr, 6, nullptr, 0);
  ultimoUso = millis();
}
void loop() {
  static bool habia; static char b[256];
  Suceso s; int falta = nucleo_falta(ahora()); // si no hay nada que hacer se queda esperando el siguiente suceso
  if (xQueueReceive(cola, &s, falta == 0 ? 0 : 1) == pdTRUE) do { if (s.tipo == 1) nucleo_trama(s.id, s.ext, s.n, s.d, s.us); else nucleo_sensor(s.canal, s.valor, s.us); } while (xQueueReceive(cola, &s, 0) == pdTRUE);
  int n = 0; while (n < (int)sizeof b && bt.available()) b[n++] = (char)bt.read();
  if (n) { porUsb = false; nucleo_texto(b, n, ahora()); }
  n = 0; while (n < (int)sizeof b && Serial.available()) b[n++] = (char)Serial.read();
  if (n) { porUsb = true; ultimoUso = millis(); nucleo_texto(b, n, ahora()); }
  bool hay = bt.hasClient(); if (habia && !hay && !porUsb) { nucleo_texto(" ", 1, ahora()); xStreamBufferReset(salida); } habia = hay; // se fue la app: se detiene lo que estuviera haciendo
  nucleo_paso(ahora()); cuidaRed(); cuidaNitro(); cuidaFocos(); cuidaBateria();
}
