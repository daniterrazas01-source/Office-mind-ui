"""Hace la placa con KiCad 7: acomoda las piezas, traza las pistas, la revisa y saca los archivos para mandarla a fabricar.
Uso: /usr/bin/python3 placa.py CARPETA_DE_TRABAJO [freerouting.jar]     (sin el .jar solo acomoda y revisa choques)
Requisitos: kicad y kicad-footprints 7, java y xvfb. Freerouting 1.9: https://github.com/freerouting/freerouting"""
import json, os, re, subprocess, sys, zipfile
import pcbnew as k
from circuito import PIEZAS, REDES, FOCOS, ANCHO, ALTO, revisa

HUELLAS = '/usr/share/kicad/footprints/'
mm = lambda x, y: k.VECTOR2I(k.FromMM(float(x) + 100), k.FromMM(float(y) + 100))
CORRIENTE = {'12V_CARRO', '12V_F', '12V', '5V'}
trabajo = sys.argv[1]; jar = sys.argv[2] if len(sys.argv) > 2 else None
os.makedirs(trabajo, exist_ok=True)
mal, _ = revisa(); assert not mal, mal

b = k.CreateEmptyBoard(); b.SetCopperLayerCount(2)
ds = b.GetDesignSettings(); nc = ds.m_NetSettings.m_DefaultNetClass
nc.SetClearance(k.FromMM(0.25)); nc.SetTrackWidth(k.FromMM(0.4)); nc.SetViaDiameter(k.FromMM(0.9)); nc.SetViaDrill(k.FromMM(0.4))
ds.m_TrackMinWidth = k.FromMM(0.25); ds.m_MinClearance = k.FromMM(0.2); ds.m_CopperEdgeClearance = k.FromMM(0.5); ds.m_HoleToHoleMin = k.FromMM(0.25); ds.m_MinResolvedSpokes = 1
AISLADO = [(73.2, 54.6), (84.6, 54.6), (84.6, 49.0), (89.5, 49.0), (89.5, 61.6), (81.2, 68.2), (75.2, 68.2), (75.2, 61.4), (73.2, 61.4)]
ANTENA = [(45.9, 6.4), (54.0, 6.4), (54.0, 27.8), (45.9, 27.8)]

def texto(t, x, y, h=1.0, giro=0, capa=k.F_SilkS, grosor=0.15, centro=True):
  o = k.PCB_TEXT(b); o.SetText(t); o.SetPosition(mm(x, y)); o.SetLayer(capa); o.SetTextSize(k.VECTOR2I(k.FromMM(h), k.FromMM(h))); o.SetTextThickness(k.FromMM(grosor)); o.SetTextAngleDegrees(giro)
  o.SetHorizJustify(k.GR_TEXT_H_ALIGN_CENTER if centro is True else k.GR_TEXT_H_ALIGN_LEFT if centro is False else k.GR_TEXT_H_ALIGN_RIGHT)
  if capa == k.B_SilkS: o.SetMirrored(True)
  b.Add(o); return o
def linea(x1, y1, x2, y2, capa=k.F_SilkS, g=0.15):
  o = k.PCB_SHAPE(b); o.SetShape(k.SHAPE_T_SEGMENT); o.SetStart(mm(x1, y1)); o.SetEnd(mm(x2, y2)); o.SetLayer(capa); o.SetWidth(k.FromMM(g)); b.Add(o)
def arco(cx, cy, x, y, capa, g):
  o = k.PCB_SHAPE(b); o.SetShape(k.SHAPE_T_ARC); o.SetCenter(mm(cx, cy)); o.SetStart(mm(x, y)); o.SetArcAngleAndEnd(k.EDA_ANGLE(90, k.DEGREES_T)); o.SetLayer(capa); o.SetWidth(k.FromMM(g)); b.Add(o)

# Orilla con esquinas redondas
r = 2.5; A, H = ANCHO, ALTO
linea(r, 0, A - r, 0, k.Edge_Cuts, .1); linea(A, r, A, H - r, k.Edge_Cuts, .1); linea(A - r, H, r, H, k.Edge_Cuts, .1); linea(0, H - r, 0, r, k.Edge_Cuts, .1)
for cx, cy, x, y in ((r, r, 0, r), (A - r, r, A - r, 0), (A - r, H - r, A, H - r), (r, H - r, r, H)): arco(cx, cy, x, y, k.Edge_Cuts, .1)

