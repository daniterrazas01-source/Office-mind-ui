"""El diagrama eléctrico, dibujado a mano sobre una cuadrícula y comparado pin por pin contra circuito.py.
Si un cable del dibujo no coincide con la placa, revisa() lo dice. Uso: /usr/bin/python3 diagrama.py [salida.svg]"""
import sys
from circuito import PIEZAS, REDES, FOCOS, ESP_ARRIBA, ESP_ABAJO, CRECER, RED_ESP

ANCHO, ALTO = 1480, 985
CAJAS = {}  # nombre: (x, y, ancho, alto, título, renglón, refs)
PINES = {}  # (ref, pin): (x, y, lado, letrero)
DOS = {}    # ref: (tipo, x, y, 'h' o 'v')  piezas de dos patas; x, y es el centro
CABLES = [] # (red, [(x, y), ...])
MARCAS = [] # (red, x, y, hacia)  banderitas de tierra, 5 V y 3.3 V

def caja(ref, x, y, w, h, titulo, sub, pines):
  CAJAS[ref] = (x, y, w, h, titulo, sub)
  for (r, p), (lado, pos, letra) in pines.items():
    PINES[(r, p)] = ((x if lado == 'i' else x + w, pos) if lado in 'id' else (pos, y if lado == 'a' else y + h)) + (lado, letra)
def dos(ref, tipo, x, y, eje, volteada=False):
  """Pata 1 a la izquierda (o arriba); volteada la pone a la derecha (o abajo)."""
  DOS[ref] = (tipo, x, y, eje, volteada); s = -1 if volteada else 1
  PINES[(ref, 1)], PINES[(ref, 2)] = [((x + k * s * 25, y) if eje == 'h' else (x, y + k * s * 25)) + ('', '') for k in (-1, 1)]
def cable(red, *pts): CABLES.append((red, list(pts)))
def marca(red, x, y, hacia): MARCAS.append((red, x, y, hacia))
esp = lambda n: ('U1A', ESP_ARRIBA.index(n) + 1) if n in ESP_ARRIBA else ('U1B', ESP_ABAJO.index(n) + 1)

# ── Corriente ──
caja('J1', 40, 90, 90, 410, 'Cable del carro', 'enchufe OBD', {('J1', 1): ('d', 120, '16'), ('J1', 2): ('d', 160, '4 y 5'), ('J1', 3): ('d', 430, '6'), ('J1', 4): ('d', 470, '14')})
marca('GND', 130, 160, 'd')
dos('F1', 'fusible', 250, 120, 'h'); cable('12V_CARRO', (130, 120), (225, 120))
dos('D1', 'supresor', 310, 175, 'v'); cable('12V_F', (275, 120), (345, 120)); cable('12V_F', (310, 120), (310, 150)); marca('GND', 310, 200, 'b')
dos('D2', 'diodo', 370, 120, 'h', True); cable('12V', (395, 120), (510, 120))
dos('C1', 'electrolitico', 440, 175, 'v'); cable('12V', (440, 120), (440, 150)); marca('GND', 440, 200, 'b')
caja('U4', 510, 56, 150, 140, 'Convertidor', 'de 12 a 5 V', {('U4', 4): ('i', 120, 'IN+'), ('U4', 3): ('i', 165, 'IN-'), ('U4', 1): ('d', 120, 'OUT+'), ('U4', 2): ('d', 165, 'OUT-')})
marca('GND', 510, 165, 'i'); marca('GND', 660, 165, 'd')
cable('5V', (660, 120), (1370, 120)); cable('5V', (715, 120), (715, 220), (760, 220))
# ── Batería ──
dos('R9', 'resistencia', 180, 220, 'v'); cable('12V_CARRO', (180, 120), (180, 195))
dos('R10', 'resistencia', 180, 345, 'v', True); cable('BATERIA', (180, 245), (180, 320)); marca('GND', 180, 370, 'b')
dos('C2', 'capacitor', 250, 345, 'v'); cable('BATERIA', (180, 300), (760, 300)); cable('BATERIA', (250, 300), (250, 320)); marca('GND', 250, 370, 'b')
# ── ESP32 ──
libres = [n for n in CRECER if n not in ('VIN', 'GND')]
caja('U1', 760, 180, 160, 480, 'ESP32', 'DevKit V1', {
  esp('VIN'): ('i', 220, 'VIN'), esp('D34'): ('i', 300, 'D34'), esp('D4'): ('i', 430, 'D4'), esp('TX2'): ('i', 470, 'TX2'), ('U1A', 2): ('i', 520, 'GND'), ('U1B', 2): ('i', 555, 'GND'),
  esp('3V3'): ('d', 200, '3V3'), esp('RX2'): ('d', 240, 'RX2'), esp('D18'): ('d', 280, 'D18'), esp('D19'): ('d', 320, 'D19'), esp('D22'): ('d', 500, 'D22'), esp('D21'): ('d', 540, 'D21'), esp('D23'): ('d', 600, 'D23'),
  **{esp(n): ('b', 777 + i * 18, n) for i, n in enumerate(libres)}})
