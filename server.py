"""Baker Street Casebook: a voice companion for Sherlock Holmes Consulting Detective.

Reads the case aloud with a different voice per character, lets the players talk to the people
they have met (push to talk, local Whisper speech recognition, Claude playing the character),
tracks leads and circled letters, handles accusations, and runs the closing questions and scoring.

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
from concurrent.futures import ThreadPoolExecutor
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
NARRATOR_VOICE = {"engine": "edge", "voice": "en-GB-RyanNeural", "rate": "-8%", "pitch": "-4Hz"}


def log(*a):
    print(time.strftime("%H:%M:%S"), *a, flush=True)


# ---------------------------------------------------------------- cases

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
        c["_index"] = {}
        for k, loc in c["locations"].items():
            if loc.get("accusation"):
                continue        # only reachable by accusing someone
            c["_index"][norm_code(k)] = k
            for a in loc.get("aliases", []):
                c["_index"][norm_code(a)] = k
        _case_cache[cid] = (m, c)
    return _case_cache[cid][1]


def norm_code(s):
    """'12 sw', '12SW', '12 south west' -> '12SW'."""
    s = s.upper().replace("SOUTH", "S").replace("NORTH", "N").replace("EAST", "E").replace("WEST", "W")
    s = s.replace("CENTRAL", "C").replace("CENTRE", "C")
    return re.sub(r"[^A-Z0-9]", "", s)


QUOTE = re.compile(r'("[^"]*"|“[^”]*”)')


def segments(text, start=0):
    """Entry text -> [{"who", "text", "p", "kind"?}].
    Paragraphs are separated by blank lines; "p" numbers the paragraph so the page can group pieces.
      @key: ...     the quoted parts are spoken by that character, the rest by the narrator
      !doc: ...     a typed document (records, ledgers), read by the narrator
      !note: ...    a game instruction shown in red, not read aloud
      !img: file    a picture from the case folder"""
    out, p = [], start
    for para in re.split(r"\n\s*\n", (text or "").strip()):
        para = para.strip()
        if not para:
            continue
        m = re.match(r"!(doc|note|img):\s*(.*)", para, re.S)
        if m:
            out.append({"who": "narrator", "kind": m.group(1), "text": m.group(2).strip(), "p": p})
        else:
            m = re.match(r"@([\w-]+):\s*(.*)", para, re.S)
            if not m:
                out.append({"who": "narrator", "text": para, "p": p})
            else:
                who, body = m.group(1), m.group(2).strip()
                pieces = [s.strip() for s in QUOTE.split(body) if s.strip()]
                if len(pieces) == 1 and not QUOTE.fullmatch(pieces[0]):
                    out.append({"who": who, "text": body, "p": p})
                else:
                    for s in pieces:
                        out.append({"who": who if QUOTE.fullmatch(s) else "narrator", "text": s, "p": p})
        p += 1
    return out


def render_entry(case, code, opt, letters):
    """What reading an entry shows, given the circled letters held when it was read."""
    loc = case["locations"][code]
    letters = set(letters)
    segs, circles, chars = [], [], set(loc.get("characters", []))

    def add(text):
        segs.extend(segments(text, (segs[-1]["p"] + 1) if segs else 0))

    def note(text):
        add("!note: " + text)

    out = {"code": code, "opt": opt, "name": loc.get("name", ""), "label": "", "counts": True, "options": []}
    if loc.get("options") and not opt:
        add(loc.get("text", ""))
        if loc.get("prompt"):
            note(loc["prompt"])
        out["counts"] = False
        out["options"] = [{"key": k, "label": o["label"]} for k, o in loc["options"].items()]
    else:
        e = loc["options"][opt] if opt else loc
        out["label"] = e.get("label", "") if opt else ""
        if opt and e.get("free"):
            out["counts"] = False       # an option marked free is not a lead
        chars |= set(e.get("characters", []))
        if e.get("gate") and e["gate"] not in letters:
            note("You do not have a circled %s." % e["gate"])
            add(e.get("locked", "You learn nothing useful here."))
            chars = set()
        else:
            add(e.get("text", ""))
            matched = [pt for pt in e.get("parts", []) if pt["if"] in letters]
            for pt in matched:
                note("Circled %s:" % pt["if"])
                add(pt["text"])
                chars |= set(pt.get("characters", []))
            if e.get("parts") and not matched and e.get("if_none"):
                add(e["if_none"])
            for L in e.get("circle", []):
                note("Circle the letter %s." % L)
                circles.append(L)
            if e.get("unlocks"):
                note(e["unlocks_note"] if e.get("unlocks_note") else "New questions are unlocked.")
    out.update(segments=segs, circles=circles, characters=sorted(c for c in chars if c in case["characters"]))
    # fact bullets (case["facts"]): the entry's own key, plus a key per circled-letter part that was matched
    base = code + ("|" + opt if opt else "")
    keys = []
    if not (loc.get("options") and not opt):
        e = loc["options"][opt] if opt else loc
        if not (e.get("gate") and e["gate"] not in letters):
            keys = [base] + [base + "+" + pt["if"] for pt in e.get("parts", []) if pt["if"] in letters]
    else:
        keys = [base]
    out["facts"] = [f for k in keys for f in case_facts(case, k)]
    out["fact_keys"] = [k for k in keys if case_facts(case, k)]
    return out


def case_facts(case, key):
    """case["facts"][key] -> [{"t", "who"}] (plain strings are allowed too)."""
    out = []
    for f in (case.get("facts") or {}).get(key, []) or []:
        if isinstance(f, str):
            f = {"t": f}
        if isinstance(f, dict) and f.get("t"):
            out.append({"t": f["t"], "who": list(f.get("who") or [])})
    return out


DIRECTORY_FILE = os.path.join(CASES, "_london_directory.json")
_dir_cache = [0, []]


def london_directory():
    """The box's London Directory (shared by every case): [{"name", "code", "category"?}]."""
    if not os.path.exists(DIRECTORY_FILE):
        return []
    m = os.path.getmtime(DIRECTORY_FILE)
    sf = os.path.join(CASES, "_streets.json")
    m = (m, os.path.getmtime(sf) if os.path.exists(sf) else 0)
    if m != _dir_cache[0]:
        entries = json.load(open(DIRECTORY_FILE, encoding="utf-8"))
        if os.path.exists(sf):   # streets and landmarks read off the board map
            for st in json.load(open(sf, encoding="utf-8")):
                near = ["%d %s" % (n["block"], n["district"]) for n in st["near"]]
                if near:
                    entries.append({"name": st["name"], "code": near[0], "category": "Map: " + st.get("kind", "street"),
                                    "note": "near blocks " + ", ".join(near) + (" (name unclear on the map)" if st.get("uncertain") else "")})
        _dir_cache[:] = [m, entries]
    return _dir_cache[1]