redes = {}
for n in REDES: redes[n] = k.NETINFO_ITEM(b, n); b.Add(redes[n])
puestas = {}
for ref, (nombre, valor, huella, x, y, giro, pines, letreros) in PIEZAS.items():
  lib, h = huella.split(':'); f = k.FootprintLoad(f'{HUELLAS}{lib}.pretty', h); assert f, huella
  f.SetReference(ref); f.SetValue(valor); f.SetPosition(mm(x, y)); f.SetOrientationDegrees(giro); b.Add(f); puestas[ref] = f
  f.Value().SetVisible(False); f.Reference().SetVisible(False)
  for p in f.Pads():
    n = p.GetNumber()
    if n and pines.get(int(n)): p.SetNet(redes[pines[int(n)]])
    # Agujeros un poco más grandes en lo que lleva cable o patas gruesas.
    if ref in ('J2', 'U4'): p.SetDrillSize(k.VECTOR2I(k.FromMM(1.2), k.FromMM(1.2))); p.SetSize(k.VECTOR2I(k.FromMM(2.0), k.FromMM(2.0)))
for i, (x, y) in enumerate(((3.6, 3.6), (A - 3.6, 3.6), (3.6, H - 3.6), (A - 3.6, H - 3.6))):
  f = k.FootprintLoad(HUELLAS + 'MountingHole.pretty', 'MountingHole_3.2mm_M3'); f.SetPosition(mm(x, y)); f.SetReference(f'H{i + 1}'); f.Reference().SetVisible(False); f.Value().SetVisible(False); b.Add(f)

# ── Choques entre piezas ──
def caja(f): c = f.GetCourtyard(k.F_CrtYd).BBox(); return [k.ToMM(v) - 100 for v in (c.GetLeft(), c.GetTop(), c.GetRight(), c.GetBottom())]
cajas = {ref: caja(f) for ref, f in puestas.items()}
# Lo que tapan los módulos una vez enchufados: quedan a 11 mm de alto, así que debajo solo pueden ir piezas bajitas.
# El CAN y el lector se fabrican con las patas de un lado o del otro según la tienda: se les deja libre para los dos lados.
ALTAS = {'J1', 'F1', 'C1', 'D4', 'D5', 'D6', 'D7'}
MODULOS = {'ESP32': [1.0, 2.9, 52.9, 31.3], 'CAN': [61.9, 34.0, 86.6, 66.5], 'ADS1115': [30.9, 35.5, 59.1, 68.5], 'MP1584': [53.8, 1.6, 76.0, 18.8]}
choca = lambda a, c, m=0: a[0] < c[2] - m and c[0] < a[2] - m and a[1] < c[3] - m and c[1] < a[3] - m
avisos = [f'{p} choca con {q}' for i, p in enumerate(cajas) for q in list(cajas)[i + 1:] if choca(cajas[p], cajas[q], .02)]
avisos += [f'{p} queda debajo de {m}' for p in ALTAS for m, c in MODULOS.items() if choca(cajas[p], c, .02)]
avisos += [f'{m} estorba a {n}' for i, m in enumerate(MODULOS) for n in list(MODULOS)[i + 1:] if choca(MODULOS[m], MODULOS[n], .02)]
avisos += [f'{p} se sale' for p, c in cajas.items() if c[0] < .3 or c[1] < .3 or c[2] > A - .3 or c[3] > H - .3]
for a in avisos: print('ACOMODO:', a)
if '-v' in sys.argv: [print(p, [round(v, 1) for v in c]) for p, c in cajas.items()]

