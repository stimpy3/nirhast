# Demo guide

How to show Nirhast working, for the 3-minute video and for judges. The cook's screens stay clean;
everything here lives in this file, not in the app.

## Before you record

1. Put your keys in `.env` (see `.env.example`). For the best demo: `GROQ_API_KEY` and `SARVAM_API_KEY`.
2. Start the app: `docker compose up --build` (or `npm run build` then `npm start`).
3. Open **http://localhost:8080/?demo=1** in **Chrome** on a laptop. Use headphones off, speakers on, so the
   viewer hears Nirhast speak. Allow the microphone.
4. Setup tab → **Demo tools → Reset demo data**, so you start with no orders.
5. Check the small line under "Demo: type what the cook says" on the Kitchen tab. It should say
   `Speech in: groq • AI: Groq • Voice: Sarvam`. If it says `browser` or `word rules`, a key is missing.

`?demo=1` adds: a typing box with ready phrases on the
Kitchen tab, the AI's label next to what it heard (e.g. "AI: yes"), and on the Setup tab a "Speaking as"
switch, the action log and Reset.

## The 3-minute script

The up-to-date script, scene by scene, is in [docs/VIDEO-SCRIPT.md](docs/VIDEO-SCRIPT.md). The deck text is in
[docs/PITCH-DECK.md](docs/PITCH-DECK.md).

Tip: if the mic struggles while recording, use the Yes/No buttons; they are part of the design (the error ladder ends
in buttons).

## What is simulated (say this if asked)

- **Sample history:** the first start fills 5 weeks of made-up orders and feedback so the forecast and Analytics have
  data. Set `SAMPLE_HISTORY=false` to start empty.

- **WhatsApp is simulated** (the Chat tab). The real version uses the WhatsApp Business Cloud API, which needs
  Meta's approval to connect a kitchen's own number.
- **"Speaking as"** stands in for recognising the speaker by voice.
- **Data** is saved in a database on the server; the static live link has no server, so there it stays in the browser.
- **Speech in** uses Groq Whisper until Wispr Flow API access is approved; without keys, Chrome's own
  recognition. **Voice out** uses Sarvam; without a key, the browser's voice. **Understanding** uses the Groq
  LLM only to label messages; without a key, word rules. The app never stops if a service fails: it falls back
  and carries on.
- Hindi and Marathi screen text is machine-written and still needs a native-speaker check.

## Useful phrases

| Cook says | What happens |
|---|---|
| `haan` / `nahi` / `2 nahi, 3` / `baad mein` | confirm / decline / change number / ask again in 5 min |
| `ab kya banaun?` | what to cook first |
| `aaj kitne thali?` | prep count |
| `abhi mat bolo` (or `... 5 minute`) | quiet mode, only late alerts |
| `galat, wapas` (within 15 s) | undo |
| `Sharma delivered` | marks delivered |
| `aaj dal aur roti thali 130` | sets today's menu by voice |

| Customer writes | What happens |
|---|---|
| `Hi` | menu reply |
| `2 thali 1 baje` | order, read to the cook |
| `dal hai aaj?` / `kanda bhaji milega?` | answered from today's menu, cook not disturbed |
| `paneer hai aaj?` | "Sorry, no paneer today" + full menu |
| `menu dikhaiye` | the full menu from the Setup menu rows |
| `kal delivery jaldi ho sakti hai?` | the menu can't answer it, goes to the owner |
| `kal ka khana thanda tha` (AI on) | complaint, goes to the owner |
| `usual 1 baje` | the regular's usual order |