def _words(s):
    return [w for w in re.findall(r"[a-z0-9']+", s.lower().replace("&", " and ")) if w not in ("the", "mr", "mrs", "miss", "dr", "sir", "and", "co")]


def find_in_directory(case, query, limit=8):
    """Spoken or typed name -> best directory matches. 'Agatha Jennings' finds 'Jennings, Agatha'."""
    import difflib
    q = _words(re.sub(r"^\s*(let'?s\s+)?(go|going|visit|travel|head)\s+(to|and see)\s+", "", query, flags=re.I))
    if not q:
        return []
    entries = case.get("directory", []) + london_directory()
    scored = []
    for e in entries:
        w = _words(e["name"])
        if not w:
            continue
        hits = sum(max(difflib.SequenceMatcher(None, a, b).ratio() for b in w) for a in q) / len(q)
        whole = difflib.SequenceMatcher(None, " ".join(sorted(q)), " ".join(sorted(w))).ratio()
        score = 0.7 * hits + 0.3 * whole
        if score > 0.6:
            scored.append((score, e))
    scored.sort(key=lambda x: -x[0])
    out, seen = [], set()
    for sc, e in scored:
        k = (e["name"], e["code"])
        if k not in seen:
            seen.add(k)
            out.append(dict(e, score=round(sc, 2)))
        if len(out) >= limit:
            break
    return out


# ---------------------------------------------------------------- saves

def save_path(cid):
    os.makedirs(SAVES, exist_ok=True)
    return os.path.join(SAVES, re.sub(r"[^\w-]", "", cid) + ".json")


def load_save(cid):
    p = save_path(cid)
    s = {}
    if os.path.exists(p):
        with open(p, encoding="utf-8") as f:
            s = json.load(f)
    s.setdefault("visits", [{"code": c, "opt": None, "letters": [], "counts": True} for c in s.pop("visited", [])])
    for k, v in (("letters", []), ("notes", ""), ("talks", {}), ("answers", {}), ("accusations", [])):
        s.setdefault(k, v)
    s.setdefault("started", time.time())
    return s


def write_save(cid, s):
    tmp = save_path(cid) + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(s, f, indent=1, ensure_ascii=False)
    for attempt in range(20):      # a reader may hold the file for a moment on Windows
        try:
            return os.replace(tmp, save_path(cid))
        except PermissionError:
            time.sleep(0.05)
    os.replace(tmp, save_path(cid))


SAVE_LOCK = threading.Lock()


def visited_entries(case, save):
    """Latest reading of each (entry, option), in the order first visited."""
    seen = OrderedDict()
    for v in save["visits"]:
        if v["code"] in case["locations"]:
            seen[(v["code"], v.get("opt"))] = v
    out = []
    for v in seen.values():
        e = render_entry(case, v["code"], v.get("opt"), v["letters"])
        e["by"], e["t"] = v.get("by"), v.get("t")
        out.append(e)
    return out


def leads(save, case=None):
    """Leads that count toward the score; a case's free_leads never count (rulebook, Score)."""
    free = {norm_code(c) for c in (case or {}).get("free_leads", [])}
    return sum(1 for v in save["visits"] if v.get("counts") and norm_code(v["code"]) not in free)


def visit(case, save, code, opt=None, counts=None, by=None):
    """Read an entry; returns (entry, is_new_reading). Re-reading with no new letters costs nothing."""
    entry = render_entry(case, code, opt, save["letters"])
    for v in reversed(save["visits"]):
        if v["code"] == code and v.get("opt") == opt:
            if render_entry(case, code, opt, v["letters"])["segments"] == entry["segments"]:
                return entry, False
            break
    save["visits"].append({"code": code, "opt": opt, "letters": list(save["letters"]), "t": time.time(),
                           "counts": entry["counts"] if counts is None else counts, "by": by})
    save["letters"] = sorted(set(save["letters"]) | set(entry["circles"]))
    return entry, True


# ---------------------------------------------------------------- voices

def voice_for(case, who):
    if who == "narrator":
        return case.get("narrator_voice") or NARRATOR_VOICE
    return case["characters"].get(who, {}).get("voice") or case.get("narrator_voice") or NARRATOR_VOICE


def speakable(text):
    text = re.sub(r"[*_#`\"“”]", "", text)
    text = text.replace("&", " and ").replace("…", "... ").replace(" – ", ", ")
    text = re.sub(r"\b[tT]['’] (?=\w)", lambda m: "th' " if m.group(0)[0] == "t" else "Th' ", text)  # northern "t' way"
    return re.sub(r"\b(\d+)(st|nd|rd|th)\b", r"\1\2", text).strip()


def clip_name(case, who, text):
    return hashlib.sha1(json.dumps([voice_for(case, who), text], sort_keys=True).encode()).hexdigest()[:20] + ".mp3"


_name_locks, _name_locks_guard = {}, threading.Lock()


def render(case, who, text):
    """Text in a character's voice -> mp3 in audio_cache (cached by content). One writer per clip:
    Windows refuses to replace a file another thread is writing or reading."""
    name = clip_name(case, who, text)
    with _name_locks_guard:
        lk = _name_locks.setdefault(name, threading.Lock())
    with lk:
        return _render(case, who, text)


def _render(case, who, text):
    v = voice_for(case, who)
    name = clip_name(case, who, text)
    out = os.path.join(AUDIO, name)
    if os.path.exists(out):
        return name
    os.makedirs(AUDIO, exist_ok=True)
    tmp = out + ".part"
    if v.get("engine") == "clone":
        ref = v.get("ref")
        ref = os.path.join(CASES, case["id"], ref) if ref and not os.path.isabs(ref) else ref
        body = json.dumps({"text": speakable(text), "out": tmp + ".mp3", "ref": ref}).encode()
        req = urllib.request.Request(HOUSE_VOICE, data=body, headers={"Content-Type": "application/json"})
        res = json.loads(urllib.request.urlopen(req, timeout=300).read())
        if res.get("error"):
            raise RuntimeError("house voice: " + res["error"])
        os.replace(tmp + ".mp3", out)
    elif v.get("engine") == "kokoro":
        import kokoro_tts
        kokoro_tts.synth(speakable(text), v["voice"], v.get("speed", 1.0), tmp)
        os.replace(tmp, out)
    else:
        import edge_tts
        comm = edge_tts.Communicate(speakable(text), v.get("voice", "en-GB-RyanNeural"),
                                    rate=v.get("rate", "+0%"), pitch=v.get("pitch", "+0Hz"))
        asyncio.run(comm.save(tmp))
        os.replace(tmp, out)
    return name


_inflight, _inflight_lock = {}, threading.Lock()
RENDER_POOL = ThreadPoolExecutor(max_workers=4)


def render_async(case, who, text):
    name = clip_name(case, who, text)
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
- You are {name}, in London in the 1880s, in a Sherlock Holmes mystery. Stay in character at all times.
  Never mention being an AI, a game, a booklet, entries, leads, letters to circle, players or rules.