# ── Letreros ──
for ref, (nombre, valor, huella, x, y, giro, pines, letreros) in PIEZAS.items():
  if not letreros: continue
  for i, t in enumerate(letreros):
    p = next(p for p in puestas[ref].Pads() if p.GetNumber() == str(i + 1)).GetPosition(); px, py = k.ToMM(p.x) - 100, k.ToMM(p.y) - 100
    if ref == 'U1A': texto(t, px, py + 1.6, .9, 90, centro=None)
    elif ref == 'U1B': texto(t, px, py - 1.6, .9, 90, centro=False)
    elif ref in ('U2', 'U3'): texto(t, px, py + (1.6 if ref == 'U3' else 1.35), .9 if ref == 'U3' else .8, 90, centro=None)
    elif ref == 'U4': texto(t, px, py - 1.5, .9, 90, centro=False)
    elif ref == 'J2': texto(t, px - 1.35, py, .8, 0, centro=None)
    elif ref == 'J1': texto(t, px - 6.5, py, 1.0, 90)
for i, (d, n, c, red, rr, letra) in enumerate(FOCOS): x = 5.0 + i * 7.6; texto(letra, x, 56.0, 1.2)
x0, y0, x1, y1 = MODULOS['MP1584']
for a in ((x0, y0, x1, y0), (x1, y0, x1, y1), (x1, y1, x0, y1), (x0, y1, x0, y0)): linea(*a)
xm = (x0 + x1) / 2; texto('CONVERTIDOR MP1584', xm, 7.0, 1.2); texto('pegado con cinta doble cara', xm, 10.2, .9); texto('primero ajustarlo a 5.0 V,', xm, 13.0, .9); texto('después soldar sus 4 cables', xm, 14.7, .9)
texto('para crecer: va vacío', 20.5, 12.9, .9); texto('ESP32 DevKit V1', 18.6, 16.6, 1.6); texto('compara los letreros antes de enchufar', 18.6, 19.4, .9); texto('< USB', 5.5, 22.6, 1.0)
texto('SONDA OBD', 14.5, 61.8, 2.2, grosor=.35); texto('adaptador 1.0', 14.5, 65.0, 1.2)
texto('NITRO', 86.4, 57.6, 1.0); texto('aislado', 86.4, 59.3, .8)
texto('100uF 35V', 54.6, 36.0, .9); texto('100n', 60.0, 48.2, .8); texto('100n', 37.65, 22.9, .8)
# Guía de cables, en la cara de atrás
for i, t in enumerate(('CABLE DEL CARRO', '16 = 12 V', '4 y 5 = tierra', '6 = CAN alta', '14 = CAN baja')): texto(t, 80.5, 6.5 + i * 2.2 + (.4 if i else 0), 1.1 if i else 1.3, capa=k.B_SilkS, centro=False)
for i, t in enumerate(('CONECTOR DE SENSORES', '1 = 5 V', '2 = tierra', '3 a 6 = A1 a A4', '7 = nitro +', '8 = nitro -')): texto(t, 50, 56.2 + i * 2.0 + (.4 if i else 0), 1.1 if i else 1.3, capa=k.B_SilkS, centro=False)
CORTOS = {'F1': 'PTC', 'D1': 'P6KE24A', 'D2': '1N5819', 'D3': '4148', 'Q1': 'PC817', 'R9': '68k', 'R10': '10k', 'R11': '2.2k', **{f'R{i}': '10k' for i in range(1, 5)}, **{f'R{i}': '15k' for i in range(5, 9)}, **{f'R{i}': '220' for i in range(12, 16)}}
CORRE = {'D1': (-1.0, .9), 'D2': (.75, .8), 'D3': (.4, .8)} # para no pisar la raya que marca el lado del diodo
for ref, t in CORTOS.items():
  c = cajas[ref]; vertical = c[3] - c[1] > c[2] - c[0]; dx, h = CORRE.get(ref, (0, .9))
  texto(t, (c[0] + c[2]) / 2 + dx, (c[1] + c[3]) / 2, h, 90 if vertical else 0)
for g in puestas['D2'].GraphicalItems():
  if g.GetLayer() == k.F_SilkS and hasattr(g, 'GetText') and g.GetText() == 'K': g.SetPosition(mm(63.7, 27.8)); g.SetPos0(k.VECTOR2I(k.FromMM(-1.9), 0))

if not jar: k.SaveBoard(f'{trabajo}/sonda.kicad_pcb', b); sys.exit(1 if avisos else 0)
assert not avisos, 'primero hay que acomodar'

