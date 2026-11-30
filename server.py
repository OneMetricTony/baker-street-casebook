"""Baker Street Casebook: a voice companion for Sherlock Holmes Consulting Detective.

Reads the case aloud with a different voice per character, lets the players talk to the people
they have met (push to talk, local Whisper speech recognition, Claude playing the character),
logs the leads followed, and runs the closing questions and scoring.

  .venv\\Scripts\\python.exe server.py            serve on 127.0.0.1:8790 (Tailscale gives it HTTPS on :8443)

Voices: Microsoft neural voices through edge-tts (free, needs internet), or Chatterbox cloning through the
house voice service on 127.0.0.1:8766 (its /render endpoint) for any character whose voice is {"engine": "clone"}.
Case files: cases/<id>/case.json  (format: see cases/README.md)
"""
import asyncio
import hashlib
import json
import os
import re
import shutil
import subprocess
import tempfile
import threading
import time
import urllib.parse
import urllib.request
from collections import OrderedDict
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
CASES = os.path.join(HERE, "cases")
AUDIO = os.path.join(HERE, "audio_cache")
SAVES = os.path.join(HERE, "saves")
WEB = os.path.join(HERE, "web")
PORT = int(os.environ.get("SHERLOCK_PORT", 8790))
HOUSE_VOICE = "http://127.0.0.1:8766/render"
NPC_MODEL = os.environ.get("SHERLOCK_NPC_MODEL", "haiku")
JUDGE_MODEL = os.environ.get("SHERLOCK_JUDGE_MODEL", "sonnet")
MAX_LIVE_NPCS = 5
EMPTY_MCP = os.path.join(HERE, "empty_mcp.json")

DEFAULT_VOICES = {
    "narrator": {"engine": "edge", "voice": "en-GB-RyanNeural", "rate": "-8%", "pitch": "-4Hz"},
}


def log(*a):
    print(time.strftime("%H:%M:%S"), *a, flush=True)


# ---------------------------------------------------------------- cases and saves

def list_cases():
    out = []
    for d in sorted(os.listdir(CASES)):
        f = os.path.join(CASES, d, "case.json")
        if os.path.exists(f):
            c = json.load(open(f, encoding="utf-8"))
            out.append({"id": d, "title": c.get("title", d), "subtitle": c.get("subtitle", ""),
                        "campaign": c.get("campaign", ""), "order": c.get("order", 99)})
    return sorted(out, key=lambda c: (c["campaign"], c["order"], c["title"]))


_case_cache = {}


def load_case(cid):
    cid = re.sub(r"[^\w-]", "", cid)
    f = os.path.join(CASES, cid, "case.json")
    m = os.path.getmtime(f)
    if cid not in _case_cache or _case_cache[cid][0] != m:
        c = json.load(open(f, encoding="utf-8"))
        c["id"] = cid
        c.setdefault("characters", {})
        c.setdefault("locations", {})
        c["_index"] = {norm_code(k): k for k in c["locations"]}
        for k, loc in c["locations"].items():
            for a in loc.get("aliases", []):
                c["_index"][norm_code(a)] = k
        _case_cache[cid] = (m, c)
    return _case_cache[cid][1]


def norm_code(s):
    """'12 sw', '12SW', 'twelve south west'... -> '12SW'. Names are matched case-insensitively."""
    s = s.upper().replace("SOUTH", "S").replace("NORTH", "N").replace("EAST", "E").replace("WEST", "W")
    return re.sub(r"[^A-Z0-9]", "", s)


def segments(text_or_list):
    """Entry text -> [{"who": key, "text": ...}]. Plain strings are narration; inside a string,
    a line starting with '@key:' is spoken by that character."""
    if isinstance(text_or_list, list):
        out = []
        for s in text_or_list:
            out.extend(segments(s) if isinstance(s, str) else [s])
        return out
    out = []
    for para in re.split(r"\n\s*\n", text_or_list.strip()):
        m = re.match(r"@([\w-]+):\s*(.*)", para, re.S)
        out.append({"who": m.group(1), "text": m.group(2).strip()} if m else {"who": "narrator", "text": para.strip()})
    return [s for s in out if s["text"]]


