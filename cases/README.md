# Case file format

One folder per case: `cases/<case-id>/case.json` (plus optional portrait and map images in the same folder).
See `demo-missing-violin/case.json` for a complete example.

| Field | Meaning |
|---|---|
| `title`, `subtitle`, `campaign`, `order` | Shown on the case list; cases are grouped by campaign and sorted by order |
| `intro` | Opening text, read aloud on the Story tab |
| `characters` | Key → `{name, role, personality, knowledge, aliases, voice, portrait, always}` |
| `locations` | Location code (e.g. `"14SE"`) → `{name, aliases, characters, text}` |
| `directory` | List of `{name, code, note}` shown on the Travel tab |
| `questions` | `[{q, answer, points}]` for closing the case |
| `solution` | Holmes's solution, shown only after the case is closed |
| `holmes_leads` | How many leads Holmes needed |
| `narrator_voice`, `actor_notes`, `map_url` | Optional |

## Text and speakers

Paragraphs are separated by a blank line (`\n\n` in JSON). A paragraph that starts with `@key:` is spoken
by that character in their voice; every other paragraph is the narrator.

## Characters

- A character can be questioned on the Talk tab once the players have visited a location that lists them.
  `always: true` makes them available from the start (Wiggins).
- The character knows only the text of locations the players have visited where they appear, plus
  `personality` and `knowledge`. Unvisited entries are never sent to the model, so it cannot spoil them.
- `aliases` are extra names that route a spoken question to them ("Inspector, ..." → Lestrade).

## Voices

- Free Microsoft neural voices: `{"engine": "edge", "voice": "en-GB-RyanNeural", "rate": "-5%", "pitch": "-10Hz"}`.
  British and Irish voices: en-GB-RyanNeural, en-GB-ThomasNeural, en-GB-SoniaNeural, en-GB-LibbyNeural,
  en-GB-MaisieNeural (a child), en-IE-ConnorNeural, en-IE-EmilyNeural. Rate and pitch make one voice into several people.
- Cloned voice through the house voice service (Chatterbox, GPU): `{"engine": "clone", "ref": "voices/holmes.wav"}`
  with a 10 to 20 second clean recording of the voice to copy. The house voice service must be running.