# ── Pistas ── Las de corriente van más anchas.
assert k.ExportSpecctraDSN(b, f'{trabajo}/sonda.dsn'), 'KiCad no pudo preparar el archivo para trazar'
d = open(f'{trabajo}/sonda.dsn').read()
m = re.search(r'\(class kicad_default(.*?)\(circuit\s*\(use_via ([^)]*)\)\s*\)\s*\(rule\s*\(width [\d.]+\)\s*\(clearance ([\d.]+)\)\s*\)\s*\)', d, re.S); assert m
todas = re.findall(r'"[^"]+"|\S+', m[1]); fino = [n for n in todas if n.strip('"') not in CORRIENTE | {'', 'GND'}] # la tierra no se traza: va en el relleno de las dos caras
clase = lambda n, l, w: f'(class {n} {" ".join(l)}\n (circuit (use_via {m[2]}))\n (rule (width {w}) (clearance {m[3]})))\n'
d = d[:m.start()] + clase('senal', fino, 400) + clase('corriente', sorted(CORRIENTE), 1000) + d[m.end():]
d, n = re.subn(r'\(net GND\s*\(pins[^)]*\)\s*\)\s*', '', d); assert n == 1
open(f'{trabajo}/sonda.dsn', 'w').write(d)
subprocess.run(['timeout', '100', 'xvfb-run', '-a', 'java', '-jar', jar, '-de', f'{trabajo}/sonda.dsn', '-do', f'{trabajo}/sonda.ses', '-mp', '30', '-mt', '1', '-da'], check=False, stdout=open(f'{trabajo}/router.log', 'w'), stderr=subprocess.STDOUT)
# KiCad solo sabe importar esto desde su ventana, así que se lee aquí: cada red trae sus pistas y sus pasos de una cara a la otra.
ses = open(f'{trabajo}/sonda.ses').read(); ses = ses[ses.index('(network_out'):]
esc = lambda x, y: k.VECTOR2I(int(x) * 100, -int(y) * 100) # décimas de micra a nanómetros
for bloque in re.split(r'\(net ', ses)[1:]:
  red = redes[re.match(r'"?([^\s"]+)"?', bloque)[1]]
  for capa, ancho, pts in re.findall(r'\(path (\S+) (\d+)([-\d\s]+)\)', bloque):
    v = pts.split(); v = [esc(x, y) for x, y in zip(v[::2], v[1::2])]
    for p1, p2 in zip(v, v[1:]):
      t = k.PCB_TRACK(b); t.SetStart(p1); t.SetEnd(p2); t.SetWidth(int(ancho) * 100); t.SetLayer(b.GetLayerID(capa)); t.SetNet(red); b.Add(t)
  for x, y in re.findall(r'\(via "?[^\s"]+"? (-?\d+) (-?\d+)', bloque):
    t = k.PCB_VIA(b); t.SetPosition(esc(x, y)); t.SetWidth(k.FromMM(.9)); t.SetDrill(k.FromMM(.4)); t.SetNet(red); b.Add(t)

# ── Tierra en las dos caras ── Menos bajo la antena (le quitaría alcance) y alrededor del nitro (va aislado).
def contorno(z, pts): o = z.Outline(); o.NewOutline(); [o.Append(mm(x, y)) for x, y in pts]
for pts in (ANTENA, AISLADO):
  z = k.ZONE(b); z.SetIsRuleArea(True); z.SetDoNotAllowCopperPour(True); z.SetDoNotAllowTracks(False); z.SetDoNotAllowVias(False); z.SetDoNotAllowPads(False); z.SetDoNotAllowFootprints(False)
  ls = k.LSET(); ls.AddLayer(k.F_Cu); ls.AddLayer(k.B_Cu); z.SetLayerSet(ls); contorno(z, pts); b.Add(z)
for capa in (k.F_Cu, k.B_Cu):
  z = k.ZONE(b); z.SetLayer(capa); z.SetNet(redes['GND']); z.SetLocalClearance(k.FromMM(.35)); z.SetMinThickness(k.FromMM(.3)); z.SetThermalReliefGap(k.FromMM(.35)); z.SetThermalReliefSpokeWidth(k.FromMM(.6)); z.SetPadConnection(k.ZONE_CONNECTION_THERMAL); z.SetIslandRemovalMode(k.ISLAND_REMOVAL_MODE_ALWAYS)
  contorno(z, ((.6, .6), (A - .6, .6), (A - .6, H - .6), (.6, H - .6))); b.Add(z)