- The people talking to you are the Baker Street Irregulars, street children who work for Mr Sherlock Holmes,
  led by Wiggins (Henry Wiggins); most live in an abandoned factory near 221B Baker Street. Treat them as you would plausibly treat ragged but sharp street urchins.
- Your replies are read aloud by a text-to-speech voice. Speak in plain spoken sentences: no stage directions,
  no asterisks, no emoji, no lists. Usually two to four sentences; more only if asked for a full account.
- What you know is ONLY what is written below under "About you" and "What happened when the Irregulars were
  with you". You may repeat, rephrase and colour those facts, show your personality, and make small talk.
- NEVER invent new clues, names, addresses, dates, objects or events that could matter to the mystery. If asked
  something you do not know, say so in character, or deflect as your character would.
- Reveal what you know the way the person would: a guarded person may need coaxing, a friendly one talks freely.
  But do not hold back forever a fact written in your scene if they ask directly and politely.
- Never give the solution, never name who is guilty unless your scene text itself does, never explain what a
  clue means unless your scene text does, and never tell the children where to go next unless your scene does.
- Questions reach you through speech recognition and may be slightly garbled; answer the obvious intent.
"""

IRREGULAR_RULES = """
You are one of the Irregulars yourself, talking with your mates. You were there for everything listed below.
You can remind them what was seen and said, and react to it with feeling, but do not make the deductions for
them: if they ask what it all means or who did it, turn it back with a question or a hunch so vague it gives
nothing away. Never mention places or facts that are not in the scenes below.
"""


class Cast:
    def __init__(self):
        self.live = OrderedDict()   # (case, char, prompt hash) -> Actor
        self.lock = threading.Lock()

    def system_for(self, case, key, save):
        ch = case["characters"][key]
        scenes = []
        if ch.get("everywhere") or key in case.get("intro_characters", []):
            scenes.append("[The case begins]\n" + scene_text(case, segments(case.get("intro", ""))))
        for e in visited_entries(case, save):
            if ch.get("everywhere") or key in e["characters"]:
                title = "%s %s%s" % (e["code"], e["name"], (" - " + e["label"]) if e["label"] else "")
                scenes.append("[%s]\n%s" % (title, scene_text(case, e["segments"])))
        prompt = ("You are %s. %s\n\nAbout you:\n%s\n%s\n\nWhat happened when the Irregulars were with you:\n%s\n"
                  % (ch["name"], ch.get("role", ""), ch.get("personality", ""), ch.get("knowledge", ""),
                     "\n\n".join(scenes) or "(They have only just met you.)"))
        rules = ACTOR_RULES.format(name=ch["name"]) + (IRREGULAR_RULES if ch.get("everywhere") else "")
        return prompt + rules + case.get("actor_notes", "")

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
            name = case["characters"][key]["name"]
            recap = "\n".join("%s: %s" % ("Irregulars" if h["from"] == "you" else name, h["text"]) for h in history[-12:])
            msg = "(The conversation so far:\n%s\n)\n\nIrregulars: %s" % (recap, said)
        return actor.ask(msg)


def scene_text(case, segs):
    out, last_p = [], None
    for s in segs:
        if s.get("kind") in ("note", "img"):
            continue
        text = s["text"]
        if s["who"] != "narrator":
            text = "%s: %s" % (case["characters"].get(s["who"], {}).get("name", s["who"]), text)
        out.append(("\n" if last_p is not None and s["p"] != last_p else " ") + text)
        last_p = s["p"]
    return "".join(out).strip()


CAST = Cast()

TITLES = {"mr", "mrs", "miss", "dr", "sir", "lady", "lord", "the", "inspector", "constable", "sergeant", "signor",
          "madame", "captain", "colonel", "professor", "reverend", "father", "sister", "old", "young"}


def met_characters(case, save):
    met = [k for k, ch in case["characters"].items() if ch.get("always")]
    for k in case.get("intro_characters", []):
        if k not in met and case["characters"].get(k, {}).get("talk", True):
            met.append(k)
    for e in visited_entries(case, save):
        for k in e["characters"]:
            if k not in met and case["characters"][k].get("talk", True):
                met.append(k)
    return met


def route(case, save, said, current):
    """Pick who is being spoken to: a name at the start of what was said wins, else the selected one."""
    head, best = said.lower()[:60], None
    for key in met_characters(case, save):
        ch = case["characters"][key]
        words = [w for w in re.findall(r"[a-z']+", ch["name"].lower()) if len(w) > 2 and w not in TITLES]
        for n in [ch["name"]] + ch.get("aliases", []) + words:
            m = re.search(r"\b%s\b" % re.escape(n.lower()), head)
            if m and (best is None or m.start() < best[0]):
                best = (m.start(), key)
    return best[1] if best else current


# ---------------------------------------------------------------- API

def unlocked_parts(case, save):
    seen = {v["code"] for v in save["visits"]}
    return [p for p, rule in case.get("question_parts", {}).items() if not rule.get("unlock") or rule["unlock"] in seen]


# ---------------------------------------------------------------- playing together (several phones, one save)

PRESENCE = {}           # case id -> {player name: {"color", "seen", "first"}}   (memory only)
CAST_NOW = {}           # speaker key -> {"case", "by", "label", "t"}           (who started the speaker)
ONLINE_SECS = 15


def player_name(body):
    return re.sub(r"\s+", " ", str(body.get("by") or "")).strip()[:24] or None


def note_player(save, body):
    """Remember a player (name + colour) in the save, in the order they first acted."""
    name = player_name(body)
    if not name:
        return None
    players = save.setdefault("players", [])
    for p in players:
        if p["name"] == name:
            if body.get("color"):
                p["color"] = str(body["color"])[:16]
            return name
    players.append({"name": name, "color": str(body.get("color") or "")[:16]})
    return name


def log_action(save, who, what, **kw):
    save.setdefault("log", []).append(dict(kw, who=who, what=what, t=time.time()))
    del save["log"][:-200]


def seen(cid, body):
    name = player_name(body)
    if not name:
        return
    now = time.time()
    p = PRESENCE.setdefault(cid, {}).setdefault(name, {"first": now})
    p["seen"] = now
    if body.get("color"):
        p["color"] = str(body["color"])[:16]


def online(cid):
    now = time.time()
    ps = PRESENCE.get(cid, {})
    return [{"name": n, "color": p.get("color", "")} for n, p in sorted(ps.items(), key=lambda kv: kv[1]["first"])
            if now - p.get("seen", 0) < ONLINE_SECS]


def next_lead(cid, save, after):
    """The next online player after `after` (advisory turn order: the casebook passes round the table)."""
    names = [p["name"] for p in online(cid)]
    order = [p["name"] for p in save.get("players", []) if p["name"] in names]
    order += [n for n in names if n not in order]
    if not order:
        return after
    if after not in order:
        return order[0]
    return order[(order.index(after) + 1) % len(order)]


def cast_now(cid):
    out = []
    for k, c in CAST_NOW.items():
        if c.get("case") == cid and time.time() - c["t"] < 1800:
            out.append(dict(c, speaker=k, speaker_name=SPEAKERS[k][3]))
    return out


MAP_FILE = os.path.join(CASES, "_map_hotspots.json")
_map_cache = [None, {}]


def map_hotspots():
    """cases/_map_hotspots.json (block positions on the board map), re-read when it changes; {} if absent."""
    if not os.path.exists(MAP_FILE):
        return {}
    m = os.path.getmtime(MAP_FILE)
    if m != _map_cache[0]:
        try:
            data = json.load(open(MAP_FILE, encoding="utf-8"))
        except ValueError:
            return _map_cache[1]        # half-written: keep the last good copy
        _map_cache[:] = [m, data]
    return _map_cache[1]


def people_facts(case, save, met, visited):
    """For each person met: the fact bullets (from the intro and visited entries only) that involve them."""
    pools = [("intro", "", case_facts(case, "intro"))] + [
        (e["code"], e.get("name", ""), e.get("facts", [])) for e in visited]
    out = {}
    for k in met:
        lst = []
        for code, name, facts in pools:
            for f in facts:
                if k in f.get("who", []) and not any(x["t"] == f["t"] for x in lst):
                    lst.append({"t": f["t"], "code": code, "name": name})
        out[k] = lst
    return out


def public_case(case, save):
    """What the browser may see: no unread entries, no answers, no solution."""
    out = _public_case(case, save)
    out["intro_facts"] = case_facts(case, "intro")
    out["people_facts"] = people_facts(case, save, out["met"], out["visited"])
    out["log"] = save.get("log", [])[-50:]
    out["players"] = save.get("players", [])
    out["turn"] = save.get("turn")
    out["answer_by"] = save.get("answer_by", {})
    out["notes_by"] = save.get("notes_by")
    return out


def _public_case(case, save):
    chars = {k: {kk: ch.get(kk) for kk in ("name", "role", "portrait", "color", "child")} for k, ch in case["characters"].items()}
    closed = save.get("closed")
    parts = unlocked_parts(case, save)
    qs = [{"i": i, "q": q["q"], "points": q.get("points", 0), "part": q.get("part", "")}
          for i, q in enumerate(case.get("questions", [])) if not q.get("part") or q.get("part") in parts]
    return {
        "id": case["id"], "title": case.get("title"), "subtitle": case.get("subtitle", ""),
        "intro": segments(case.get("intro", "")), "characters": chars, "visited": visited_entries(case, save),
        "leads": leads(save, case), "letters": save["letters"], "accusations": save["accusations"],
        "penalty": 10 * sum(1 for a in save["accusations"] if not a["ok"]),
        "met": met_characters(case, save), "notes": save.get("notes", ""), "talks": save.get("talks", {}),
        "directory": case.get("directory", []), "questions": qs, "questions_note": case.get("questions_note", ""),
        "accuse_rule": case.get("accuse_rule", ""), "part_titles": {k: v.get("title", "") for k, v in case.get("question_parts", {}).items()}, "answers": save.get("answers", {}), "closed": closed,
        "solution": segments(case.get("solution", "")) if closed else [],
        "official": {str(q["i"]): case["questions"][q["i"]].get("answer", "") for q in qs} if closed else {},
        "holmes_leads": case.get("holmes_leads") if closed else None,
        "scoring": dict({"under": 5, "over": 5}, **(case.get("scoring") or {})),
        "map_url": (case["id"] + "/" + case["map_url"]) if case.get("map_url") else ("_map.jpg" if os.path.exists(os.path.join(CASES, "_map.jpg")) else ""),
        "newspaper": segments(case.get("newspaper", "")), "newspaper_title": case.get("newspaper_title", "Newspaper"),
    }


def letter_value(ch):
    return ord(ch.lower()) - 96


# ---------------------------------------------------------------- home speakers (Google Nest)
# The Nest fetches audio over the LAN. node.exe already has a firewall allow rule and the house voice
# front (port 8770) serves anything in the house voice clips folder, so mixed clips are copied there.

HOUSE_CLIPS = os.environ.get("SHERLOCK_HOUSE_CLIPS", r"C:\Users\7humi\Documents\scripts\nest\voice\clips")
HOUSE_FRONT_PORT = 8770
SPEAKERS = {
    "bedroom": ("10.0.0.198", "208c60e5-705b-9d9a-924c-d2cf88a59d21", "Google Nest Mini", "bedroom speaker"),
    "living": ("10.0.0.54", "da9acfc8-3da4-7a65-45e7-81c134a23b6c", "Nest Audio", "Living Room speaker"),
}


def lan_ip():
    import socket
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    s.connect((SPEAKERS["bedroom"][0], 8009))
    ip = s.getsockname()[0]
    s.close()
    return ip


class Caster:
    def __init__(self, key):
        self.key, self.cast, self.lock = key, None, threading.Lock()

    def _cc(self):
        if self.cast is None:
            import pychromecast
            from uuid import UUID
            ip, uuid, model, name = SPEAKERS[self.key]
            self.cast = pychromecast.get_chromecast_from_host((ip, 8009, UUID(uuid), model, name))
            self.cast.wait(timeout=10)
        return self.cast

    def play(self, path):
        os.makedirs(HOUSE_CLIPS, exist_ok=True)
        mine = sorted(f for f in os.listdir(HOUSE_CLIPS) if f.startswith("bsi-"))
        for f in mine[:-20]:
            try:
                os.remove(os.path.join(HOUSE_CLIPS, f))
            except OSError:
                pass
        name = "bsi-%d-%s" % (int(time.time() * 1000), os.path.basename(path))
        shutil.copy(path, os.path.join(HOUSE_CLIPS, name))
        url = "http://%s:%d/clips/%s" % (lan_ip(), HOUSE_FRONT_PORT, name)
        with self.lock:
            for attempt in (1, 2):
                try:
                    mc = self._cc().media_controller
                    mc.play_media(url, "audio/mpeg")
                    mc.block_until_active(timeout=10)
                    return url
                except Exception as e:
                    self.cast = None
                    if attempt == 2:
                        raise
                    log("cast reconnect:", e)

    def status(self):
        try:
            st = self._cc().media_controller.status
            return {"state": st.player_state, "volume": round(self._cc().status.volume_level, 2)}
        except Exception as e:
            self.cast = None
            return {"state": "UNKNOWN", "error": str(e)[:200]}

    def stop(self):
        try:
            self._cc().media_controller.stop()
        except Exception:
            self.cast = None

    def volume(self, v):
        self._cc().set_volume(max(0.0, min(1.0, float(v))))

    def pause(self):
        self._cc().media_controller.pause()

    def resume(self):
        self._cc().media_controller.play()


CASTERS = {k: Caster(k) for k in SPEAKERS}


def mix(case, items, rate=1.0):
    """Render every piece in its own voice, then join them into one mp3 (one cast per reading, no gaps)."""
    rate = max(0.5, min(2.0, float(rate or 1)))
    parts = []
    for it in items:
        who = it.get("who", "narrator")
        if who != "narrator" and who not in case["characters"]:
            who = "narrator"
        for s in sentences(it.get("text", "")):
            parts.append((who, s))
    if not parts:
        raise RuntimeError("nothing to read")
    names = list(RENDER_POOL.map(lambda p: render(case, p[0], p[1]), parts))
    key = hashlib.sha1(json.dumps([names, rate]).encode()).hexdigest()[:20]
    out = os.path.join(AUDIO, "mix-%s.mp3" % key)
    if os.path.exists(out):
        return out
    args, chains = ["ffmpeg", "-y", "-loglevel", "error"], []
    for i, n in enumerate(names):
        args += ["-i", os.path.join(AUDIO, n)]
        chains.append("[%d:a]aresample=24000,aformat=channel_layouts=mono,apad=pad_dur=0.25[a%d]" % (i, i))
    filt = ";".join(chains) + ";" + "".join("[a%d]" % i for i in range(len(names))) + \
        "concat=n=%d:v=0:a=1,atempo=%.2f,adelay=300,apad=pad_dur=1.2[o]" % (len(names), rate)
    subprocess.run(args + ["-filter_complex", filt, "-map", "[o]", "-ar", "44100", "-b:a", "128k", out + ".mp3"], check=True)
    os.replace(out + ".mp3", out)
    return out


# ---------------------------------------------------------------- children's voices off, and the shared room speaker

def flag(v):
    return v is True or str(v).lower() in ("1", "true", "yes", "on")


def voice_who(case, who, no_children=False):
    """Who actually speaks: unknown keys and (when children's voices are off) children are read by the narrator."""
    if who != "narrator" and who not in case["characters"]:
        return "narrator"
    if no_children and who != "narrator" and case["characters"][who].get("child"):
        return "narrator"
    return who


def adult_items(case, items, no_children):
    return [dict(it, who=voice_who(case, it.get("who", "narrator"), no_children)) for it in items]


_durs = {}


def clip_seconds(path):
    if path not in _durs:
        try:
            out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path],
                                 capture_output=True, text=True, timeout=20).stdout.strip()
            _durs[path] = float(out)
        except Exception:
            _durs[path] = os.path.getsize(path) * 8 / 48000.0
    return _durs[path]


