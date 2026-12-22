#!/usr/bin/env python3
"""
Prepara en esta computadora la sesión privada de Calleros. Se puede correr varias veces.

  - Pone al día el aviso de la oficina (~/.claude/oficina_aviso.py; el anterior queda como .anterior).
  - Crea la carpeta CALLEROS con Remote Control apagado: esa sesión no sale en el teléfono ni en la tableta.
  - Pone «Calleros.bat» en el escritorio para abrirla con doble clic.
No cambia ningún otro proyecto ni la configuración general de Claude Code.
"""
import json
import os
import shutil
import sys
import urllib.request

BASE = "https://raw.githubusercontent.com/daniterrazas01-source/Office-mind-ui/gh-pages/"
CASA = os.path.expanduser("~")
CARPETA = os.path.join(CASA, "CALLEROS")
FICHA = {"id": "ses-calleros", "nombre": "Calleros", "privado": True}
BAT = ('@echo off\r\ntitle Calleros\r\ncd /d "%USERPROFILE%\\CALLEROS"\r\n'
       'rem Sigue la platica de siempre; si todavia no hay, empieza una nueva\r\n'
       'call claude --continue\r\nif errorlevel 1 call claude\r\n')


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
    if not os.path.exists(ruta):
        return {}
    with open(ruta, encoding="utf-8-sig") as f:
        return json.load(f)


def main():
    en_claude = os.path.join(CASA, ".claude")
    # Primero se baja y se revisa todo; si algo falla aquí, no se cambió nada
    aviso, supervisar, guia = bajar("relevo/oficina_aviso.py"), bajar("laptop/supervisar.py"), bajar("laptop/CLAUDE.md")
    compile(aviso, "oficina_aviso.py", "exec")
    ajustes_ruta = os.path.join(CARPETA, ".claude", "settings.json")
    ajustes = leer_json(ajustes_ruta)

    hook = os.path.join(en_claude, "oficina_aviso.py")
    if os.path.exists(hook):
        shutil.copyfile(hook, hook + ".anterior")
    escribir(hook, aviso)
    print("Listo: el aviso de la oficina quedó al día.")

    ajustes.update({"disableRemoteControl": True, "remoteControlAtStartup": False})
    escribir(ajustes_ruta, json.dumps(ajustes, indent=2).encode("utf-8"))
    escribir(os.path.join(CARPETA, ".claude", "oficina.json"), json.dumps(FICHA, indent=2).encode("utf-8"))
    escribir(os.path.join(CARPETA, "supervisar.py"), supervisar)
    if not os.path.exists(os.path.join(CARPETA, "CLAUDE.md")):
        escribir(os.path.join(CARPETA, "CLAUDE.md"), guia)
    escribir(os.path.join(CARPETA, "Calleros.bat"), BAT.encode("ascii"))
    print("Listo: la carpeta de Calleros está en " + CARPETA)

    escritorio = next((e for e in (os.path.join(CASA, *p) for p in
                      (("OneDrive", "Desktop"), ("OneDrive", "Escritorio"), ("Desktop",), ("Escritorio",))) if os.path.isdir(e)), None)
    if escritorio:
        escribir(os.path.join(escritorio, "Calleros.bat"), BAT.encode("ascii"))
        print("Listo: abre a Calleros con «Calleros.bat» en tu escritorio.")
    else:
        print("No encontré tu escritorio: abre «Calleros.bat» desde la carpeta CALLEROS.")

    faltan = []
    if not leer_json(os.path.join(en_claude, "oficina_relevo.json")).get("url"):
        faltan.append("falta ~/.claude/oficina_relevo.json (la dirección y la llave de la oficina)")
    if "oficina_aviso.py" not in json.dumps(leer_json(os.path.join(en_claude, "settings.json")).get("hooks", {})):
        faltan.append("falta conectar el aviso en ~/.claude/settings.json")
    if shutil.which("claude") is None:
        faltan.append("no encontré el comando «claude» en esta computadora")
    for x in faltan:
        print("OJO: " + x)
    print("Terminé." if not faltan else "Terminé, pero falta lo de arriba para que Calleros salga en la oficina.")


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass
    main()