def recarga():
  global b
  k.SaveBoard(f'{trabajo}/sonda.kicad_pcb', b); b = k.LoadBoard(f'{trabajo}/sonda.kicad_pcb') # así KiCad la rellena y la revisa como si la hubiera abierto una persona
  k.ZONE_FILLER(b).Fill(b.Zones()); b.BuildConnectivity()
recarga()
# Pasos de tierra entre las dos caras, cada 8 mm, donde las dos tengan relleno de sobra.
tierra = [(z, c) for z in b.Zones() if not z.GetIsRuleArea() for c in (k.F_Cu, k.B_Cu) if z.IsOnLayer(c)]
cabe = lambda x, y: all(z.GetFilledPolysList(c).Contains(mm(x + dx, y + dy)) for z, c in tierra for dx in (-.75, 0, .75) for dy in (-.75, 0, .75))
agujeros = [(p.GetPosition(), p.GetDrillSize().x) for f in b.GetFootprints() for p in f.Pads()]
lejos = lambda x, y: all((mm(x, y) - p).EuclideanNorm() > d / 2 + k.FromMM(1.4) for p, d in agujeros)
gnd = b.FindNet('GND'); cosidos = 0
for fila in range(1, int(H / 8) + 1):
  for col in range(1, int(A / 8) + 1):
    for dx, dy in ((0, 0), (1.5, 0), (-1.5, 0), (0, 1.5), (0, -1.5), (2.5, 2.5), (-2.5, -2.5)):
      x, y = col * 8 - 3 + dx, fila * 8 - 2 + dy
      if 2 < x < A - 2 and 2 < y < H - 2 and cabe(x, y) and lejos(x, y): t = k.PCB_VIA(b); t.SetPosition(mm(x, y)); t.SetWidth(k.FromMM(.9)); t.SetDrill(k.FromMM(.4)); t.SetNet(gnd); b.Add(t); cosidos += 1; break
recarga(); k.SaveBoard(f'{trabajo}/sonda.kicad_pcb', b)

# ── Revisión ──
k.WriteDRCReport(b, f'{trabajo}/revision.txt', k.EDA_UNITS_MILLIMETRES, True)
rep = open(f'{trabajo}/revision.txt').read(); faltan = b.GetConnectivity().GetUnconnectedCount(False)
tipos = {}
for t in re.findall(r'^\[(\w+)\]', rep, re.M): tipos[t] = tipos.get(t, 0) + 1
print('sin conectar:', faltan, '· pasos de tierra:', cosidos, '· avisos de KiCad:', tipos)
assert not faltan and not [t for t in tipos if not t.startswith(('silk', 'lib_', 'text'))], 'la revisión encontró algo'

