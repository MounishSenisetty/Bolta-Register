# Bolta Register · बोलता रजिस्टर

> "ASHA bolti hai, register khud bharta hai." (The ASHA speaks, the register fills itself.)

A voice-first, mobile-first web app for ASHA workers. After a home visit she speaks in Hindi, English or Hinglish
(through **Wispr Flow**, or the browser mic). The app turns it into a register entry, asks by voice for what is missing,
reads it back, checks danger signs **in code** (never by AI), alerts the ANM, and sets the next due date.

**Hackathon prototype. Not a medical device. Sample data only. Not for real patients.**

The full spec is in `CLAUDE.md`.

## Run

```bash
docker compose up --build
```

Then open **http://localhost:3000**. That is all — no keys and no `.env` file needed.

### Modes

- **Basic mode (default, no keys):** a built-in rule-based parser (`src/lib/localExtract.ts`) turns what she says into the register entry, so the whole flow — name matching, missing-field questions, read-back, danger alert, next due date — works offline of any AI. The Record screen shows a small "Basic mode" badge.
- **AI mode (optional):** set `GEMINI_API_KEY` and `GEMINI_MODEL` (free from Google AI Studio) and Gemini does the extraction instead; if the call fails it falls back to basic mode. Pass them to compose via your shell or a `.env` file, e.g.

  ```bash
  GEMINI_API_KEY=xxx GEMINI_MODEL=gemini-2.0-flash docker compose up --build
  ```

  `SARVAM_API_KEY` (optional) adds a more natural Hindi voice; without it the phone's own Hindi voice is used.

## Stack

- Vite + React + TypeScript + Tailwind, data in browser `localStorage` (no database, no login)
- `api/extract.ts`: Vercel function calling Gemini (`@google/genai`), JSON validated with `zod`
- `api/tts.ts` (optional): Sarvam Bulbul Hindi voice; otherwise the browser's `speechSynthesis`
- `src/lib/`: pure logic (danger rules, ranges, name matching, yes/no, phrases, record-flow reducer) with `vitest` tests

## Local development (without Docker)

```bash
npm install
cp .env.example .env.local   # optional: fill in GEMINI_API_KEY + GEMINI_MODEL for AI mode
npm run dev                  # http://localhost:3000 (also serves /api locally)
npm test                     # unit tests (Gemini is never called)
npm run build                # client (dist/) + production server (dist-server/)
npm start                    # serve the production build on :3000 (what Docker runs)
```

| Variable | Needed | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | no | Free key from Google AI Studio. Server only. Unset → basic mode. |
| `GEMINI_MODEL` | no | Exact free-tier Flash model ID, copied from Google AI Studio. Needed with the key for AI mode. |
| `SARVAM_API_KEY` | no | More natural Hindi voice. Without it the phone's Hindi voice is used. |
| `SARVAM_MODEL`, `SARVAM_SPEAKER` | no | Default `bulbul:v3` / `priya`. The speaker must belong to the model. |
| `NEXT_PUBLIC_DEMO` | no | `1` shows the "डेमो वाक्य / Demo sentence" button on the Record screen. |

The microphone needs HTTPS (localhost is fine). Opening the dev server from a phone over `http://<laptop-ip>` will not
allow the mic; use the Vercel URL or Wispr Flow (it types, so it needs no mic permission from the page).

## Deploy (Vercel free plan)

1. Push to GitHub, then import the repo in Vercel (framework preset: Vite; root directory: the repo root).
2. Add the environment variables above in the Vercel project settings.
3. Deploy. Test on Android Chrome over HTTPS with Wispr Flow installed on the phone.

## Demo script

The whole script works in **basic mode** (no keys) at `http://localhost:3000` after `docker compose up --build`; it works the same in AI mode with a Gemini key set.

0. **Before presenting**, on every device you will use, open **/?reset=1** (or People → Reset demo data). Sample people are due today again and old visits and alerts are cleared. The app also does this automatically on the first open of each day.
1. **Home:** tap "आज का काम" and hear the briefing ("आज तीन काम हैं: …").
2. **Record** (via Wispr Flow, or tap "डेमो वाक्य"): *"Sunita Devi ke ghar gayi, saatvan mahina, BP 150 by 100, pairon mein sujan hai, IFA le rahi hai"*.
   The app asks which Sunita, then asks for Hb, reads back, and raises a HIGH RISK alert.
3. Open the **ANM dashboard**: the alert is there.
4. Record *"BP 510 by 100"* for someone: the app asks to confirm instead of saving.
5. Record *"Rekha ke bachche ko teeka lagaya"*: the app asks "कौन सा टीका?"
6. Turn on airplane mode, record a visit (it goes to pending), turn the network back on (it gets processed).

## PNC, newborn care and immunization

- **Vaccine schedule + card:** each child has a birth date; doses follow a demo copy of India's UIP schedule
  (`src/lib/schedule.ts`: birth, 6/10/14 weeks, 9 and 16–24 months). What she says ("Penta 1", "polio", "rota")
  is matched to doses; the next due date is the next unfinished age group. People → tap a child → vaccination card.
- **PNC home visits (HBNC):** each mother has a delivery date; visits follow day 3, 7, 14, 21, 28, 42. People → tap a mother.
- **Mother + newborn checks:** a PNC visit also records the baby's weight, temperature and signs (the app asks for the
  weight if missing) and appears in the baby's history.
- **Extra danger signs (code):** fever or foul discharge after delivery; baby under 2 kg, temperature below 35.5 or
  from 37.5 °C (°F accepted), yellow palms/soles, chest indrawing, cold to touch, plus the existing newborn signs.
- **Export:** Month → "Download this month (CSV)", People → "Download full register (CSV)" (opens in Excel with Hindi).
- Sample data adds **Anita's baby** (5 days old) to the six people in the spec.

Demo: record *"Anita Devi ke ghar gayi, BP 110 by 70, bachche ka temperature 98.4"* → the app asks the baby's weight →
next due "PNC visit (day 7)". Record *"Rekha ke bachche ko Penta 1, polio, rota, fIPV aur PCV lagaya"* → the
vaccination card ticks the 6-week doses and the next due becomes the 10-week group.

## Acceptance checklist (all must pass before the demo)

- [ ] 1. Sunita sentence → asks which Sunita → "Ram Prasad wali" → asks "Hb टेस्ट हुआ? कितना था?" → "9 tha" → read-back → "haan" → HIGH RISK (`high_bp`), ANM alert created, next due date set.
- [ ] 2. Same sentence with "BP 510 by 100" → asks for confirmation instead of saving.
- [ ] 3. "Rekha ke bachche ko teeka lagaya" → immunization record for Rekha's baby → asks "कौन सा टीका?"
- [ ] 4. Empty or two-word input → "आवाज़ साफ़ नहीं आई, एक बार फिर बोलिए।"
- [ ] 5. Offline → goes to pending → back online → processed.

Tests 1 to 5 pass in headless Chromium with `/api/extract` stubbed. Still to check by hand: live Gemini with a
real key, Hindi voices, and Wispr Flow on a real Android phone.

## Safety design

- The AI only extracts. Risk comes only from `checkDanger()` in `src/lib/danger.ts` (demo rules; must be reviewed by doctors).
- Out-of-range values (`src/lib/ranges.ts`) are read back for confirmation, never silently saved.
- If a danger sign was heard but never confirmed (she leaves the screen, or 60 seconds pass), the ANM alert is still created, tagged "unconfirmed".
- Visits sent from the offline queue are saved as unconfirmed; their danger signs still alert the ANM.
- The server does not log utterances or health data. Gemini's free tier may use requests to improve Google products: sample data only.