def save_path(cid):
    os.makedirs(SAVES, exist_ok=True)
    return os.path.join(SAVES, re.sub(r"[^\w-]", "", cid) + ".json")


def load_save(cid):
    p = save_path(cid)
    if os.path.exists(p):
        return json.load(open(p, encoding="utf-8"))
    return {"visited": [], "notes": "", "talks": {}, "answers": {}, "started": time.time()}


def write_save(cid, s):
    tmp = save_path(cid) + ".tmp"
    json.dump(s, open(tmp, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    os.replace(tmp, save_path(cid))


SAVE_LOCK = threading.Lock()


# ---------------------------------------------------------------- voices

def voice_for(case, who):
    if who == "narrator":
        return case.get("narrator_voice") or DEFAULT_VOICES["narrator"]
    ch = case["characters"].get(who, {})
    return ch.get("voice") or DEFAULT_VOICES["narrator"]


def speakable(text):
    text = re.sub(r"[*_#`]", "", text)
    return text.replace("&", " and ").strip()


def render(case, who, text):
    """Text in a character's voice -> mp3 file name in audio_cache (cached by content)."""
    v = voice_for(case, who)
    key = hashlib.sha1(json.dumps([v, text], sort_keys=True).encode()).hexdigest()[:20]
    name = key + ".mp3"
    out = os.path.join(AUDIO, name)
    if os.path.exists(out):
        return name
    os.makedirs(AUDIO, exist_ok=True)
    tmp = out + ".part"
    if v.get("engine") == "clone":
        ref = v.get("ref")
        ref = os.path.join(HERE, ref) if ref and not os.path.isabs(ref) else ref
        body = json.dumps({"text": speakable(text), "out": tmp + ".mp3", "ref": ref}).encode()
        req = urllib.request.Request(HOUSE_VOICE, data=body, headers={"Content-Type": "application/json"})
        res = json.loads(urllib.request.urlopen(req, timeout=300).read())
        if res.get("error"):
            raise RuntimeError("house voice: " + res["error"])
        os.replace(tmp + ".mp3", out)
    else:
        import edge_tts
        comm = edge_tts.Communicate(speakable(text), v.get("voice", "en-GB-RyanNeural"),
                                    rate=v.get("rate", "+0%"), pitch=v.get("pitch", "+0Hz"))
        asyncio.run(comm.save(tmp))
        os.replace(tmp, out)
    return name


_inflight, _inflight_lock = {}, threading.Lock()


def render_async(case, who, text):
    v = voice_for(case, who)
    name = hashlib.sha1(json.dumps([v, text], sort_keys=True).encode()).hexdigest()[:20] + ".mp3"
    with _inflight_lock:
        if name in _inflight or os.path.exists(os.path.join(AUDIO, name)):
            return name
        ev = _inflight[name] = threading.Event()

    def work():
        try:
            render(case, who, text)
        except Exception as e:
            log("render failed:", repr(e))
        finally:
            ev.set()
            with _inflight_lock:
                _inflight.pop(name, None)
    RENDER_POOL.submit(work)
    return name


def wait_audio(name, timeout=90):
    f = os.path.join(AUDIO, name)
    with _inflight_lock:
        ev = _inflight.get(name)
    if ev:
        ev.wait(timeout)
    return f if os.path.exists(f) else None


from concurrent.futures import ThreadPoolExecutor
RENDER_POOL = ThreadPoolExecutor(max_workers=4)


def sentences(text, limit=320):
    parts = [s for s in re.split(r"(?<=[.!?…])[\"”’]?\s+(?=[\"“‘A-Z0-9])", text.strip()) if s]
    out, cur = [], ""
    for s in parts:
        if not out and not cur:
            out.append(s)       # first sentence alone so it starts playing fast
            continue
        if cur and len(cur) + len(s) > limit:
            out.append(cur)
            cur = s
        else:
            cur = (cur + " " + s).strip()
    if cur:
        out.append(cur)
    return out


# ---------------------------------------------------------------- speech recognition

class Ears:
    def __init__(self):
        self.model, self.lock = None, threading.Lock()

    def load(self):
        with self.lock:
            if self.model is None:
                from faster_whisper import WhisperModel
                t = time.time()
                self.model = WhisperModel(os.environ.get("SHERLOCK_WHISPER", "small.en"), device="cpu", compute_type="int8")
                log("whisper ready in %.0fs" % (time.time() - t))

    def hear(self, audio, hints=""):
        self.load()
        tmp = tempfile.mkdtemp(prefix="bsi_in_")
        raw, wav = os.path.join(tmp, "in.bin"), os.path.join(tmp, "in.wav")
        try:
            open(raw, "wb").write(audio)
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", raw, "-ac", "1", "-ar", "16000", wav], check=True)
            with self.lock:
                segs, _ = self.model.transcribe(wav, language="en", beam_size=3, initial_prompt=hints[:800] or None)
                return " ".join(s.text.strip() for s in segs).strip()
        finally:
            shutil.rmtree(tmp, ignore_errors=True)


EARS = Ears()


# ---------------------------------------------------------------- characters (Claude)

class Actor:
    """One long-lived headless Claude process playing one character."""

    def __init__(self, system):
        self.system, self.p, self.lock = system, None, threading.Lock()

    def _start(self):
        self.p = subprocess.Popen(
            ["claude", "-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose",
             "--strict-mcp-config", "--mcp-config", EMPTY_MCP, "--system-prompt", self.system,
             "--model", NPC_MODEL, "--tools", ""],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
            text=True, encoding="utf-8", bufsize=1, cwd=tempfile.gettempdir())

    def ask(self, text):
        with self.lock:
            if self.p is None or self.p.poll() is not None:
                self._start()
            msg = {"type": "user", "message": {"role": "user", "content": [{"type": "text", "text": text}]}}
            self.p.stdin.write(json.dumps(msg) + "\n")
            self.p.stdin.flush()
            for line in self.p.stdout:
                try:
                    obj = json.loads(line)
                except ValueError:
                    continue
                if obj.get("type") == "result":
                    if obj.get("is_error"):
                        raise RuntimeError(str(obj.get("result"))[:300])
                    return (obj.get("result") or "").strip()
            raise RuntimeError("the character's process ended without an answer")

    def stop(self):
        if self.p and self.p.poll() is None:
            self.p.kill()


def one_shot(system, prompt, model):
    p = subprocess.run(["claude", "-p", "--strict-mcp-config", "--mcp-config", EMPTY_MCP, "--system-prompt", system,
                        "--model", model, "--tools", "", "--output-format", "json"],
                       input=prompt, capture_output=True, text=True, encoding="utf-8", cwd=tempfile.gettempdir(),
                       timeout=240)
    obj = json.loads(p.stdout)
    if obj.get("is_error"):
        raise RuntimeError(str(obj.get("result"))[:300])
    return obj.get("result", "")


ACTOR_RULES = """
How to play this part:
- You are {name} in Victorian London, 1880s, in a Sherlock Holmes mystery. Stay in character at all times.
  Never mention being an AI, a game, cards, players or rules.
- The people talking to you are the Baker Street Irregulars, street children who work for Mr Sherlock Holmes,
  led by Wiggins. Treat them as you would plausibly treat ragged but sharp street urchins.
- Your replies are read aloud by a text-to-speech voice. Speak in plain spoken sentences: no stage directions,
  no asterisks, no emoji, no lists. Usually two to four sentences; more only if they ask for a full account.
- What you know is ONLY what is written below under "What happened when the Irregulars met you" and
  "About you". You may repeat, rephrase and colour those facts, show your personality, and answer small talk.
- NEVER invent new clues, names, addresses, times, objects or events that would change the mystery. If asked
  something you do not know, say so in character ("Couldn't tell you, lad"), or deflect as your character would.
- Reveal what you know the way the person would: a guarded person may need coaxing; a friendly one talks freely.
  But do not hold back forever on a fact that is written in your scene if they ask directly and politely.
- Never give the solution to the case, never name the culprit unless your scene text itself does, and never
  suggest which location the children should visit next unless your scene text does.
- Questions reach you through speech recognition and may be slightly garbled; answer the obvious intent.
"""


class Cast:
    def __init__(self):
        self.live = OrderedDict()   # (case, char, knowledge hash) -> Actor
        self.lock = threading.Lock()

    def system_for(self, case, key, save):
        ch = case["characters"][key]
        scenes = []
        for code in save["visited"]:
            loc = case["locations"].get(code)
            if loc and key in loc.get("characters", []):
                text = "\n\n".join(("%s: %s" % (case["characters"].get(s["who"], {}).get("name", s["who"]), s["text"])
                                    if s["who"] != "narrator" else s["text"]) for s in segments(loc["text"]))
                scenes.append("[At %s, %s]\n%s" % (code, loc.get("name", ""), text))
        extra = ch.get("knowledge", "")
        prompt = ("You are %s. %s\n\nAbout you:\n%s\n%s\n\nWhat happened when the Irregulars met you:\n%s\n"
                  % (ch["name"], ch.get("role", ""), ch.get("personality", ""), extra,
                     "\n\n".join(scenes) or "(They have only just met you; you know nothing of the case.)"))
        return prompt + ACTOR_RULES.format(name=ch["name"]) + case.get("actor_notes", "")

    def talk(self, case, key, save, said):
        system = self.system_for(case, key, save)
        history = save["talks"].get(key, [])
        akey = (case["id"], key, hashlib.sha1(system.encode()).hexdigest())
        with self.lock:
            actor = self.live.pop(akey, None)
            fresh = actor is None
            if fresh:
                for k in [k for k in self.live if k[:2] == akey[:2]]:
                    self.live.pop(k).stop()    # this character's knowledge grew: start a new process
                actor = Actor(system)
            self.live[akey] = actor
            while len(self.live) > MAX_LIVE_NPCS:
                self.live.popitem(last=False)[1].stop()
        msg = said
        if fresh and history:
            recap = "\n".join("%s: %s" % ("Irregulars" if h["from"] == "you" else case["characters"][key]["name"], h["text"])
                              for h in history[-12:])
            msg = "(The conversation so far:\n%s\n)\n\nIrregulars: %s" % (recap, said)
        return actor.ask(msg)


CAST = Cast()


TITLES = {"mr", "mrs", "miss", "dr", "sir", "lady", "lord", "the", "inspector", "constable", "sergeant", "signor",
          "madame", "captain", "colonel", "professor", "reverend", "father", "old", "young"}


def route(case, save, said, current):
    """Pick who is being spoken to: a name or alias at the start of what was said wins, else the selected one."""
    met = met_characters(case, save)
    head = said.lower()[:60]
    best = None
    for key in met:
        ch = case["characters"][key]
        words = [w for w in re.findall(r"[a-z']+", ch["name"].lower()) if len(w) > 2 and w not in TITLES]
        for n in [ch["name"]] + ch.get("aliases", []) + words:
            m = re.search(r"\b%s\b" % re.escape(n.lower()), head)
            if m and (best is None or m.start() < best[0]):
                best = (m.start(), key)
    return best[1] if best else current


def met_characters(case, save):
    met = []
    for code in save["visited"]:
        for k in case["locations"].get(code, {}).get("characters", []):
            if k in case["characters"] and k not in met:
                met.append(k)
    for k, ch in case["characters"].items():
        if ch.get("always") and k not in met:
            met.append(k)
    return met


# ---------------------------------------------------------------- API

def public_case(case, save):
    """What the browser may see: no unvisited entries, no answers, no solution."""
    chars = {k: {kk: ch.get(kk) for kk in ("name", "role", "portrait", "color")}
             for k, ch in case["characters"].items()}
    visited = [{"code": c, "name": case["locations"][c].get("name", ""),
                "segments": segments(case["locations"][c]["text"]),
                "characters": case["locations"][c].get("characters", [])}
               for c in save["visited"] if c in case["locations"]]
    closed = save.get("closed")
    return {
        "id": case["id"], "title": case.get("title"), "subtitle": case.get("subtitle", ""),
        "intro": segments(case.get("intro", "")), "characters": chars, "visited": visited,
        "met": met_characters(case, save), "notes": save.get("notes", ""), "talks": save.get("talks", {}),
        "directory": case.get("directory", []), "questions": [{"q": q["q"], "points": q.get("points", 0)}
                                                            for q in case.get("questions", [])],
        "answers": save.get("answers", {}), "closed": closed,
        "solution": segments(case.get("solution", "")) if closed else [],
        "official": [{"answer": q.get("answer", ""), "points": q.get("points", 0)} for q in case.get("questions", [])]
        if closed else [],
        "holmes_leads": case.get("holmes_leads") if closed else None,
        "map_url": case.get("map_url", ""),
    }


def api(path, body, raw=None):
    if path == "/cases":
        return {"cases": list_cases()}
    cid = body.get("case") or ""
    case = load_case(cid)
    with SAVE_LOCK:
        save = load_save(case["id"])
    if path == "/state":
        return public_case(case, save)
    if path == "/visit":
        code = case["_index"].get(norm_code(body.get("code", "")))
        if not code:
            return {"error": "Nothing at %s. Check the directory or the map for the right number." % body.get("code", "")}
        with SAVE_LOCK:
            save = load_save(case["id"])
            if code not in save["visited"]:
                save["visited"].append(code)
                write_save(case["id"], save)
        return {"code": code, "state": public_case(case, save)}
    if path == "/notes":
        with SAVE_LOCK:
            save = load_save(case["id"])
            save["notes"] = body.get("notes", "")[:20000]
            write_save(case["id"], save)
        return {"ok": True}
    if path == "/speak":
        # one segment's audio: {"who": key, "text": ...} -> list of clip names, one per sentence group
        who = body.get("who", "narrator")
        if who != "narrator" and who not in case["characters"]:
            who = "narrator"
        # names are known up front; rendering runs in the background and GET /audio waits for each file
        return {"clips": [render_async(case, who, s) for s in sentences(body.get("text", ""))]}
    if path == "/talk":
        said = (body.get("text") or "").strip()
        heard = None
        if raw is not None:
            names = ", ".join(case["characters"][k]["name"] for k in met_characters(case, save))
            heard = said = EARS.hear(raw, "Victorian London. Wiggins, Sherlock Holmes. " + names)
            log("heard:", said)
        if not said:
            return {"error": "I did not catch any words.", "heard": heard}
        key = route(case, save, said, body.get("who"))
        if key not in met_characters(case, save):
            return {"error": "You have not met that person yet.", "heard": heard}
        reply = CAST.talk(case, key, save, said)
        log("%s: %s" % (key, reply))
        with SAVE_LOCK:
            save = load_save(case["id"])
            t = save["talks"].setdefault(key, [])
            t.append({"from": "you", "text": said})
            t.append({"from": key, "text": reply})
            write_save(case["id"], save)
        return {"who": key, "heard": heard, "reply": reply}
    if path == "/answer":
        heard = None
        text = body.get("text", "")
        if raw is not None:
            heard = text = EARS.hear(raw, "Victorian London.")
        with SAVE_LOCK:
            save = load_save(case["id"])
            save["answers"][str(body.get("i"))] = text
            write_save(case["id"], save)
        return {"heard": heard, "text": text}
    if path == "/close":
        with SAVE_LOCK:
            save = load_save(case["id"])
            save["closed"] = {"time": time.time(), "leads": len(save["visited"]), "marks": judge(case, save)}
            write_save(case["id"], save)
        return public_case(case, save)
    if path == "/reset":
        with SAVE_LOCK:
            if os.path.exists(save_path(case["id"])):
                os.replace(save_path(case["id"]), save_path(case["id"]) + ".%d.bak" % time.time())
        return public_case(case, load_save(case["id"]))
    return {"error": "unknown request"}


def judge(case, save):
    qs = case.get("questions", [])
    if not qs:
        return []
    lines = []
    for i, q in enumerate(qs):
        lines.append("Q%d (%s pts): %s\nOfficial answer: %s\nPlayers answered: %s\n"
                     % (i + 1, q.get("points", 0), q["q"], q.get("answer", ""), save["answers"].get(str(i), "") or "(blank)"))
    system = ("You mark answers in a detective board game. For each question decide if the players' answer matches "
              "the official answer in substance (spelling, wording and speech-recognition errors do not matter; a "
              "vague or partly right answer earns nothing unless it names the key fact). Reply with JSON only: "
              "[{\"q\":1,\"correct\":true,\"why\":\"short reason\"}, ...]")
    try:
        out = one_shot(system, "\n".join(lines), JUDGE_MODEL)
        marks = json.loads(re.search(r"\[.*\]", out, re.S).group(0))
        return [{"correct": bool(m.get("correct")), "why": m.get("why", "")} for m in marks][:len(qs)]
    except Exception as e:
        log("judge failed:", e)
        return [{"correct": None, "why": "Mark this one yourselves."} for _ in qs]


MIME = {".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png",
        ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".mp3": "audio/mpeg", ".webp": "image/webp",
        ".json": "application/json"}


class Handler(BaseHTTPRequestHandler):
    def _send(self, code, data, ctype="application/json", cache="no-store"):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", cache)
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        path = self.path.split("?")[0]
        if path.startswith("/audio/"):
            f = wait_audio(os.path.basename(path))
            if f:
                return self._send(200, open(f, "rb").read(), "audio/mpeg", "max-age=86400")
            return self._send(404, b"")
        if path.startswith("/case-files/"):   # portraits and maps inside a case folder
            rel = os.path.normpath(path[len("/case-files/"):]).replace("\\", "/")
            f = os.path.join(CASES, rel)
            if ".." not in rel and os.path.isfile(f) and os.path.splitext(f)[1].lower() in (".png", ".jpg", ".webp", ".svg"):
                return self._send(200, open(f, "rb").read(), MIME[os.path.splitext(f)[1].lower()], "max-age=3600")
            return self._send(404, b"")
        name = "index.html" if path in ("/", "") else os.path.basename(path)
        f = os.path.join(WEB, name)
        if os.path.isfile(f):
            return self._send(200, open(f, "rb").read(), MIME.get(os.path.splitext(f)[1], "application/octet-stream"))
        self._send(404, b"not found", "text/plain")

    def do_POST(self):
        path, _, query = self.path.partition("?")
        try:
            raw = self.rfile.read(int(self.headers.get("Content-Length", 0)))
            if path.startswith("/api/voice/"):     # recorded speech; parameters in the query string
                body = dict(urllib.parse.parse_qsl(query))
                out = api("/" + path[len("/api/voice/"):], body, raw)
            else:
                out = api(path[len("/api"):], json.loads(raw or b"{}"))
        except Exception as e:
            log("error:", repr(e))
            out = {"error": str(e)[:300]}
        self._send(200, json.dumps(out, ensure_ascii=False).encode())

    def log_message(self, *a):
        pass


def main():
    if not os.path.exists(EMPTY_MCP):
        json.dump({"mcpServers": {}}, open(EMPTY_MCP, "w"))
    threading.Thread(target=EARS.load, daemon=True).start()
    log("Baker Street Casebook on http://127.0.0.1:%d" % PORT)
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()


if __name__ == "__main__":
    main()
