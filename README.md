# Baker Street Casebook

A voice companion for *Sherlock Holmes Consulting Detective*. It reads each case aloud with a different
voice per character, lets you question the people you have met by talking to them, keeps your notes and the
leads you followed, and marks your answers when you close the case.

## Run it

1. Double-click `start_casebook.cmd` (or `.venv\Scripts\python.exe -u server.py`).
2. On a phone or laptop in the tailnet open your machine's Tailscale HTTPS address on port 8443 (set up once with `tailscale serve --bg --https=8443 http://127.0.0.1:8790`)
   (HTTPS is needed for the microphone). On the laptop itself, http://127.0.0.1:8790/ also works.

## How it works

| Part | What it uses |
|---|---|
| Reading aloud | edge-tts (free Microsoft neural voices), or Chatterbox voice cloning through the house voice service |
| Hearing you | faster-whisper `small.en` on the CPU, primed with the names of the people in the case |
| Characters | one headless `claude` process per character (Haiku), told only what its visited scenes contain |
| Marking answers | one Claude Sonnet call against the official answers |
| Saves | `saves/<case>.json` |

Talking: tap a portrait and press the big button, or start what you say with a name ("Maggie, did you...")
and it goes to that person.

## Adding cases

See `cases/README.md`. Case text from the boxed game is kept out of git (`.gitignore`) because it is the
publisher's copyrighted text; only the practice case is in the repository.