def room_mix(case, items, rate, no_children):
    """mix() plus a timeline of sentences (start second, who, text) so phones can highlight what is being said."""
    rate = max(0.5, min(2.0, float(rate or 1)))
    items = adult_items(case, items, no_children)
    path = mix(case, items, rate)
    marks, t = [], 0.3
    for it in items:
        for s in sentences(it.get("text", "")):
            marks.append({"t": round(t, 2), "who": it["who"], "text": s})
            t += (clip_seconds(os.path.join(AUDIO, render(case, it["who"], s))) + 0.25) / rate
    return path, marks, round(t + 1.2 / rate, 2)


ROOMS_DIR = os.path.join(HERE, "rooms")
ROOM_DEFAULTS = {"speaker": "bedroom", "rate": 1.0, "volume": None, "no_children": False}


class Room:
    """One shared speaker player per game: a queue that the laptop mixes and casts item by item, advancing when the
    Nest goes idle, so it carries on with every phone locked. Any phone can pause, skip, stop or replay."""

    def __init__(self, cid):
        self.cid, self.cv = cid, threading.Condition()
        self.st = {"settings": dict(ROOM_DEFAULTS), "queue": [], "current": None, "last": None, "event": None, "ver": 0}
        try:
            old = json.load(open(self.path(), encoding="utf-8"))
            self.st["settings"].update(old.get("settings", {}))
            self.st["queue"] = old.get("queue", [])
            self.st["last"] = old.get("last")
        except Exception:
            pass
        self.thread = threading.Thread(target=self.run, daemon=True)
        self.thread.start()

    def path(self):
        os.makedirs(ROOMS_DIR, exist_ok=True)
        return os.path.join(ROOMS_DIR, re.sub(r"[^\w-]", "", self.cid) + ".json")

    def changed(self, what=None, by=None, text=None):
        """Call with the lock held."""
        self.st["ver"] += 1
        if what:
            self.st["event"] = {"what": what, "by": by, "text": text or "", "t": time.time(), "ver": self.st["ver"]}
        keep = {k: self.st[k] for k in ("settings", "queue", "last")}
        try:
            tmp = self.path() + ".tmp"
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(keep, f, ensure_ascii=False)
            os.replace(tmp, self.path())
        except OSError as e:
            log("room save:", e)
        self.cv.notify_all()

    def public(self):
        with self.cv:
            st = json.loads(json.dumps(self.st))
        cur = st.get("current")
        if cur:
            now = time.time()
            if cur.get("status") in ("playing", "paused") and cur.get("started"):
                end = cur["paused_at"] if cur.get("status") == "paused" and cur.get("paused_at") else now
                cur["pos"] = round(max(0.0, end - cur["started"] - cur.get("paused_total", 0)), 2)
            cur.pop("items", None)
        for q in st["queue"]:
            q.pop("items", None)
        if st.get("last"):
            st["last"].pop("items", None)
            st["last"].pop("marks", None)
        st["speaker_name"] = SPEAKERS.get(st["settings"].get("speaker"), ("", "", "", ""))[3]
        return st

    def item(self, body, by):
        items = [{"who": str(i.get("who") or "narrator"), "text": str(i.get("text") or "")} for i in body.get("items", []) if i.get("text")]
        if not items:
            raise RuntimeError("nothing to read")
        text = " ".join(i["text"] for i in items)
        return {"id": hashlib.sha1(("%s%s" % (time.time(), text)).encode()).hexdigest()[:10], "items": items,
                "title": str(body.get("title") or "")[:120], "who": items[0]["who"], "excerpt": text[:280],
                "by": by, "t": time.time()}

    def add(self, body, by):
        it = self.item(body, by)
        mode = body.get("mode") or "now"
        with self.cv:
            if mode == "queue":
                self.st["queue"].append(it)
            else:
                self.st["queue"].insert(0, it)
                if self.st["current"]:
                    self.st["current"] = None        # the worker moves on; the new clip replaces the old one on the Nest
            self.changed("play" if mode != "queue" else "queue", by, it["title"])
        return {"ok": True, "id": it["id"]}

    def command(self, what, by, body):
        stop_spk = None
        with self.cv:
            cur, s = self.st["current"], self.st["settings"]
            if what == "stop":
                stop_spk = cur and cur.get("speaker") or s["speaker"]
                self.st["current"], self.st["queue"] = None, []
            elif what == "skip":
                if cur:
                    self.st["current"] = None
                    if not self.st["queue"]:
                        stop_spk = cur.get("speaker")
            elif what == "pause" and cur and cur.get("status") == "playing":
                try:
                    CASTERS[cur["speaker"]].pause()
                except Exception as e:
                    log("pause:", e)
                cur.update(status="paused", paused_at=time.time())
            elif what == "resume" and cur and cur.get("status") == "paused":
                try:
                    CASTERS[cur["speaker"]].resume()
                except Exception as e:
                    log("resume:", e)
                cur["paused_total"] = cur.get("paused_total", 0) + time.time() - (cur.get("paused_at") or time.time())
                cur.update(status="playing", paused_at=None)
            elif what in ("replay", "restart"):
                src = cur or self.st.get("last")
                if src and src.get("items"):
                    again = dict(src, id=src["id"] + "r", by=by, t=time.time(), status=None)
                    for k in ("started", "paused_at", "paused_total", "marks", "dur", "pos"):
                        again.pop(k, None)
                    self.st["queue"].insert(0, again)
                    self.st["current"] = None
            elif what == "remove":
                self.st["queue"] = [q for q in self.st["queue"] if q["id"] != body.get("id")]
            elif what == "settings":
                ch = []
                if body.get("speaker") in SPEAKERS and body["speaker"] != s["speaker"]:
                    s["speaker"] = body["speaker"]
                    ch.append("switched to the %s" % SPEAKERS[s["speaker"]][3])
                if body.get("rate") is not None:
                    s["rate"] = max(0.6, min(1.6, float(body["rate"])))
                    ch.append("set the speed to %.2fx" % s["rate"])
                if body.get("no_children") is not None:
                    s["no_children"] = flag(body["no_children"])
                    ch.append("turned children's voices " + ("off" if s["no_children"] else "on"))
                if body.get("volume") is not None:
                    s["volume"] = max(0.0, min(1.0, float(body["volume"])))
                    ch.append("set the volume to %d%%" % round(s["volume"] * 100))
                    try:
                        CASTERS[s["speaker"]].volume(s["volume"])
                    except Exception as e:
                        log("volume:", e)
                self.changed("settings", by, "; ".join(ch))
            else:
                self.changed(what, by, (cur or {}).get("title", ""))
        if stop_spk:
            try:
                CASTERS[stop_spk].stop()
            except Exception as e:
                log("stop:", e)
        return self.public()

    def run(self):
        while True:
            with self.cv:
                while not self.st["current"] and not self.st["queue"]:
                    self.cv.wait()
                if not self.st["current"]:
                    cur = self.st["queue"].pop(0)
                    s = self.st["settings"]
                    cur.update(status="preparing", speaker=s["speaker"], rate=s["rate"], no_children=s["no_children"])
                    self.st["current"] = cur
                    self.changed()
                cur = self.st["current"]
            if cur.get("status") == "preparing":
                try:
                    case = load_case(self.cid)
                    path, marks, dur = room_mix(case, cur["items"], cur["rate"], cur["no_children"])
                    with self.cv:
                        if self.st["current"] is not cur:
                            continue
                    CASTERS[cur["speaker"]].play(path)
                except Exception as e:
                    log("room play failed:", repr(e))
                    with self.cv:
                        if self.st["current"] is cur:
                            self.st["current"] = None
                        self.changed("error", None, "The speaker could not play it: %s" % str(e)[:160])
                    time.sleep(1)
                    continue
                with self.cv:
                    if self.st["current"] is not cur:
                        continue
                    cur.update(status="playing", started=time.time(), paused_total=0, paused_at=None, marks=marks, dur=dur)
                    self.changed()
            played, quiet = False, 0
            while True:
                with self.cv:
                    self.cv.wait(1.0)
                    if self.st["current"] is not cur:
                        break
                    paused = cur.get("status") == "paused"
                if paused:
                    continue
                state = CASTERS[cur["speaker"]].status().get("state")
                if state in ("PLAYING", "BUFFERING"):
                    played, quiet = True, 0
                elif state == "PAUSED":
                    quiet = 0
                else:
                    quiet += 1
                    late = time.time() - cur.get("started", time.time()) > cur.get("dur", 0) + 5
                    if (played and quiet >= 2) or quiet > 12 or (late and quiet >= 2):
                        with self.cv:
                            if self.st["current"] is cur:
                                self.st["current"] = None
                                self.st["last"] = {k: v for k, v in cur.items() if k != "marks"}
                                self.changed("done", None, cur.get("title", ""))
                        break


