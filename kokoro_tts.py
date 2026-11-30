"""Kokoro TTS (local, free) for the casebook: engine "kokoro" in server.py render().

voice is a Kokoro voice name ("bm_george") or a blend of style vectors written
"bm_george:0.6+bm_lewis:0.4" (weights are normalised).  Text is phonemised by espeak as British
English (en-gb) whatever the voice; append "@<espeak lang>" to change the accent of the phonemes,
e.g. "bm_george@en-gb-x-gbclan" (Lancashire: northern vowels, 'up' and 'love' with the foot vowel,
'over' and 'way' with long monophthongs).
Model files live in models/ (kokoro-v1.0.onnx, voices-v1.0.bin from thewh1teagle/kokoro-onnx).
"""
import os
import subprocess
import tempfile
import threading

HERE = os.path.dirname(os.path.abspath(__file__))
MODEL = os.path.join(HERE, "models", "kokoro-v1.0.onnx")
VOICES = os.path.join(HERE, "models", "voices-v1.0.bin")

_kokoro = None
_load_lock = threading.Lock()
_run_lock = threading.Lock()   # one inference at a time: onnxruntime already uses every core


def get():
    global _kokoro
    if _kokoro is None:
        with _load_lock:
            if _kokoro is None:
                from kokoro_onnx import Kokoro
                _kokoro = Kokoro(MODEL, VOICES)
    return _kokoro


def style(voice):
    """'bm_george' -> name; 'a:0.6+b:0.4' -> blended style vector."""
    if "+" not in voice and ":" not in voice:
        return voice
    k = get()
    parts = []
    for p in voice.split("+"):
        name, _, w = p.strip().partition(":")
        parts.append((name.strip(), float(w) if w else 1.0))
    total = sum(w for _, w in parts)
    return sum(k.get_voice_style(n) * (w / total) for n, w in parts)


def synth(text, voice, speed=1.0, out_mp3="out.mp3", lang="en-gb"):
    import soundfile as sf
    k = get()
    if "@" in voice:
        voice, lang = voice.split("@", 1)
    with _run_lock:
        samples, rate = k.create(text, voice=style(voice), speed=float(speed), lang=lang)
    fd, wav = tempfile.mkstemp(suffix=".wav")
    os.close(fd)
    try:
        sf.write(wav, samples, rate)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-codec:a", "libmp3lame", "-q:a", "4",
                        "-f", "mp3", out_mp3], check=True)
    finally:
        os.remove(wav)
    return out_mp3


if __name__ == "__main__":
    import sys
    synth(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else "bm_george", 1.0, sys.argv[3] if len(sys.argv) > 3 else "out.mp3")
