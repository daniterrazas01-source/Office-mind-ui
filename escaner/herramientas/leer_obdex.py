# Pasa los YAML de OBDex (CC0) a un solo JSON chico. Uso: leer_obdex.py <carpeta OBDex> <salida.json>
import glob, json, sys
from multiprocessing import Pool
import yaml

L = getattr(yaml, 'CSafeLoader', yaml.SafeLoader)

def lee(f):
    return yaml.load(open(f), Loader=L)

if __name__ == '__main__':
    with Pool(4) as p:
        partes = p.map(lee, sorted(glob.glob(sys.argv[1] + '/data/generic/*.yaml')))
    codigos = [c for r in partes for c in (r if isinstance(r, list) else r['codes'])]
    json.dump([{
        'c': x['code'], 't': x['title']['en'], 'a': x.get('affected_components') or [],
        'f': x.get('flags') or {}, 'r': x.get('related_codes') or [],
    } for x in codigos], open(sys.argv[2], 'w'))
    print(len(codigos), 'códigos')