ROOMS, _rooms_lock = {}, threading.Lock()


def room(cid):
    with _rooms_lock:
        if cid not in ROOMS:
            ROOMS[cid] = Room(cid)
        return ROOMS[cid]


SUMMARY_SYSTEM = ("You keep the casebook for a group playing a Sherlock Holmes detective game as the Baker Street "
                  "Irregulars. From the scenes they have read, their conversations and their notes, write a recap in "
                  "this order, each part starting with its heading on its own line:\n"
                  "What we're doing here: one or two sentences on who asked the Irregulars for help, what they were "
                  "asked to find out, and any second mystery that has come up.\n"
                  "What happened so far: the story in order, with dates.\n"
                  "People in the case: one line each for everyone met or mentioned, who they are and what matters; "
                  "say 'met' or 'only mentioned'.\n"
                  "Key facts: names, dates, places, objects and the circled letters held.\n"
                  "Still to work out: the open questions.\n"
                  "Use only what is given. If the text leaves someone unnamed (such as 'the woman'), keep them "
                  "unnamed; do not assume who they are. Never guess the solution, explain what a clue means, or suggest where to go "
                  "next. No markdown symbols, no bullets: plain sentences that read well aloud. Under 350 words.")


def summary(case, save):
    parts = ["[The case begins]\n" + scene_text(case, segments(case.get("intro", "")))]
    for e in visited_entries(case, save):
        parts.append("[%s %s%s]\n%s" % (e["code"], e["name"], (" - " + e["label"]) if e["label"] else "",
                                        scene_text(case, e["segments"])))
    for k, t in save.get("talks", {}).items():
        nm = case["characters"].get(k, {}).get("name", k)
        parts.append("[Conversation with %s]\n" % nm + "\n".join(
            "%s: %s" % ("Irregulars" if m["from"] == "you" else nm, m["text"]) for m in t[-16:]))
    if save.get("notes"):
        parts.append("[Players' notes]\n" + save["notes"])
    parts.append("Circled letters: " + (", ".join(save["letters"]) or "none"))
    return one_shot(SUMMARY_SYSTEM, "\n\n".join(parts)[-60000:], os.environ.get("SHERLOCK_SUMMARY_MODEL", "sonnet"))


