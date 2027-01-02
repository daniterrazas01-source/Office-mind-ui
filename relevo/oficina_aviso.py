#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Avisa al relevo de la oficina qué hace esta sesión de Claude Code.

Es un hook de Claude Code (PreToolUse, UserPromptSubmit, Stop, Notification, SessionStart).
Sirve igual en la laptop que en las sesiones de la nube. No hace ningún trabajo ni toca
archivos del proyecto. Si algo falla, se calla para no estorbar.

Necesita dos datos, por variable de entorno o en ~/.claude/oficina_relevo.json:
  OFICINA_RELEVO_URL    dirección del worker, p. ej. https://oficina-relevo.TU-CUENTA.workers.dev
  OFICINA_RELEVO_LLAVE  la llave de escritura (en la nube no hace falta: la pone el proxy)
Opcional: OFICINA_EQUIPO (cómo se llama este aparato en el gafete) y OFICINA_DISPOSITIVO.

El monito lleva como nombre el título de la conversación o, donde no está (la nube), el tema que la sesión guarda con
  python3 ~/.claude/oficina_aviso.py --tema "Tarea de álgebra"

Una carpeta puede tener su propio monito con .claude/oficina.json: { "id": "ses-calleros", "nombre": "Calleros",
"privado": true }. Con "privado" solo viaja en qué cuarto anda: ni título, ni carpeta, ni archivos, ni qué hace.

Sin carpeta propia, una sesión toma el puesto de un supervisor (solo una a la vez; la última que lo pide se lo queda):
  python3 ~/.claude/oficina_aviso.py --monito DragTree        (agrega "privado" al final para no decir qué hace)