marca('GND', 760, 520, 'i'); marca('GND', 760, 555, 'i')
caja('J3', 760, 740, 160, 50, 'Para crecer', 'va vacío', {**{('J3', i + 3): ('a', 777 + i * 18, '') for i in range(8)}, ('J3', 1): ('i', 755, ''), ('J3', 2): ('i', 778, '')})
for i, n in enumerate(libres): cable(RED_ESP[n], (777 + i * 18, 660), (777 + i * 18, 740))
marca('5V', 760, 755, 'i'); marca('GND', 760, 778, 'i')
# ── Red del carro ──
caja('U2', 360, 385, 150, 170, 'Módulo CAN', 'SN65HVD230', {('U2', 5): ('i', 430, 'CANH'), ('U2', 6): ('i', 470, 'CANL'), ('U2', 4): ('d', 430, 'CRX'), ('U2', 3): ('d', 470, 'CTX'), ('U2', 1): ('a', 400, '3V3'), ('U2', 2): ('b', 400, 'GND')})
cable('CANH', (130, 430), (360, 430)); cable('CANL', (130, 470), (360, 470)); cable('CRX', (510, 430), (760, 430)); cable('CTX', (510, 470), (760, 470)); marca('3V3', 400, 385, 'a'); marca('GND', 400, 555, 'b')
# ── Focos ──
for (d, nombre, color, red, r, letra), y in zip(FOCOS, (200, 240, 280, 320)):
  dos(r, 'resistencia', 985, y, 'h'); dos(d, 'foco', 1055, y, 'h', True); cable(red, (920, y), (960, y)); cable(f'{d}A', (1010, y), (1030, y)); marca('GND', 1080, y, 'd')
marca('3V3', 948, 200, 'a')
# ── Sensores ──
ys = (400, 500, 600, 700)
caja('J2', 1370, 90, 95, 870, 'Conector', 'de sensores', {('J2', 1): ('i', 120, '5V'), ('J2', 2): ('i', 160, 'GND'), **{('J2', i + 3): ('i', y, f'A{i + 1}') for i, y in enumerate(ys)}, ('J2', 7): ('i', 860, 'N+'), ('J2', 8): ('i', 930, 'N-')})
marca('GND', 1370, 160, 'i')
caja('U3', 1010, 382, 120, 408, 'Lector', 'ADS1115', {('U3', 3): ('i', 500, 'SCL'), ('U3', 4): ('i', 540, 'SDA'), ('U3', 6): ('i', 640, 'ALRT'), ('U3', 1): ('a', 1040, 'V'), ('U3', 2): ('b', 1040, 'G'), ('U3', 5): ('b', 1090, 'ADDR'), **{('U3', i + 7): ('d', y, f'A{i}') for i, y in enumerate(ys)}})
marca('3V3', 1040, 382, 'a'); marca('GND', 1040, 790, 'b'); marca('GND', 1090, 790, 'b')
cable('SCL', (920, 500), (1010, 500)); cable('SDA', (920, 540), (1010, 540))
for i, y in enumerate(ys):
  m, a = f'M{i + 1}', f'A{i + 1}'
  dos(f'C{i + 3}', 'capacitor', 1160, y + 35, 'v'); dos(f'R{i + 5}', 'resistencia', 1230, y + 35, 'v'); dos(f'R{i + 1}', 'resistencia', 1305, y, 'h', True)
  cable(m, (1130, y), (1280, y)); cable(m, (1160, y), (1160, y + 10)); cable(m, (1230, y), (1230, y + 10)); cable(a, (1330, y), (1370, y)); marca('GND', 1160, y + 60, 'b'); marca('GND', 1230, y + 60, 'b')