_summaries, _summaries_lock = {}, threading.Lock()


def summary_job(case, save, fresh=False):
    """Start (or report on) a summary written in the background. The last summary per case is kept with the
    save revision it was written from, so reopening is instant and an older one can be shown while a new one is written."""
    cid = case["id"]
    sp = save_path(cid)
    rev = os.path.getmtime(sp) if os.path.exists(sp) else 0
    with _summaries_lock:
        job = _summaries.setdefault(cid, {})
        if job.get("text") and job.get("rev") == rev and not fresh and not job.get("running"):
            return {"text": job["text"], "rev": rev, "t": job["t"], "current": True}
        if job.get("error") and not job.get("running") and job.get("err_seen") is False:
            job["err_seen"] = True
            return {"error": job["error"], "last": job.get("text"), "last_t": job.get("t")}
        if not job.get("running"):
            job.update(running=True, started=time.time(), error=None, err_seen=None)

            def work():
                try:
                    text = summary(case, save)
                    with _summaries_lock:
                        job.update(text=text, rev=rev, t=time.time(), running=False)
                except Exception as e:
                    log("summary failed:", repr(e))
                    with _summaries_lock:
                        job.update(error=str(e)[:300] or "The summary could not be written.", running=False, err_seen=False)
            threading.Thread(target=work, daemon=True).start()
        return {"pending": True, "elapsed": round(time.time() - job.get("started", time.time())),
                "last": job.get("text"), "last_t": job.get("t")}