# ── Archivos para mandarla a fabricar ──
sal = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fabricar'); os.makedirs(sal, exist_ok=True); ger = f'{trabajo}/gerbers'; os.makedirs(ger, exist_ok=True)
for f in os.listdir(ger): os.remove(f'{ger}/{f}')
tab = f'{trabajo}/sonda.kicad_pcb'; cli = lambda *a: subprocess.run(['kicad-cli', 'pcb', 'export', *a, tab], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
cli('gerbers', '-l', 'F.Cu,B.Cu,F.Mask,B.Mask,F.SilkS,B.SilkS,Edge.Cuts', '-o', ger + '/'); cli('drill', '--format', 'excellon', '-o', ger + '/')
with zipfile.ZipFile(f'{sal}/sonda-placa-gerbers.zip', 'w', zipfile.ZIP_DEFLATED) as z:
  for f in sorted(os.listdir(ger)): z.write(f'{ger}/{f}', f)
import shutil; shutil.copy(tab, f'{sal}/sonda.kicad_pcb')

# ── Datos para verla en la página ──
v2 = lambda p: [round(k.ToMM(p.x) - 100, 2), round(k.ToMM(p.y) - 100, 2)]
capa = lambda l: 0 if l in (k.F_Cu, k.F_SilkS) else 1
sale = dict(ancho=A, alto=H, pistas=[], pasos=[], patas=[], relleno=[[], []], rayas=[], letras=[], agujeros=[])
for t in b.GetTracks():
  n = t.GetNetname()
  if t.Type() == k.PCB_VIA_T: sale['pasos'].append([n, *v2(t.GetPosition())])
  else: sale['pistas'].append([n, capa(t.GetLayer()), *v2(t.GetStart()), *v2(t.GetEnd()), k.ToMM(t.GetWidth())])
def dibujo(g):
  if g.GetLayer() not in (k.F_SilkS, k.B_SilkS): return
  if hasattr(g, 'GetText'):
    j = g.GetHorizJustify(); sale['letras'].append([capa(g.GetLayer()), g.GetText(), *v2(g.GetTextPos() if hasattr(g, 'GetTextPos') else g.GetPosition()), round(k.ToMM(g.GetTextSize().y), 2), round((g.GetDrawRotation() if hasattr(g, 'GetDrawRotation') else g.GetTextAngle()).AsDegrees()), {k.GR_TEXT_H_ALIGN_LEFT: -1, k.GR_TEXT_H_ALIGN_RIGHT: 1}.get(j, 0), round(k.ToMM(g.GetTextThickness()), 2)]); return
  w = k.ToMM(g.GetWidth()); s = g.GetShape(); c = capa(g.GetLayer())
  if s == k.SHAPE_T_SEGMENT: sale['rayas'].append([c, w, 0, v2(g.GetStart()) + v2(g.GetEnd())])
  elif s == k.SHAPE_T_CIRCLE: sale['rayas'].append([c, w, 1, v2(g.GetCenter()) + [round(k.ToMM(g.GetRadius()), 2)]])
  elif s == k.SHAPE_T_ARC: sale['rayas'].append([c, w, 2, v2(g.GetStart()) + v2(g.GetArcMid()) + v2(g.GetEnd())])
  elif s == k.SHAPE_T_POLY: o = g.GetPolyShape().Outline(0); sale['rayas'].append([c, w, 3, sum((v2(o.CPoint(i)) for i in range(o.PointCount())), [])])
for g in b.GetDrawings(): dibujo(g)
for f in b.GetFootprints():
  for g in f.GraphicalItems(): dibujo(g)
  for p in f.Pads():
    if p.GetAttribute() == k.PAD_ATTRIB_NPTH: sale['agujeros'].append([*v2(p.GetPosition()), k.ToMM(p.GetDrillSize().x)]); continue
    s = p.GetBoundingBox(); sale['patas'].append([f.GetReference(), int(p.GetNumber()), p.GetNetname(), *v2(p.GetPosition()), round(k.ToMM(s.GetWidth()), 2), round(k.ToMM(s.GetHeight()), 2), 1 if p.GetShape() in (k.PAD_SHAPE_RECT, k.PAD_SHAPE_ROUNDRECT) else 0, k.ToMM(p.GetDrillSize().x)])
for z in b.Zones():
  if z.GetIsRuleArea(): continue
  for i, c in enumerate((k.F_Cu, k.B_Cu)):
    if not z.IsOnLayer(c): continue
    ps = k.SHAPE_POLY_SET(z.GetFilledPolysList(c)); ps.Simplify(k.SHAPE_POLY_SET.PM_FAST)
    for n in range(ps.OutlineCount()):
      cs = [ps.Outline(n)] + [ps.Hole(n, h) for h in range(ps.HoleCount(n))]; d = ''
      for q in cs:
        pts = [v2(q.CPoint(i2)) for i2 in range(q.PointCount())]; d += 'M' + 'L'.join(f'{x:g} {y:g}' for x, y in pts) + 'Z'
      sale['relleno'][i].append(d)
json.dump(sale, open(f'{trabajo}/placa.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('placa.json', os.path.getsize(f'{trabajo}/placa.json') // 1024, 'KB ·', len(sale['pistas']), 'tramos,', len(sale['patas']), 'patas,', len(sale['letras']), 'letreros')