# ── Nitro ──
caja('Q1', 1010, 835, 120, 120, 'Aislador', 'PC817', {('Q1', 4): ('i', 860, '4'), ('Q1', 3): ('i', 930, '3'), ('Q1', 1): ('d', 860, '1'), ('Q1', 2): ('d', 930, '2')})
cable('NITRO', (920, 600), (965, 600), (965, 860), (1010, 860)); marca('GND', 1010, 930, 'i')
dos('R11', 'resistencia', 1305, 860, 'h', True); cable('N+', (1330, 860), (1370, 860)); cable('NA', (1130, 860), (1280, 860))
dos('D3', 'diodo', 1215, 895, 'v'); cable('NA', (1215, 860), (1215, 870)); cable('N-', (1215, 920), (1215, 930)); cable('N-', (1130, 930), (1370, 930))

def tramos(): return [(red, a, b) for red, pts in CABLES for a, b in zip(pts, pts[1:])]
def toca(p, a, b): return min(a[0], b[0]) <= p[0] <= max(a[0], b[0]) and min(a[1], b[1]) <= p[1] <= max(a[1], b[1]) and (a[0] == b[0] or a[1] == b[1])
def uniones():
  """Puntos donde se juntan tres o más cables de la misma red: ahí va la bolita."""
  T = tramos(); pts = {p for _, a, b in T for p in (a, b)}; r = []
  for p in sorted(pts):
    n = 0
    for red, a, b in T:
      if toca(p, a, b): n += 1 if p in (a, b) else 2
    n += sum(1 for v in PINES.values() if v[:2] == p) + sum(1 for m in MARCAS if m[1:3] == p)
    if n >= 3: r.append((next(red for red, a, b in T if toca(p, a, b)), p))
  return r
def revisa():
  mal = []; real = {(ref, p): red for ref, z in PIEZAS.items() for p, red in z[6].items()}
  T = tramos()
  for red, a, b in T:
    if a[0] != b[0] and a[1] != b[1]: mal.append(f'{red}: tramo chueco {a}-{b}')
  # Cada pin de la placa está en el dibujo y al revés.
  for k, red in real.items():
    if red and k not in PINES: mal.append(f'falta dibujar {k} ({red})')
  for k in PINES:
    if k not in real: mal.append(f'{k} no existe en la placa')
  # Grupos conectados en el dibujo: cables que se tocan en una punta, pines y banderitas.
  nodos = {}
  def raiz(x):
    while nodos.setdefault(x, x) != x: x = nodos[x]
    return x
  une = lambda x, y: nodos.__setitem__(raiz(x), raiz(y))
  for i, (r1, a, b) in enumerate(T):
    for j, (r2, c, d) in enumerate(T[:i]):
      junta = any(toca(p, c, d) for p in (a, b)) or any(toca(p, a, b) for p in (c, d))
      if junta and r1 == r2: une(('t', i), ('t', j))
      elif junta: mal.append(f'{r1} toca a {r2}')
  puntos = {k: v[:2] for k, v in PINES.items()}
  for k, p in puntos.items():
    raiz(('p', k))
    for i, (red, a, b) in enumerate(T):
      if toca(p, a, b): une(('p', k), ('t', i)); (real.get(k) != red) and mal.append(f'{k} debería ser {real.get(k)} y toca {red}')
  for red, x, y, _ in MARCAS:
    raiz(('m', red)); hay = False
    for k, p in puntos.items():
      if p == (x, y): une(('p', k), ('m', red)); hay = True; (real.get(k) != red) and mal.append(f'{k} debería ser {real.get(k)} y tiene bandera {red}')
    for i, (r2, a, b) in enumerate(T):
      if toca((x, y), a, b): une(('t', i), ('m', red)); hay = True; (r2 != red) and mal.append(f'bandera {red} sobre {r2}')
    if not hay: mal.append(f'bandera {red} suelta en {x},{y}')
  if any(red == '5V' for red, *_ in MARCAS): # la bandera de 5 V es la misma red que el cable de 5 V
    for i, (red, a, b) in enumerate(T):
      if red in ('5V', '3V3', 'GND') and ('m', red) in nodos: une(('t', i), ('m', red))
  grupos = {}
  for k, red in real.items():
    if red and k in puntos: grupos.setdefault(red, set()).add(raiz(('p', k)))
  for red, g in grupos.items():
    if len(g) > 1: mal.append(f'{red} está partida en {len(g)} pedazos')
  return mal

def datos():
  return dict(ancho=ANCHO, alto=ALTO, cajas={k: v for k, v in CAJAS.items()}, pines=[[r, p, *v] for (r, p), v in PINES.items()], dos=DOS, cables=CABLES, marcas=MARCAS, uniones=uniones())
if __name__ == '__main__':
  mal = revisa(); print(len(PINES), 'pines dibujados,', len(CABLES), 'cables,', len(uniones()), 'uniones')
  for m in mal: print('MAL:', m)
  raise SystemExit(bool(mal))
