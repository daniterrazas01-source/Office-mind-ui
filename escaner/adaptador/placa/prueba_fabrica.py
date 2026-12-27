"""Revisa los archivos que van a la fábrica, sin confiar en KiCad: pinta el cobre de las dos caras, sigue el metal como con un
multímetro y compara pata por pata contra circuito.py. Requisitos: gerbv, numpy, scipy y pillow. Uso: python3.12 prueba_fabrica.py"""
import os, re, subprocess, tempfile, zipfile
import numpy as np
from PIL import Image
from scipy import ndimage
from circuito import PIEZAS, ANCHO, ALTO
Image.MAX_IMAGE_PIXELS = None
aqui = os.path.dirname(os.path.abspath(__file__)); DPI = 1200
with tempfile.TemporaryDirectory() as d:
  zipfile.ZipFile(f'{aqui}/fabricar/sonda-placa-gerbers.zip').extractall(d)
  def pinta(f):
    o = f'{d}/{f}.png'
    subprocess.run(['gerbv', '-x', 'png', '--border=0', '-D', str(DPI), f'--origin={100 / 25.4:.5f}x{-(100 + ALTO) / 25.4:.5f}', f'--window_inch={ANCHO / 25.4:.5f}x{ALTO / 25.4:.5f}', '--background=#000000', '--foreground=#ffffff', '-o', o, f'{d}/{f}'], check=True, stderr=subprocess.DEVNULL, stdout=subprocess.DEVNULL)
    return np.asarray(Image.open(o).convert('L')) > 128
  frente, atras = pinta('sonda-F_Cu.gtl'), pinta('sonda-B_Cu.gbl')
  tal = open(f'{d}/sonda.drl').read(); pcb = open(f'{aqui}/fabricar/sonda.kicad_pcb').read()
herr = {t: float(m) for t, m in re.findall(r'^(T\d+)C([\d.]+)$', tal, re.M)}; hoyos = []; h = None
for l in tal.split('%', 1)[1].splitlines():
  if re.fullmatch(r'T\d+', l): h = herr.get(l)
  m = re.fullmatch(r'X(-?[\d.]+)Y(-?[\d.]+)', l)
  if m: hoyos.append((float(m[1]) - 100, -float(m[2]) - 100, h))
import pcbnew as k
b = k.LoadBoard(f'{aqui}/fabricar/sonda.kicad_pcb')
patas = [(f.GetReference(), int(p.GetNumber()), k.ToMM(p.GetPosition().x) - 100, k.ToMM(p.GetPosition().y) - 100, k.ToMM(p.GetDrillSize().x)) for f in b.GetFootprints() for p in f.Pads() if p.GetNumber()]
F, nf = ndimage.label(frente); B, nb = ndimage.label(atras); padre = list(range(nf + nb + 1)); px = DPI / 25.4
def raiz(x):
  while padre[x] != x: padre[x] = padre[padre[x]]; x = padre[x]
  return x
def anillo(M, x, y, r): # el cobre alrededor del agujero
  v = [int(M[min(M.shape[0] - 1, max(0, int((y + r * np.sin(a)) * px))), min(M.shape[1] - 1, max(0, int((x + r * np.cos(a)) * px)))]) for a in np.linspace(0, 6.283, 24, endpoint=False)]
  return max(set(v), key=v.count)
mal = []; grupo = {}
for x, y, h in hoyos:
  if h > 3: continue # tornillos
  f, t = anillo(F, x, y, h / 2 + .15), anillo(B, x, y, h / 2 + .15)
  if not f or not t: mal.append(f'agujero sin cobre en {x:.2f},{y:.2f}'); continue
  padre[raiz(f)] = raiz(nf + t); grupo[(round(x, 1), round(y, 1))] = f
red, nudos = {}, {}
for ref, n, x, y, h in patas:
  g = grupo.get((round(x, 1), round(y, 1))); r = PIEZAS[ref][6].get(n)
  if g is None: mal.append(f'{ref}-{n} no tiene agujero'); continue
  nudos.setdefault(raiz(g), []).append((ref, n, r))
for g, ps in nudos.items():
  rs = {r for *_, r in ps}
  if len(rs) > 1: mal.append(f'unidas en el cobre: {ps}')
  if rs == {None} and len(ps) > 1: mal.append(f'patas sin uso unidas: {ps}')
  for r in rs - {None}: red.setdefault(r, set()).add(g)
for r, gs in red.items():
  if len(gs) > 1: mal.append(f'{r} está cortada en {len(gs)} pedazos de cobre')
for ref, z in PIEZAS.items():
  for n in z[6]:
    if not any(p[:2] == (ref, n) for p in patas): mal.append(f'falta la pata {ref}-{n}')
print(len(patas), 'patas,', len(hoyos), 'agujeros,', len(red), 'redes seguidas en el cobre ·', f'{len(mal)} problemas')
for m in mal: print('MAL:', m)
raise SystemExit(bool(mal))