def api(path, body, raw=None):
    if path == "/cases":
        return {"cases": list_cases()}
    if path == "/map":
        return map_hotspots()
    case = load_case(body.get("case") or "")
    with SAVE_LOCK:
        save = load_save(case["id"])
    by = player_name(body)
    if by:
        seen(case["id"], body)
    if path == "/rev":       # cheap change check for live sync between phones (and who is at the table)
        sp = save_path(case["id"])
        return {"rev": os.path.getmtime(sp) if os.path.exists(sp) else 0, "online": online(case["id"]),
                "cast": cast_now(case["id"]), "room": room(case["id"]).public()}
    if path == "/room":
        return room(case["id"]).public()
    if path == "/room_add":      # body: items [{who, text}], title, mode "now" | "queue"
        room(case["id"]).add(body, by)
        return room(case["id"]).public()
    if path in ("/room_stop", "/room_skip", "/room_pause", "/room_resume", "/room_replay", "/room_restart",
                "/room_remove", "/room_settings"):
        return room(case["id"]).command(path[len("/room_"):], by, body)
    if path == "/state":
        return public_case(case, save)
    if path == "/visit":
        code = case["_index"].get(norm_code(body.get("code", "")))
        if not code:
            return {"error": "There is no entry for %s in this case: nothing of interest there, and no lead spent."
                    % body.get("code", "").upper()}
        opt = body.get("opt") or None
        if opt and opt not in case["locations"][code].get("options", {}):
            opt = None
        with SAVE_LOCK:
            save = load_save(case["id"])
            note_player(save, body)
            entry, new = visit(case, save, code, opt, by=by)
            if new:
                log_action(save, by, "read", code=code, opt=opt, name=entry.get("name", ""),
                           label=entry.get("label", ""), lead=bool(save["visits"][-1].get("counts")))
                if by and save["visits"][-1].get("counts"):    # advisory: the casebook passes to the next player
                    save["turn"] = {"lead": next_lead(case["id"], save, by), "t": time.time(), "auto": True}
            write_save(case["id"], save)
        return {"code": code, "opt": opt, "new": new, "state": public_case(case, save)}
    if path == "/pass":      # pass the casebook (lead investigator) on; advisory only
        with SAVE_LOCK:
            save = load_save(case["id"])
            note_player(save, body)
            cur = (save.get("turn") or {}).get("lead") or by
            to = player_name({"by": body.get("to")}) or next_lead(case["id"], save, cur)
            save["turn"] = {"lead": to, "t": time.time(), "by": by}
            log_action(save, by, "pass", to=to)
            write_save(case["id"], save)
        return public_case(case, save)
    if path == "/summary_job":   # summary in the background: the phone polls instead of holding one long request
        return summary_job(case, save, bool(body.get("fresh")))
    if path == "/accuse":
        rule = case.get("accusation") or {}
        area = rule.get("area", "SE")
        raw_in = (body.get("name") or "").strip()
        if re.fullmatch(r"\d+", raw_in):
            n, how = int(raw_in), raw_in
        else:
            words = [w for w in re.findall(r"[A-Za-z]+", raw_in) if w.lower() not in TITLES]
            if not words or len(words[0]) < 2:
                return {"error": "Say the person's first name."}
            a, b = words[0][-2:].upper()
            n = letter_value(a) * letter_value(b)
            how = "%s: %s = %d, %s = %d, %d x %d = %d" % (words[0], a, letter_value(a), b, letter_value(b),
                                                       letter_value(a), letter_value(b), n)
        code = "%d%s" % (n, area)
        loc = case["locations"].get(code)
        ok = bool(loc and loc.get("accusation"))
        with SAVE_LOCK:
            save = load_save(case["id"])
            note_player(save, body)
            save["accusations"].append({"name": raw_in, "code": code, "ok": ok, "how": how, "by": by, "t": time.time()})
            log_action(save, by, "accuse", name=raw_in, code=code, ok=ok)
            if ok:
                visit(case, save, code, None, counts=False, by=by)
            write_save(case["id"], save)
        return {"ok": ok, "code": code, "how": how, "state": public_case(case, save)}
    if path == "/cast":
        key = body.get("speaker")
        if key not in CASTERS:
            return {"error": "unknown speaker"}
        f = mix(case, adult_items(case, body.get("items", []), flag(body.get("no_children"))), body.get("rate", 1))
        CASTERS[key].play(f)
        CAST_NOW[key] = {"case": case["id"], "by": by, "label": str(body.get("label") or "")[:120], "t": time.time(),
                         "token": str(body.get("token") or "")[:40]}
        return {"ok": True, "speaker": SPEAKERS[key][3]}
    if path == "/cast_status":
        return CASTERS[body.get("speaker", "bedroom")].status()
    if path == "/cast_stop":
        CASTERS[body.get("speaker", "bedroom")].stop()
        CAST_NOW.pop(body.get("speaker", "bedroom"), None)
        return {"ok": True}
    if path == "/cast_volume":
        CASTERS[body.get("speaker", "bedroom")].volume(body.get("volume", 0.5))
        return {"ok": True}
    if path == "/summary":
        return {"text": summary(case, save)}
    if path == "/directory":
        inf_file = os.path.join(CASES, "_informants.json")   # the box's informant sheet, same in every case
        informants = json.load(open(inf_file, encoding="utf-8")) if os.path.exists(inf_file) else []
        return {"entries": london_directory(), "informants": informants}
    if path == "/find":
        heard, text = None, body.get("text", "")
        if raw is not None:
            heard = text = EARS.hear(raw, "London directory. " + ", ".join(e["name"] for e in case.get("directory", [])))
        return {"heard": heard, "matches": find_in_directory(case, text)}
    if path == "/notes":
        with SAVE_LOCK:
            save = load_save(case["id"])
            save["notes"] = body.get("notes", "")[:20000]
            if by:
                note_player(save, body)
                save["notes_by"] = {"by": by, "t": time.time()}
            write_save(case["id"], save)
        return {"ok": True}
    if path == "/speak":
        who = voice_who(case, body.get("who", "narrator"), flag(body.get("no_children")))
        return {"clips": [render_async(case, who, s) for s in sentences(body.get("text", ""))]}
    if path == "/talk":
        said = (body.get("text") or "").strip()
        heard = None
        if raw is not None:
            names = ", ".join(case["characters"][k]["name"] for k in met_characters(case, save))
            heard = said = EARS.hear(raw, "London, 1887. Wiggins, Simpson, Tinker, Sherlock Holmes. " + names)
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
            note_player(save, body)
            now = time.time()
            t.append({"from": "you", "text": said, "by": by, "t": now})
            t.append({"from": key, "text": reply, "t": now})
            log_action(save, by, "talk", char=key, name=case["characters"][key]["name"])
            write_save(case["id"], save)
        return {"who": key, "heard": heard, "reply": reply}
    if path == "/answer":
        heard = None
        text = body.get("text", "")
        if raw is not None:
            heard = text = EARS.hear(raw, "London, 1887.")
        with SAVE_LOCK:
            save = load_save(case["id"])
            save["answers"][str(body.get("i"))] = text
            if by:
                note_player(save, body)
                save.setdefault("answer_by", {})[str(body.get("i"))] = {"by": by, "t": time.time()}
            write_save(case["id"], save)
        return {"heard": heard, "text": text}
    if path == "/close":
        with SAVE_LOCK:
            save = load_save(case["id"])
            save["closed"] = {"time": time.time(), "leads": leads(save, case), "marks": judge(case, save), "by": by}
            log_action(save, by, "close")
            write_save(case["id"], save)
        return public_case(case, save)
    if path == "/reset":
        with SAVE_LOCK:
            if os.path.exists(save_path(case["id"])):
                os.replace(save_path(case["id"]), save_path(case["id"]) + ".%d.bak" % time.time())
        return public_case(case, load_save(case["id"]))
    return {"error": "unknown request"}


