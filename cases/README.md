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

## Booklet rules (circled letters, choices, accusations)

Extra paragraph markers: `!doc:` typed record (shown on paper, read aloud), `!note:` red instruction (not read),
`!img: file.jpg` a picture from the case folder.

Entry fields:
- `gate: "Y"` + `locked: "..."`: without a circled Y only the locked text is shown (it still costs a lead).
- `circle: ["T"]`: reading the entry circles T. Letters are tracked per save and shown as red badges.
- `parts: [{"if": "X", "text": ...}]` + `if_none`: sections shown only for letters you hold ("and/or" rules).
- `options: {key: {label, text, ...}}` + `prompt`: entries where each choice is its own lead (each option can
  have its own gate, circle and parts).
- `accusation: true`: reachable only through Accuse (case `accusation: {"area": "SE"}`: last two letters of the
  first name, A=1..Z=26, multiplied). Wrong accusations cost 10 points.
- `unlocks`: reading it unlocks a question part (`question_parts: {"1": {"unlock": "112SE"}}`).

Reading an entry again costs nothing unless you have gained a letter that changes it.
