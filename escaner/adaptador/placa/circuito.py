"""El circuito del adaptador: qué piezas lleva, dónde van y qué se conecta con qué.
De aquí salen la placa (placa.py), el diagrama y la tabla de conexiones: si algo cambia, se cambia una sola vez."""

# ref: (nombre, valor, huella, x, y, giro, {pin: red}, letreros de cada pin)
# Medidas en mm desde la esquina de arriba a la izquierda. El USB del ESP32 queda hacia la izquierda; el cable del carro, a la derecha.
ANCHO, ALTO = 90, 70
P = 'Connector_PinSocket_2.54mm:PinSocket_1x%02d_P2.54mm_Vertical'
R = 'Resistor_THT:R_Axial_DIN0207_L6.3mm_D2.5mm_P7.62mm_Horizontal'
ESP_ARRIBA = ['VIN', 'GND', 'D13', 'D12', 'D14', 'D27', 'D26', 'D25', 'D33', 'D32', 'D35', 'D34', 'VN', 'VP', 'EN']
ESP_ABAJO = ['3V3', 'GND', 'D15', 'D2', 'D4', 'RX2', 'TX2', 'D5', 'D18', 'D19', 'D21', 'RX0', 'TX0', 'D22', 'D23']
RED_ESP = {'VIN': '5V', 'GND': 'GND', 'D34': 'BATERIA', '3V3': '3V3', 'D4': 'CRX', 'TX2': 'CTX', 'RX2': 'F_BT', 'D18': 'F_CARRO', 'D19': 'F_NITRO', 'D21': 'SDA', 'D22': 'SCL', 'D23': 'NITRO', **{f'D{n}': f'X{n}' for n in (13, 12, 14, 27, 26, 25, 33, 32)}}
CRECER = ['VIN', 'GND', 'D13', 'D12', 'D14', 'D27', 'D26', 'D25', 'D33', 'D32']
XE, YE = 9.1, 4.4  # primer pin del ESP32

