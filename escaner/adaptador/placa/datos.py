"""Junta el circuito, el diagrama y la placa ya trazada en ver/datos.json, que es lo que enseña ver/index.html.
Uso: /usr/bin/python3 datos.py CARPETA_DE_TRABAJO   (donde placa.py dejó placa.json)"""
import json, os, sys
from circuito import PIEZAS, REDES, revisa
from textos import QUE, COMPRAS
import diagrama
mal = revisa()[0] + diagrama.revisa(); assert not mal, mal
piezas = {}
for ref, (nombre, valor, h, x, y, g, pines, let) in PIEZAS.items():
  r = 'U1' if ref in ('U1A', 'U1B') else ref; p = piezas.setdefault(r, dict(nombre='ESP32' if r == 'U1' else nombre, valor='DevKit V1, 30 pines' if r == 'U1' else valor, que=QUE[r][0], ojo=QUE[r][1], patas=[]))
  p['patas'] += [[ref, n, red, let[n - 1] if let else ''] for n, red in pines.items()]
# Las piezas que se compran cuadran con las del circuito.
cuenta = lambda t: sum(n for n, a, b, *_ in COMPRAS if a == t)
for v, t in (('10 k', 'Resistencia 10 k'), ('15 k', 'Resistencia 15 k'), ('68 k', 'Resistencia 68 k'), ('2.2 k', 'Resistencia 2.2 k'), ('220', 'Resistencia 220'), ('100 nF (104)', 'Capacitor chico')):
  assert sum(z[1] == v for z in PIEZAS.values()) == cuenta(t), t
aqui = os.path.dirname(os.path.abspath(__file__)); os.makedirs(f'{aqui}/ver', exist_ok=True)
d = dict(piezas=piezas, redes=REDES, compras=COMPRAS, diagrama=diagrama.datos(), placa=json.load(open(f'{sys.argv[1]}/placa.json')))
json.dump(d, open(f'{aqui}/ver/datos.json', 'w'), ensure_ascii=False, separators=(',', ':'))
tot = {}
for n, a, b, p, o, k in COMPRAS: tot[k] = tot.get(k, 0) + p
print('ver/datos.json', os.path.getsize(f'{aqui}/ver/datos.json') // 1024, 'KB ·', len(piezas), 'piezas · pesos:', tot, sum(tot.values()))