def judge(case, save):
    qs = [(i, q) for i, q in enumerate(case.get("questions", []))
          if not q.get("part") or q["part"] in unlocked_parts(case, save)]
    if not qs:
        return {}
    def partial_lines(q):
        return "".join("Partial answer worth %s pts: %s\n" % (pt.get("points", 0), pt.get("answer", "")) for pt in q.get("partial", []))
    lines = ["Q%d (%s pts): %s\nOfficial answer: %s\n%sPlayers answered: %s\n"
             % (i, q.get("points", 0), q["q"], q.get("answer", ""), partial_lines(q), save["answers"].get(str(i), "") or "(blank)")
             for i, q in qs]
    system = ("You mark answers in a detective board game. For each question decide if the players' answer matches "
              "the official answer in substance (spelling, wording and speech-recognition errors do not matter; a "
              "vague or partly right answer earns nothing unless it names the key fact). Some questions also list "
              "partial answers with lower points: award the full points for the official answer, else the points of the "
              "best matching partial answer, else 0. Reply with JSON only: "
              "[{\"q\":<number>,\"correct\":true,\"points\":<points awarded>,\"why\":\"short reason\"}, ...]")
    try:
        out = one_shot(system, "\n".join(lines), JUDGE_MODEL)
        marks = json.loads(re.search(r"\[.*\]", out, re.S).group(0))
        res = {}
        byq = dict(qs)
        for m in marks:
            q = byq.get(int(m["q"])) if str(m.get("q", "")).isdigit() else None
            full = (q or {}).get("points", 0)
            allowed = {full, 0} | {pt.get("points", 0) for pt in (q or {}).get("partial", [])}
            pts = m.get("points")
            if not isinstance(pts, (int, float)) or pts not in allowed:
                pts = full if m.get("correct") else 0
            res[str(m["q"])] = {"correct": bool(m.get("correct")) and pts == full, "points": pts, "why": m.get("why", "")}
        return res
    except Exception as e:
        log("judge failed:", e)
        return {str(i): {"correct": None, "why": "Mark this one yourselves."} for i, _ in qs}


MIME = {".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png",
        ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".mp3": "audio/mpeg", ".webp": "image/webp",
        ".json": "application/json", ".woff2": "font/woff2", ".ico": "image/x-icon"}


class Handler(BaseHTTPRequestHandler):
    def _send(self, code, data, ctype="application/json", cache="no-store"):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", cache)
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        path = urllib.parse.unquote(self.path.split("?")[0])
        if path.startswith("/audio/"):
            f = wait_audio(os.path.basename(path))
            if f:
                return self._send(200, open(f, "rb").read(), "audio/mpeg", "max-age=86400")
            return self._send(404, b"")
        if path.startswith("/case-files/"):   # pictures inside a case folder
            rel = os.path.normpath(path[len("/case-files/"):]).replace("\\", "/")
            f = os.path.join(CASES, rel)
            if ".." not in rel and os.path.isfile(f) and os.path.splitext(f)[1].lower() in (".png", ".jpg", ".webp", ".svg"):
                return self._send(200, open(f, "rb").read(), MIME[os.path.splitext(f)[1].lower()], "max-age=3600")
            return self._send(404, b"")
        if path == "/api/map":
            return self._send(200, json.dumps(map_hotspots(), ensure_ascii=False).encode())
        if path == "/v2":
            self.send_response(301)
            self.send_header("Location", "/v2/" + (("?" + self.path.split("?", 1)[1]) if "?" in self.path else ""))
            self.end_headers()
            return
        if path.startswith("/v2/"):         # the v2 interface: web/v2/ with sub-folders (vendor/)
            rel = os.path.normpath(path[len("/v2/"):] or "index.html").replace("\\", "/")
            f = os.path.join(WEB, "v2", rel)
            if ".." not in rel and os.path.isfile(f):
                ext = os.path.splitext(f)[1].lower()
                cache = "max-age=86400" if rel.startswith("vendor/") else "no-cache"
                return self._send(200, open(f, "rb").read(), MIME.get(ext, "application/octet-stream"), cache)
            return self._send(404, b"not found", "text/plain")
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
                out = api("/" + path[len("/api/voice/"):], dict(urllib.parse.parse_qsl(query)), raw)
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
