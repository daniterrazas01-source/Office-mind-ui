#!/usr/bin/env python3
"""Dice qué está haciendo cada sesión de Claude Code de esta laptop, según la oficina. Solo lee."""
import json
import os
import sys
import time
import urllib.request
from datetime import datetime

try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass


def main():
    with open(os.path.expanduser("~/.claude/oficina_relevo.json"), encoding="utf-8-sig") as f:
        url = json.load(f)["url"].rstrip("/")
    req = urllib.request.Request(url + "/estado", headers={"User-Agent": "oficina-aviso"})
    agentes = json.loads(urllib.request.urlopen(req, timeout=15).read().decode("utf-8"))["agentes"]
    suyas = [a for a in agentes if "laptop" in (a.get("dispositivo") or "").lower() and a.get("id") != "ses-calleros"]
    if not suyas:
        print("No hay otras sesiones de la laptop en la oficina.")
    for a in sorted(suyas, key=lambda x: x.get("ultima_actividad") or "", reverse=True):
        visto = datetime.fromisoformat(a["ultima_actividad"].replace("Z", "+00:00")).timestamp()
        minutos = max(0, int((time.time() - visto) / 60))
        hace = "%d min" % minutos if minutos < 60 else "%d h" % (minutos // 60)
        print("- %s | %s: %s | carpeta: %s | trabajó por última vez hace %s"
              % (a.get("titulo") or a.get("nombre"), a.get("estado"), a.get("actividad"), a.get("proyecto") or "-", hace))


if __name__ == "__main__":
    main()