PIEZAS = {
  'U1A': ('ESP32, lado del VIN', 'Tira hembra de 15', P % 15, XE, YE, 90, {i + 1: RED_ESP.get(n) for i, n in enumerate(ESP_ARRIBA)}, ESP_ARRIBA),
  'U1B': ('ESP32, lado del 3V3', 'Tira hembra de 15', P % 15, XE, YE + 25.4, 90, {i + 1: RED_ESP.get(n) for i, n in enumerate(ESP_ABAJO)}, ESP_ABAJO),
  'U2': ('Módulo CAN SN65HVD230', 'Tira hembra de 6', P % 6, 67.7, 50.0, 90, dict(enumerate(['3V3', 'GND', 'CTX', 'CRX', 'CANH', 'CANL'], 1)), ['3V3', 'GND', 'CTX', 'CRX', 'CANH', 'CANL']),
  'U3': ('Lector de sensores ADS1115', 'Tira hembra de 10', P % 10, 33.5, 52.0, 90, dict(enumerate(['3V3', 'GND', 'SCL', 'SDA', 'GND', None, 'M1', 'M2', 'M3', 'M4'], 1)), ['V', 'G', 'SCL', 'SDA', 'ADDR', 'ALRT', 'A0', 'A1', 'A2', 'A3']),
  'U4': ('Convertidor a 5 V (MP1584)', '4 cables cortos', P % 4, 57.0, 24.2, 90, {1: '5V', 2: 'GND', 3: 'GND', 4: '12V'}, ['OUT+', 'OUT-', 'IN-', 'IN+']),
  'J1': ('Cable del carro', 'Bornera de 4', 'TerminalBlock_Phoenix:TerminalBlock_Phoenix_MKDS-1,5-4-5.08_1x04_P5.08mm_Horizontal', 84.0, 25.4, 90, {1: '12V_CARRO', 2: 'GND', 3: 'CANH', 4: 'CANL'}, ['16', '4+5', '6', '14']),
  'J2': ('Conector de sensores (GX16)', '8 cables', P % 8, 87.0, 35.0, 0, dict(enumerate(['5V', 'GND', 'A1', 'A2', 'A3', 'A4', 'N+', 'N-'], 1)), ['5V', 'GND', 'A1', 'A2', 'A3', 'A4', 'N+', 'N-']),
  'J3': ('Para crecer (va vacío)', '10 agujeros', P % 10, XE, 10.4, 90, {i + 1: RED_ESP.get(n) for i, n in enumerate(CRECER)}, None),
  'F1': ('Fusible que se repone solo', 'PTC 500 mA, 60 V (MF-R050 o RXEF050)', 'Fuse:Fuse_BelFuse_0ZRE0025FF_L9.6mm_W3.8mm', 85.2, 31.7, 180, {1: '12V_CARRO', 2: '12V_F'}, None),
  'D1': ('Supresor de picos', 'P6KE24A', 'Diode_THT:D_DO-15_P12.70mm_Horizontal', 75.9, 31.7, 180, {1: '12V_F', 2: 'GND'}, None),
  'D2': ('Diodo de entrada', '1N5819', 'Diode_THT:D_DO-41_SOD81_P10.16mm_Horizontal', 65.6, 27.8, 0, {1: '12V', 2: '12V_F'}, None),
  'D3': ('Diodo del nitro', '1N4148', 'Diode_THT:D_DO-35_SOD27_P7.62mm_Horizontal', 74.7, 59.4, 0, {1: 'NA', 2: 'N-'}, None),
  'C1': ('Capacitor de entrada', '100 µF, 35 V', 'Capacitor_THT:CP_Radial_D8.0mm_P3.50mm', 59.2, 30.6, 180, {1: '12V', 2: 'GND'}, None),
  'C2': ('Filtro de la batería', '100 nF (104)', 'Capacitor_THT:C_Disc_D3.0mm_W1.6mm_P2.50mm', 36.4, 21.0, 0, {1: 'BATERIA', 2: 'GND'}, None),
  'Q1': ('Aislador del nitro', 'PC817', 'Package_DIP:DIP-4_W7.62mm', 79.0, 65.4, 180, {1: 'NA', 2: 'N-', 3: 'GND', 4: 'NITRO'}, None),
  'R9': ('Batería, en serie', '68 k', R, 75.3, 24.0, 180, {1: '12V_CARRO', 2: 'BATERIA'}, None), 'R10': ('Batería, a tierra', '10 k', R, 44.0, 17.4, 180, {1: 'GND', 2: 'BATERIA'}, None),
  'R11': ('Límite del nitro', '2.2 k', R, 82.3, 56.2, 180, {1: 'N+', 2: 'NA'}, None),
}
for i in range(4):
  y = 36.7 + i * 3.2
  PIEZAS[f'R{i + 1}'] = (f'Sensor A{i + 1}, en serie', '10 k', R, 82.3, y, 180, {1: f'A{i + 1}', 2: f'M{i + 1}'}, None)
  PIEZAS[f'R{i + 5}'] = (f'Sensor A{i + 1}, a tierra', '15 k', R, 72.3, y, 180, {1: f'M{i + 1}', 2: 'GND'}, None)
  PIEZAS[f'C{i + 3}'] = (f'Sensor A{i + 1}, filtro de ruido', '100 nF (104)', 'Capacitor_THT:C_Disc_D3.0mm_W1.6mm_P2.50mm', 62.4, y, 180, {1: f'M{i + 1}', 2: 'GND'}, None)
FOCOS = [('D4', 'Foco rojo (corriente)', 'Rojo', '3V3', 'R12', 'ON'), ('D5', 'Foco azul (Bluetooth)', 'Azul', 'F_BT', 'R13', 'BT'), ('D6', 'Foco verde (carro)', 'Verde', 'F_CARRO', 'R14', 'CAN'), ('D7', 'Foco naranja (nitro)', 'Naranja', 'F_NITRO', 'R15', 'N2O')]
for i, (d, nombre, color, red, r, letra) in enumerate(FOCOS):
  x = 5.0 + i * 7.6
  PIEZAS[d] = (nombre, f'LED 3 mm {color.lower()}', 'LED_THT:LED_D3.0mm', x - 1.27, 52.0, 0, {1: 'GND', 2: f'{d}A'}, None)
  PIEZAS[r] = (f'Límite del {nombre.lower()}', '220', R, x + 1.27, 40.6, 270, {1: red, 2: f'{d}A'}, None)