"""
import glob
import json
import os
import re
import sys
import tempfile
import time
import urllib.error
import urllib.request

CADA = 15  # segundos mínimos entre avisos (salvo al terminar)
QUE = {
    "Read": ("biblioteca", "Leyendo {f}"), "Grep": ("biblioteca", "Buscando en el código"),
    "Glob": ("biblioteca", "Buscando archivos"), "Write": ("escritorio", "Creando {f}"),
    "Edit": ("escritorio", "Editando {f}"), "NotebookEdit": ("escritorio", "Editando {f}"),
    "WebSearch": ("internet", "Buscando en internet"), "WebFetch": ("internet", "Leyendo una página"),
    "Agent": ("sala de juntas", "Pidiendo ayuda a un ayudante"), "Task": ("sala de juntas", "Pidiendo ayuda a un ayudante"),
    "EnterPlanMode": ("centro de pensado", "Planeando"), "ExitPlanMode": ("centro de pensado", "Planeando"),
    "TodoWrite": ("centro de pensado", "Organizando pendientes"),
}


def config():
    c = {}
    try:
        with open(os.path.expanduser("~/.claude/oficina_relevo.json"), encoding="utf-8") as f:
            c = json.load(f)
    except Exception:
        pass
    return {
        "url": (os.environ.get("OFICINA_RELEVO_URL") or c.get("url") or "").rstrip("/"),
        "llave": os.environ.get("OFICINA_RELEVO_LLAVE") or c.get("llave") or "",
        "equipo": os.environ.get("OFICINA_EQUIPO") or c.get("equipo") or "",
        "dispositivo": os.environ.get("OFICINA_DISPOSITIVO") or c.get("dispositivo") or (
            "nube" if os.environ.get("CLAUDE_CODE_REMOTE_SDK_URL") or os.environ.get("CLAUDE_CODE_REMOTE") == "true" else "laptop"),  # los hilos de un proyecto solo traen la segunda
    }


def ficha_fija(d):
    """La ficha .claude/oficina.json de la carpeta donde se abrió la sesión, si tiene."""
    for base in (os.environ.get("CLAUDE_PROJECT_DIR"), d.get("cwd")):
        ruta = os.path.join(str(base or ""), ".claude", "oficina.json")
        if not base or not os.path.exists(ruta):
            continue
        try:
            with open(ruta, encoding="utf-8-sig") as f:
                x = json.load(f)
            if x.get("id") and x.get("nombre"):
                return {"id": str(x["id"]), "nombre": str(x["nombre"]), "privado": x.get("privado") is not False}
        except Exception:
            pass
        return {"callar": True}  # hay ficha pero está mal escrita: mejor no avisar nada que publicar de más
    return {}


MONITOS = {"dragtree": {"id": "ses-dragtree", "nombre": "DragTree"}}  # los puestos que puede tomar una sesión


def clave(sesion):
    return re.sub(r"[^A-Za-z0-9]", "", str(sesion or ""))[:12]


def archivo_puesto():
    return os.path.expanduser("~/.claude/oficina_monito.json")


def leer_puesto():
    try:
        with open(archivo_puesto(), encoding="utf-8") as f:
            x = json.load(f)
        return x if x.get("sesion") and x.get("id") and x.get("nombre") else {}
    except Exception:
        return {}


def guardar_puesto(x):
    with open(archivo_puesto(), "w", encoding="utf-8") as f:
        json.dump(x, f, ensure_ascii=False)


def puesto(d):
    """El puesto de supervisor de esta sesión, si lo tomó. Si limpia su conversación (/clear) cambia de número: se lo lleva."""
    x, ses, ev = leer_puesto(), clave(d.get("session_id")), d.get("hook_event_name")
    if not x or not ses:
        return {}
    if x["sesion"] == ses:
        if ev == "SessionEnd" and d.get("reason") == "clear":
            guardar_puesto(dict(x, limpio=time.time(), carpeta=d.get("cwd")))
    elif ev == "SessionStart" and d.get("source") == "clear" and time.time() - (x.get("limpio") or 0) < 60 and x.get("carpeta") == d.get("cwd"):
        guardar_puesto({"sesion": ses, "id": x["id"], "nombre": x["nombre"], "privado": x.get("privado") is True})
    else:
        return {}
    return {"id": x["id"], "nombre": x["nombre"], "privado": x.get("privado") is True, "puesto": True}


def tomar_puesto(nombre, privado):
    """Lo corre la propia sesión. Dice en palabras claras si quedó o qué falta."""
    m, ses, c = MONITOS.get(re.sub(r"\W", "", nombre).lower()), clave(os.environ.get("CLAUDE_CODE_SESSION_ID")), config()
    if not m:
        return "OJO: no existe el puesto «%s»." % nombre
    if not ses:
        return "OJO: no pude saber cuál es esta sesión (falta CLAUDE_CODE_SESSION_ID). Hay que correrlo desde la sesión misma."
    guardar_puesto(dict(m, sesion=ses, privado=privado))
    if not c["url"]:
        return "OJO: el puesto quedó apartado, pero falta la dirección de la oficina en oficina_relevo.json."
    try:
        enviar(c, {"id": "ses-" + ses, "quitar": True})  # se va su monito de visitante
        aviso = {"id": m["id"], "nombre": m["nombre"], "titulo": m["nombre"], "area": "escritorio", "actividad": "Trabajando" if privado else "Tomando mi puesto",
                 "estado": "trabajando", "modo": "normal", "dispositivo": c["dispositivo"], "origen": c["dispositivo"], "equipo": c["equipo"]}
        enviar(c, aviso)
    except urllib.error.HTTPError as e:
        return "OJO: la oficina no aceptó la llave." if e.code in (401, 403) else "OJO: la oficina contestó con el error %d." % e.code
    except Exception:
        return "OJO: no hubo conexión con la oficina. El puesto quedó apartado; se verá en el siguiente aviso."
    return "Listo: esta sesión ya es %s en la oficina." % m["nombre"]


PRIVADO = {"biblioteca": "Leyendo", "internet": "Buscando en internet", "sala de juntas": "Coordinando a sus agentes",
           "centro de pensado": "Planeando"}


SALUDO = re.compile(r"^(?:hola|oye|hey|ey|bueno|buenas(?: tardes| noches)?|buenos d[ií]as|qu[eé] (?:onda|tal|hubo)|c[oó]mo est[aá]s|ok|a ver|mira|"
                    r"claude|cloud|claudio|porfa(?:vor|s)?|por favor)\b[\W_]*", re.I)
RODEO = re.compile(r"^(?:se me hace|me gustar[ií]a|me puedes|quisiera|quiero|necesito|puedes|podr[ií]as|ay[uú]dame|vamos|hay|tengo una (?:duda|pregunta)|"
                   r"una (?:duda|pregunta)|creo|pues|primero|que|a|con|de|sobre|es)\b[\W_]*", re.I)


def sin_saludo(texto):
    """'Oye, Claude, me gustaría que revises la tarea' -> 'Revises la tarea'. Si era puro saludo, ''."""
    t = re.sub(r"^[\W_]+", "", " ".join(str(texto or "").split()))
    for r in (SALUDO, RODEO):
        while r.match(t):
            t = r.sub("", t, count=1)
    return t[:1].upper() + t[1:]


# En la nube el título de la conversación no queda en la máquina: se le pide a la sesión que diga su tema (una vez, y otra si se le pasó).
PEDIR_TEMA = ("Oficina virtual del usuario: el monito de esta conversación lleva como nombre su tema principal. Cuando sepas de qué "
              "trata, corre: python3 ~/.claude/oficina_aviso.py --tema \"TEMA\" (de 2 a 4 palabras en español, p. ej. \"Tarea de "
              "álgebra\"). Sale en una página pública: sin datos personales. Si luego cambia el tema principal, córrelo otra vez. "
              "No hace falta comentarlo.")


# Proyectos cuyo coordinador tiene monito jefe en la oficina (config/oficina.json, "hilos"). Solo de estos sale el nombre.
CON_JEFE = ("DelTrack",)
PEDIR_PROYECTO = " Si esta conversación es un hilo de un proyecto, agrega al final --proyecto \"NOMBRE DEL PROYECTO\"."
DESPERTAR = re.compile(r'<wake reason="[^"]*"[^>]*>\s*<project id="chan_\w+" name="([^"]+)"')


def proyecto_con_jefe(nombre):
    return next((p for p in CON_JEFE if p.lower() == str(nombre or "").strip().lower()), None)


def archivo_hilo(sesion):
    return archivo_tema(sesion).replace("oficina_tema_", "oficina_hilo_")


def leer_hilo(sesion):
    try:
        with open(archivo_hilo(sesion), encoding="utf-8") as f:
            return proyecto_con_jefe(f.read())
    except Exception:
        return None


def hilo_del_transcript(ruta):
    """De qué proyecto es este hilo, sacado del primer mensaje que le llegó."""
    try:
        with open(ruta, encoding="utf-8", errors="ignore") as f:
            h = re.search(r'<project id=\\?"chan_\w+\\?" name=\\?"([^"\\]+)', f.read(400_000))
        return proyecto_con_jefe(h.group(1)) if h else None
    except Exception:
        return None


def archivo_tema(sesion):
    ses = re.sub(r"[^A-Za-z0-9]", "", str(sesion or ""))[:12] or "x"
    return os.path.join(tempfile.gettempdir(), "oficina_tema_%s.txt" % ses)  # aparte: el aviso reescribe el otro archivo


def leer_tema(sesion):
    try:
        with open(archivo_tema(sesion), encoding="utf-8") as f:
            return corto(f.read(), 6, 40) or None
    except Exception:
        return None


# Lo que se deja prendido (un servidor de pruebas, ver un registro) no es trabajo: nunca termina.
NO_TERMINA = re.compile(r"http\.server|\btail\b[^|;&]* -\w*[fF]|--watch\b|(?:^|[\s;&|])watch |\bngrok\b|\b(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?(?:dev|start|serve|preview)\b|"
                        r"\b(?:vite|next dev|live-server|uvicorn|flask run|runserver|jupyter)\b", re.I)


def en_segundo_plano(d):
    """Lo que la sesión dejó corriendo al cerrar su turno (un video procesándose, sus agentes…): (área, qué hace). None si no dejó nada."""
    lista = [x for x in d.get("background_tasks") or [] if isinstance(x, dict)
             and str(x.get("status") or "running").lower() in ("running", "pending", "queued", "in_progress")]
    procesos = [x for x in lista if x.get("type") in ("shell", "workflow", "cloud session", "MCP task")
                and not NO_TERMINA.search(str(x.get("command") or ""))]
    if procesos:
        que = str(procesos[-1].get("description") or procesos[-1].get("name") or "").strip()
        return "escritorio", "Procesando: " + que if que else "Procesando en segundo plano"
    if any(x.get("type") == "subagent" for x in lista):
        return "sala de juntas", "Coordinando a sus agentes"
    return None


def corto(texto, palabras=10, letras=60):
    t = " ".join(str(texto or "").split()[:palabras])
    return t if len(t) <= letras else t[:letras - 1] + "…"


ESFUERZO = [None]  # el esfuerzo con el que corre la sesión (low, medium, high, xhigh, max), leído junto con el modelo


def titulo_y_modelo(ruta):
    """El título de la sesión y el modelo, sacados del final del transcript."""
    if not ruta:
        return None, None
    try:
        with open(ruta, "rb") as f:
            f.seek(0, 2)
            f.seek(max(0, f.tell() - 2_000_000))
            cola = f.read().decode("utf-8", "ignore")
    except Exception:
        return None, None
    titulo = None
    for clave in ("customTitle", "aiTitle"):
        h = re.findall(r'"%s"\s*:\s*"((?:[^"\\]|\\.)*)"' % clave, cola)
        if h:
            try:
                titulo = json.loads('"' + h[-1] + '"').strip() or None
            except Exception:
                titulo = None
            if titulo:
                break
    m = [x for x in re.findall(r'"model"\s*:\s*"([^"]+)"', cola) if not x.startswith("<")]
    modelo = next((x for x in ("haiku", "sonnet", "opus", "fable") if m and x in m[-1].lower()), None)
    e = re.findall(r'"effort"\s*:\s*"([a-z]+)"', cola)
    ESFUERZO[0] = e[-1] if e else (os.environ.get("CLAUDE_EFFORT") or "").lower() or None
    return titulo, modelo


def enviar(c, aviso):
    # En la nube la llave la pone el proxy (cambia este relleno por la de verdad); en la laptop va en la configuración
    cabeceras = {"Content-Type": "application/json", "User-Agent": "oficina-aviso",
                 "Authorization": "Bearer " + (c["llave"] or "proxy-injected")}
    req = urllib.request.Request(c["url"] + "/aviso", data=json.dumps(aviso).encode("utf-8"), headers=cabeceras, method="POST")
    urllib.request.urlopen(req, timeout=8).read()


def archivo_agente(ses, agente="*"):
    return os.path.join(tempfile.gettempdir(), "oficina_agente_%s_%s.json" % (ses, agente))


def registro_de_agente(transcript, agente):
    """Lo que Claude Code guarda de un agente (subagente): (su ficha, la ruta de su conversación)."""
    base = re.sub(r"\.jsonl$", "", str(transcript or ""))
    if "subagents" in base.replace("\\", "/").split("/"):
        base = re.split(r"[\\/]subagents[\\/]", base)[0]
    if not base:
        return {}, None
    h = glob.glob(os.path.join(glob.escape(base), "subagents", "**", "agent-%s.meta.json" % glob.escape(agente)), recursive=True)
    if not h:
        return {}, None
    try:
        with open(h[0], encoding="utf-8") as f:
            return json.load(f), h[0][:-len(".meta.json")] + ".jsonl"
    except Exception:
        return {}, None


def ya_termino(meta, ruta):
    """True si el agente ya acabó, o si lleva mucho sin escribir nada."""
    if meta.get("finished") is True:
        return True
    try:
        if time.time() - os.path.getmtime(ruta) > 25 * 60:
            return True
        with open(ruta, "rb") as f:
            f.seek(0, 2)
            f.seek(max(0, f.tell() - 200_000))
            ultima = f.read().decode("utf-8", "ignore").strip().split("\n")[-1]
        x = json.loads(ultima)
        return x.get("type") == "assistant" and (x.get("message") or {}).get("stop_reason") == "end_turn"
    except Exception:
        return False


def quitar_agentes(c, propio, ses, transcript, todos=False, solo=None):
    """Saca de la oficina a los agentes de esta sesión que ya terminaron."""
    for ruta in glob.glob(archivo_agente(glob.escape(ses), solo or "*")):
        agente = os.path.basename(ruta)[len("oficina_agente_%s_" % ses):-len(".json")]
        if not (todos or solo or ya_termino(*registro_de_agente(transcript, agente))):
            continue
        try:
            os.remove(ruta)
        except OSError:
            continue  # otro aviso ya lo quitó
        enviar(c, {"id": "%s~%s" % (propio, agente[:16]), "quitar": True})


def avisar_agente(c, d, propio, ses, area, actividad, privado):
    """Cada agente sale como su propio monito, con su encargo por nombre: la oficina lo sienta donde le toca según su trabajo."""
    agente = re.sub(r"[^A-Za-z0-9_-]", "", str(d.get("agent_id")))
    ruta = archivo_agente(ses, agente)
    try:
        if time.time() - os.path.getmtime(ruta) < CADA:
            return
    except OSError:
        pass
    with open(ruta, "w", encoding="utf-8") as f:
        f.write("{}")
    meta, charla = registro_de_agente(d.get("transcript_path"), agente)
    encargo = "" if privado else str(meta.get("description") or "")
    _, modelo = titulo_y_modelo(charla)
    aviso = {"id": "%s~%s" % (propio, agente[:16]), "nombre": corto(encargo, 5, 24) or "Agente", "titulo": corto(encargo, 14, 90),
             "area": area, "actividad": corto(actividad), "estado": "trabajando", "dispositivo": c["dispositivo"], "origen": c["dispositivo"]}
    modelo = modelo or next((x for x in ("haiku", "sonnet", "opus", "fable") if x in str(meta.get("model")).lower()), None)
    if modelo:
        aviso["modelo"] = modelo
    if ESFUERZO[0]:
        aviso["esfuerzo"] = ESFUERZO[0]
    if c["equipo"]:
        aviso["equipo"] = c["equipo"]
    enviar(c, aviso)


def main():
    c = config()
    if not c["url"]:
        return
    if os.environ.get("CLAUDE_CODE_SESSION_ATTENDED") == "0":
        return  # una tarea programada (Nitro, Pole, el mensajero…): ya sale en la oficina como su monito
    d = json.loads(sys.stdin.buffer.read().decode("utf-8-sig", "replace") or "{}")
    fija = ficha_fija(d)
    if fija.get("callar"):
        return
    fija = fija or puesto(d)
    de_ayudante = bool(d.get("agent_id"))  # lo hace un ayudante (subagente): no sale como monito aparte, se anota en su sesión
    ses = re.sub(r"[^A-Za-z0-9]", "", str(d.get("session_id") or "x"))[:12] or "x"
    propio = fija.get("id") or "ses-" + ses
    guarda = os.path.join(tempfile.gettempdir(), "oficina_aviso_%s.json" % ses)
    try:
        with open(guarda, encoding="utf-8") as f:
            g = json.load(f)
    except Exception:
        g = {"enviado": 0}

    ev, tool, inp = d.get("hook_event_name"), d.get("tool_name") or "", d.get("tool_input") or {}
    if fija.get("puesto") and not g.get("mudado"):  # por si un aviso de antes de tomar el puesto llegó tarde: que no salga dos veces
        enviar(c, {"id": "ses-" + ses, "quitar": True})
        g["mudado"] = True
    if ev == "SessionEnd" and not de_ayudante:  # la sesión se cerró: su monito se va de la oficina
        quitar_agentes(c, propio, ses, None, todos=True)
        enviar(c, {"id": propio, "quitar": True})
        return
    if ev == "SubagentStop":  # un agente terminó: su monito se va (si este aviso no está puesto, se nota en el siguiente)
        if de_ayudante:
            quitar_agentes(c, propio, ses, None, solo=re.sub(r"[^A-Za-z0-9_-]", "", str(d["agent_id"])))
        return
    if os.environ.get("CLAUDE_CODE_PROJECTS_SESSION") and not fija and not g.get("hilo"):
        g["hilo"] = leer_hilo(d.get("session_id")) or hilo_del_transcript(d.get("transcript_path"))
        if ev == "SessionStart" and not g["hilo"]:
            return  # un hilo recién abierto: todavía no sabe de qué proyecto es. Avisa en cuanto le llegue su primer mensaje
    area, actividad, estado, urgente, archivo = "escritorio", "Trabajando", "trabajando", False, None
    if de_ayudante and ev != "PreToolUse":
        return
    # Cerró su turno pero dejó algo corriendo: sigue trabajando hasta que eso acabe (la sesión se despierta sola y vuelve a avisar)
    fondo = en_segundo_plano(d) if ev == "Stop" else None
    if ev == "Notification" and d.get("notification_type") == "idle_prompt" and time.time() - (g.get("fondo") or 0) < 3 * 3600:
        return
    if not de_ayudante and ev != "Notification":
        g["fondo"] = time.time() if fondo else 0
    if ev == "PreToolUse":
        ruta = inp.get("file_path") or inp.get("notebook_path") or ""
        nombre = os.path.basename(str(ruta).replace("\\", "/")) if ruta else "un archivo"
        if tool in QUE:
            area, actividad = QUE[tool][0], QUE[tool][1].format(f=nombre)
        elif tool == "Bash":
            actividad = inp.get("description") or "Usando la terminal"
        elif tool == "Workflow":
            g["ultra"] = True
            actividad = "Trabajando en modo Ultra"
        elif tool.startswith("mcp__") and re.search(r"blender|3d(?![a-z0-9])|glb", tool, re.I):  # modelar en 3D (Blender o el 3D de Higgsfield): Área de Diseño 3D
            area, actividad = "diseno 3d", "Modelando en 3D"
        elif tool.startswith("mcp__") and "higgsfield" in tool.split("__")[1].lower():  # su estación en el Área de Dibujo y Diseño
            area, actividad = "centro de diseno", "Creando con Higgsfield"
        if tool in ("Write", "Edit", "NotebookEdit") and ruta:
            archivo = {"nombre": nombre, "tipo": "creado" if tool == "Write" else "editado"}
    elif ev == "UserPromptSubmit":
        actividad, g["ultra"] = "Leyendo el mensaje", False
        texto = str(d.get("prompt") or "").strip()
        despierta = DESPERTAR.search(texto)  # un hilo de proyecto: cada mensaje le llega diciendo de qué proyecto es
        if despierta and proyecto_con_jefe(despierta.group(1)):
            g["hilo"] = proyecto_con_jefe(despierta.group(1))
        if not g.get("primer") and texto and not (texto.startswith("<") or texto.startswith("A message from this project")):
            g["primer"] = corto(sin_saludo(texto), 5, 40)  # por si la sesión no tiene título: sus primeras palabras
    elif fondo:
        area, actividad, urgente = fondo[0], fondo[1], True
    elif ev in ("Stop", "SessionStart", "SessionEnd") or (ev == "Notification" and d.get("notification_type") == "idle_prompt"):
        area, actividad, estado, urgente, g["ultra"] = "descanso", "Esperando instrucciones", "esperando", True, False
    elif ev == "Notification":
        actividad, estado = "Esperando permiso", "esperando"
    else:
        return

    if fija.get("privado"):
        archivo = None
        if ev == "PreToolUse":
            if tool == "Bash" and "supervisar.py" in str(inp.get("command") or ""):
                area, actividad = "sala de juntas", "Supervisando las sesiones"
            else:
                actividad = PRIVADO.get(area, "Trabajando")
        elif fondo:
            actividad = PRIVADO.get(area, "Procesando en segundo plano")

    if de_ayudante:
        avisar_agente(c, d, propio, ses, area, actividad, fija.get("privado"))
    # Cerró su turno sin dejar agentes corriendo: ya todos acabaron (en los hilos de un proyecto no hay otra forma de saberlo)
    tareas = d.get("background_tasks")  # si la versión de Claude Code no las manda, no se sabe: se queda como estaba
    acabaron = ev == "Stop" and isinstance(tareas, list) and not any(
        isinstance(x, dict) and x.get("type") == "subagent" and str(x.get("status") or "running").lower() in ("running", "pending", "queued", "in_progress") for x in tareas)
    quitar_agentes(c, propio, ses, d.get("transcript_path"), todos=acabaron)
    if de_ayudante:      # también va como dato de la sesión: ella sigue "coordinando" (lo usan los equipos de DragTree y Calleros)
        g["ayudante"] = {"actividad": corto(actividad), "area": area, "visto": time.time()}
        area, actividad, archivo = g.get("area") or "sala de juntas", g.get("actividad") or "Coordinando a su ayudante", None
    elif estado == "trabajando":
        g["area"], g["actividad"] = area, actividad
    else:
        g.pop("ayudante", None)
    tema = leer_tema(d.get("session_id"))
    if c["dispositivo"] == "nube" and not (tema or fija or de_ayudante or g.get("titulo")) and (
            g.get("pedido", 0) < 2 if ev == "UserPromptSubmit" else ev == "PreToolUse" and not g.get("pedido")):
        g["pedido"] = g.get("pedido", 0) + 1
        pedir = PEDIR_TEMA + (PEDIR_PROYECTO if os.environ.get("CLAUDE_CODE_PROJECTS_SESSION") and not g.get("hilo") else "")
        print(json.dumps({"hookSpecificOutput": {"hookEventName": ev, "additionalContext": pedir}}, ensure_ascii=False))

    if not urgente and time.time() - g.get("enviado", 0) < CADA:
        with open(guarda, "w", encoding="utf-8") as f:
            json.dump(g, f, ensure_ascii=False)
        return
    titulo, modelo = titulo_y_modelo(d.get("transcript_path"))
    g["titulo"], g["modelo"] = titulo or g.get("titulo"), modelo or g.get("modelo")
    carpeta = os.path.basename(str(d.get("cwd") or "").replace("\\", "/"))
    if carpeta.lower() in ("user", "root", "home", "workspace", "tmp", ""):
        carpeta = ""  # una sesión sin repositorio en la nube: la carpeta no dice nada
    hilo = None if fija else leer_hilo(d.get("session_id")) or g.get("hilo")
    # A un hilo la carpeta no le sirve de nombre (todos abren el mismo repositorio); su "proyecto" dice quién es su jefe
    nombre = g["titulo"] or tema or ("Hilo nuevo" if hilo else carpeta or sin_saludo(g.get("primer")) or "Sesión nueva")
    if hilo:
        carpeta = hilo
    if fija:
        nombre = fija["nombre"]
    if fija.get("privado"):
        carpeta = ""
    aviso = {"id": propio, "nombre": corto(nombre, 6, 18), "titulo": corto(nombre, 12, 60),
             "proyecto": carpeta,
             "area": area, "actividad": corto(actividad), "estado": estado,
             # "segundo plano" le dice a la página que no va a haber avisos nuevos hasta que termine
             "modo": "normal" if estado != "trabajando" else " ".join([m for m in ("ultra" if g.get("ultra") else "", "segundo plano" if g.get("fondo") else "") if m]) or "normal",
             "dispositivo": c["dispositivo"], "origen": c["dispositivo"]}
    if g.get("modelo"):
        aviso["modelo"] = g["modelo"]
    g["esfuerzo"] = ESFUERZO[0] or g.get("esfuerzo")
    if g.get("esfuerzo"):
        aviso["esfuerzo"] = g["esfuerzo"]
    ay = g.get("ayudante")
    if ay and estado == "trabajando" and time.time() - ay.get("visto", 0) < 180:
        aviso["ayudante_actividad"], aviso["ayudante_area"] = ay["actividad"], ay["area"]
    if c["equipo"]:
        aviso["equipo"] = c["equipo"]
    if archivo:
        aviso["archivo"] = archivo
    enviar(c, aviso)
    g["enviado"] = time.time()
    with open(guarda, "w", encoding="utf-8") as f:
        json.dump(g, f, ensure_ascii=False)


if __name__ == "__main__":
    try:
        if len(sys.argv) > 2 and sys.argv[1] == "--tema":  # lo corre la propia sesión, con el tema de la conversación
            with open(archivo_tema(os.environ.get("CLAUDE_CODE_SESSION_ID")), "w", encoding="utf-8") as f:
                f.write(sys.argv[2])
            if "--proyecto" in sys.argv[3:-1]:
                jefe = proyecto_con_jefe(sys.argv[sys.argv.index("--proyecto", 3) + 1])
                if jefe:
                    with open(archivo_hilo(os.environ.get("CLAUDE_CODE_SESSION_ID")), "w", encoding="utf-8") as f:
                        f.write(jefe)
            print("Tema guardado.")
        elif len(sys.argv) > 2 and sys.argv[1] == "--monito":
            if hasattr(sys.stdout, "reconfigure"):
                sys.stdout.reconfigure(encoding="utf-8")
            try:
                print(tomar_puesto(sys.argv[2], "privado" in sys.argv[3:]))
            except Exception as e:
                print("OJO: no se pudo guardar el puesto (%s)." % type(e).__name__)
        else:
            main()
    except Exception:
        pass
    sys.exit(0)
