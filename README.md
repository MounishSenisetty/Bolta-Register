# Bolta Register · बोलता रजिस्टर

> "ASHA bolti hai, register khud bharta hai." (The ASHA speaks, the register fills itself.)

A voice-first, mobile-first web app for ASHA workers. After a home visit she speaks in Hindi, English or Hinglish
(through **Wispr Flow**, or the browser mic). The app turns it into a register entry, asks by voice for what is missing,
reads it back, checks danger signs **in code** (never by AI), alerts the ANM, and sets the next due date.

**Hackathon prototype. Not a medical device. Sample data only. Not for real patients.**

The full spec is in `CLAUDE.md`.

## Stack

- Vite + React + TypeScript + Tailwind, data in browser `localStorage` (no database, no login)
- `api/extract.ts`: Vercel function calling Gemini (`@google/genai`), JSON validated with `zod`
- `api/tts.ts` (optional): Sarvam Bulbul Hindi voice; otherwise the browser's `speechSynthesis`
- `src/lib/`: pure logic (danger rules, ranges, name matching, yes/no, phrases, record-flow reducer) with `vitest` tests

## Setup

```bash
npm install
cp .env.example .env.local   # then fill in GEMINI_API_KEY and GEMINI_MODEL
npm run dev                  # http://localhost:3000 (also serves /api locally)
npm test                     # unit tests (Gemini is never called)
npm run build                # must pass before every commit
```

| Variable | Needed | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | yes | Free key from Google AI Studio. Server only. |
| `GEMINI_MODEL` | yes | Exact free-tier Flash model ID, copied from Google AI Studio. |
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

0. **Before presenting**, on every device you will use, open **https://bolta-register.vercel.app/?reset=1** (or People → Reset demo data). Sample people are due today again and old visits and alerts are cleared. The app also does this automatically on the first open of each day.
1. **Home:** tap "आज का काम" and hear the briefing ("आज तीन काम हैं: …").
2. **Record** (via Wispr Flow, or tap "डेमो वाक्य"): *"Sunita Devi ke ghar gayi, saatvan mahina, BP 150 by 100, pairon mein sujan hai, IFA le rahi hai"*.
   The app asks which Sunita, then asks for Hb, reads back, and raises a HIGH RISK alert.
3. Open the **ANM dashboard**: the alert is there.
4. Record *"BP 510 by 100"* for someone: the app asks to confirm instead of saving.
5. Record *"Rekha ke bachche ko teeka lagaya"*: the app asks "कौन सा टीका?"
6. Turn on airplane mode, record a visit (it goes to pending), turn the network back on (it gets processed).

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