# Qué es cada red, en palabras: lo que se lee al tocarla en el diagrama.
REDES = {
  '12V_CARRO': 'Corriente del carro (pin 16). Siempre está viva, aunque el carro esté apagado: por eso lo primero que encuentra es el fusible. De aquí también se mide la batería.',
  '12V_F': '12 V ya protegidos por el fusible. Aquí va el supresor, que se come los picos del alternador.',
  '12V': '12 V después del diodo, que evita daños si los cables se conectan al revés. Alimenta al convertidor.',
  '5V': '5 V del convertidor. Alimentan al ESP32 y a los sensores externos.',
  '3V3': '3.3 V que saca el ESP32 para el módulo CAN, el lector de sensores y el foco de corriente.',
  'GND': 'Tierra: el regreso de toda la corriente. Une los pines 4 y 5 del carro con todo lo demás.',
  'CANH': 'CAN alta (pin 6 del carro). Va trenzada con la CAN baja.', 'CANL': 'CAN baja (pin 14 del carro).',
  'CTX': 'Lo que el ESP32 le manda al módulo CAN para que lo ponga en la red del carro.', 'CRX': 'Lo que el módulo CAN oye en la red y le entrega al ESP32.',
  'SDA': 'Datos entre el ESP32 y el lector de sensores.', 'SCL': 'Reloj que marca el paso entre el ESP32 y el lector de sensores.',
  'BATERIA': 'El voltaje del carro bajado 7.8 veces para que el ESP32 lo pueda medir sin quemarse.',
  'NITRO': 'Aviso de nitro abierto. Está aislado: ningún cable del nitro toca al ESP32.', 'N+': 'Positivo de la válvula de nitro (12 V cuando abre).', 'N-': 'Negativo de la válvula de nitro.', 'NA': 'Señal del nitro ya limitada, que prende la luz dentro del aislador.',
  'F_BT': 'Prende el foco azul: Bluetooth.', 'F_CARRO': 'Prende el foco verde: pasan datos del carro.', 'F_NITRO': 'Prende el foco naranja: nitro abierto.',
}
for i in range(1, 5):
  REDES[f'A{i}'] = f'Sensor externo {i}: de 0 a 5 V.'; REDES[f'M{i}'] = f'Sensor {i} bajado de 5 V a 3 V para el lector.'
for n in (13, 12, 14, 27, 26, 25, 33, 32): REDES[f'X{n}'] = f'Pin D{n} del ESP32, libre. Sale a la fila «para crecer».'
for d, *_ in FOCOS: REDES[f'{d}A'] = 'Corriente del foco, ya limitada por su resistencia.'

def revisa():
  """Lo que un electrónico revisaría a mano: que nada quede suelto ni unido donde no debe."""
  mal, por = [], {}
  for ref, (n, v, h, x, y, g, pines, let) in PIEZAS.items():
    for p, red in pines.items():
      if red: por.setdefault(red, []).append((ref, p))
  for red, ps in por.items():
    if len(ps) < 2: mal.append(f'{red} solo llega a {ps}')
    if red not in REDES: mal.append(f'{red} no tiene explicación')
  for red in REDES:
    if red not in por: mal.append(f'{red} no se usa')
  # Ninguna señal de más de 3.3 V debe llegar directo a un pin del ESP32, salvo VIN.
  alto = {'12V_CARRO', '12V_F', '12V', '5V', 'N+', 'N-', 'NA', 'CANH', 'CANL', 'A1', 'A2', 'A3', 'A4'}
  for ref in ('U1A', 'U1B'):
    for p, red in PIEZAS[ref][6].items():
      if red in alto and PIEZAS[ref][7][p - 1] != 'VIN': mal.append(f'{red} llega directo a {PIEZAS[ref][7][p - 1]}')
  for red in ('A1', 'A2', 'A3', 'A4'):
    if any(r == 'U3' for r, _ in por[red]): mal.append(f'{red} llega al lector sin bajarse')
  # El nitro solo puede tocar al resto por dentro del aislador y del conector.
  lado = {r for red in ('N+', 'N-', 'NA') for r, _ in por[red]}; otro = {r for red, ps in por.items() if red not in ('N+', 'N-', 'NA') for r, _ in ps}
  if lado & otro != {'Q1', 'J2'}: mal.append(f'el nitro no está aislado: {lado & otro}')
  return mal, por

if __name__ == '__main__':
  mal, por = revisa()
  print(len(PIEZAS), 'piezas,', len(por), 'redes,', sum(map(len, por.values())), 'conexiones')
  for m in mal: print('MAL:', m)
  raise SystemExit(bool(mal))
