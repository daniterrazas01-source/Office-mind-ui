#!/usr/bin/env python3
"""
Prepara en la computadora de Terrazas la sesión de DragTree. Se puede correr varias veces.

  - Pone al día el aviso de la oficina (~/.claude/oficina_aviso.py; el anterior queda como .anterior).
  - Crea la carpeta DRAGTREE con la ficha que liga esa sesión al monito DragTree y sus instrucciones (CLAUDE.md).
  - Revisa que el aviso esté conectado y que la llave sirva. Nunca muestra la llave.
No cambia ningún otro proyecto, ni la llave, ni la configuración general de Claude Code.
"""
import json
import os
import shutil
import sys
import urllib.error
import urllib.request

BASE = "https://raw.githubusercontent.com/daniterrazas01-source/Office-mind-ui/gh-pages/"
CASA = os.path.expanduser("~")
CARPETA = os.path.join(CASA, "DRAGTREE")
FICHA = {"id": "ses-dragtree", "nombre": "DragTree", "privado": False}


def bajar(ruta):
    local = os.environ.get("OFICINA_FUENTE")  # para probar sin internet
    if local:
        with open(os.path.join(local, ruta), "rb") as f:
            return f.read()
    return urllib.request.urlopen(BASE + ruta, timeout=30).read()


def escribir(ruta, datos):
    os.makedirs(os.path.dirname(ruta), exist_ok=True)
    with open(ruta, "wb") as f:
        f.write(datos)


def leer_json(ruta):
    try:
        with open(ruta, encoding="utf-8-sig") as f:
            x = json.load(f)
        return x if isinstance(x, dict) else {}
    except (OSError, ValueError):
        return {}


def revisar_llave(relevo):
    """Prueba la llave quitando una sesión que no existe. Devuelve qué falta, o nada si sirve."""
    url, llave = str(relevo.get("url") or "").rstrip("/"), str(relevo.get("llave") or "")
    if not url:
        return "falta la dirección de la oficina en .claude/oficina_relevo.json"
    if not llave or "PEGA" in llave.upper():
        return "FALTA LA LLAVE en .claude/oficina_relevo.json"
    try:
        pide = urllib.request.Request(url + "/aviso", data=b'{"id":"prueba-llave","quitar":true}', method="POST",
                                      headers={"Authorization": "Bearer " + llave, "Content-Type": "application/json", "User-Agent": "oficina-aviso"})
        urllib.request.urlopen(pide, timeout=15).read()
        return ""
    except urllib.error.HTTPError as e:
        return "LA LLAVE NO SIRVE: la oficina no la aceptó" if e.code in (401, 403) else "la oficina contestó con el error %d" % e.code
    except Exception:
        return "no se pudo conectar con la oficina para probar la llave"


def main():
    en_claude = os.path.join(CASA, ".claude")
    # Primero se baja y se revisa todo; si algo falla aquí, no se cambió nada
    aviso, guia = bajar("relevo/oficina_aviso.py"), bajar("laptop/DRAGTREE.md")
    compile(aviso, "oficina_aviso.py", "exec")

    hook = os.path.join(en_claude, "oficina_aviso.py")
    if os.path.exists(hook):
        shutil.copyfile(hook, hook + ".anterior")
    escribir(hook, aviso)
    print("Listo: el aviso de la oficina quedó al día.")

    escribir(os.path.join(CARPETA, ".claude", "oficina.json"), json.dumps(FICHA, indent=2).encode("utf-8"))
    if not os.path.exists(os.path.join(CARPETA, "CLAUDE.md")):
        escribir(os.path.join(CARPETA, "CLAUDE.md"), guia)
    print("Listo: la carpeta de DragTree está en " + CARPETA)

    faltan = []
    if "oficina_aviso.py" not in json.dumps(leer_json(os.path.join(en_claude, "settings.json")).get("hooks", {})):
        faltan.append("falta conectar el aviso (hooks) en .claude/settings.json")
    llave = revisar_llave(leer_json(os.path.join(en_claude, "oficina_relevo.json")))
    if llave:
        faltan.append(llave)
    else:
        print("Listo: la llave sirve.")
    for x in faltan:
        print("OJO: " + x)
    print("Terminé. Abre una sesión nueva en la carpeta DRAGTREE." if not faltan
          else "Terminé, pero falta lo de arriba para que DragTree se mueva en la oficina.")


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass
    main()
