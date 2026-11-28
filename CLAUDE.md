# CLAUDE.md: Bolta Register

> "ASHA bolti hai, register khud bharta hai." (The ASHA speaks, the register fills itself.)

Read this whole file before changing anything. It is the spec for this project.

---

## 1. What we are building

A voice-first, mobile-first web app for ASHA workers (village health workers in India). After a home visit, the ASHA speaks in Hindi, English or Hinglish. The app:

1. Turns her words into a structured register entry.
2. Asks by voice for anything important she left out.
3. Reads the record back so she can confirm it.
4. Checks for danger signs **in code, not with AI**, and raises a spoken alert plus an alert for her ANM supervisor.
5. Saves the visit and sets the next due date.
6. Gives a spoken morning briefing ("Aaj ka kaam") and a month-end task list for incentive claims.

Context: hackathon prototype (Scaler x Wispr Flow voice-first hackathon). The goal is a demo that works reliably on a phone in front of judges. It is **not a medical device** and uses **sample data only**.

## 2. Users

- **ASHA worker (main user):** rural Uttar Pradesh / Bihar, aged 25 to 45, Class 8 to 10 schooling, low-cost Android phone, often outdoors. Speaks Hindi with Bhojpuri/Awadhi accents and mixes in English health words (BP, Hb, IFA, TT, ANC). Many read slowly, so every important message is **spoken and shown**.
- **ANM supervisor:** sees high-risk alerts on a simple dashboard.

## 3. Stack

**Fresh project:**
- Next.js (App Router) + TypeScript + Tailwind CSS
- `@google/genai` for Gemini, **server side only**
- `zod` to validate the AI's JSON
- `vitest` for unit tests
- Data in browser `localStorage`. No database, no login.
- Deploy on the Vercel free plan.

**Restructuring an existing export (Lovable/Bolt, usually Vite + React + TS + Tailwind):** keep the existing framework; do not migrate. Put AI calls behind a server function: a Supabase Edge Function if the project already uses Supabase, otherwise a Vercel `/api` function. Everything else in this file applies unchanged. See section 16.

Do not add other dependencies without explaining why in the commit message.

## 4. Voice input and output

### Input (speech to text)
1. **Primary: Wispr Flow.** The ASHA speaks through the Wispr Flow app, which types wherever the cursor is. So the Record screen is a large, autofocused textarea plus a big "हो गया / Done" button. No integration code is needed.
2. **Fallback: browser mic** using the Web Speech API (`window.SpeechRecognition || window.webkitSpeechRecognition`), `lang = "hi-IN"`, interim results shown live. Hide the mic button if unsupported (e.g. Firefox).
3. All input goes through one module, `src/voice/input.ts`, so it can later be swapped for the Wispr Flow API (which needs approval from Wispr and is not used now):
   ```ts
   export function isMicSupported(): boolean;
   export function startListening(onText: (text: string, isFinal: boolean) => void): () => void; // returns stop()
   ```
4. The mic needs HTTPS (localhost is fine).

### Output (text to speech)
1. `src/voice/speak.ts` exports `speak(textHi: string): Promise<void>` using `window.speechSynthesis`. Prefer a voice whose `lang` starts with `hi`; `rate = 0.9`; cancel any current speech first.
2. If there is no Hindi voice, still show the text, and show a one-time notice: "हिंदी आवाज़ उपलब्ध नहीं / No Hindi voice on this device".
3. **Optional**, only if `SARVAM_API_KEY` is set: a server route `/api/tts` that calls Sarvam Bulbul TTS (hi-IN). `speak()` tries it first and falls back to `speechSynthesis`. Check docs.sarvam.ai for the current request format; do not guess.
4. **Spoken text must be in Devanagari.** Hindi TTS voices mispronounce Romanized Hindi. Every phrase lives in `src/lib/phrases.ts` with two forms: `speak` (Devanagari, for TTS) and `show` (Roman Hindi + English, for the screen).

## 5. Screens

Every screen: Hindi label with English underneath, touch targets at least 56px, base font at least 18px, high contrast, works at 360px width. Footer on every screen: "डेमो: केवल नमूना डेटा / Demo: sample data only. Not for real patients."

| Route | Screen | Contents |
|---|---|---|
| `/` | Home | Big "बोलिए / Speak" button that opens `/record`. "आज का काम / Today's work" button that speaks the briefing (section 11). List of visits due today or overdue. Red alert badge with count, linking to `/anm`. Links to beneficiaries and month list. |
| `/record` | Record visit | The flow in section 6. |
| `/beneficiaries` | Beneficiaries | Name, husband's name, kind (pregnant / mother / child), last visit, next due date, HIGH RISK tag. Tap to see visit history. "Reset demo data" button (asks to confirm first). |
| `/anm` | ANM dashboard | High-risk alerts, newest first: name, reasons (Hindi + English), time, "unconfirmed" tag if applicable, "देखा / Seen" toggle. |
| `/month` | Month-end list | This month's completed visits grouped by type, with counts. Heading: "इन कामों का इंसेंटिव क्लेम करें / Claim incentives for these tasks". No rupee amounts (they differ by state). |

## 6. The record flow

Implement as a pure reducer in `src/lib/flow.ts` so it can be unit tested. States:

```
IDLE -> CAPTURE -> EXTRACTING -> MATCH_NAME -> ASK_MISSING <-> CAPTURE_ANSWER
     -> CONFIRM_VALUE -> READ_BACK -> CONFIRM -> SAVED | ALERT
```

1. **CAPTURE:** speak "बोलिए, आज किस घर गईं?" and focus the textarea. On "हो गया": if the text is empty or under 3 words, speak "आवाज़ साफ़ नहीं आई, एक बार फिर बोलिए।" and stay.
2. **EXTRACTING:** POST `/api/extract` with `{ utterance, current?: VisitDraft, beneficiaries: { id, name, husbandName }[] }`. It returns a `VisitDraft` (section 8). If offline or the request fails, add the utterance to the pending queue (section 10), speak "नेटवर्क आने पर भेजेंगे।" and return to IDLE.
3. **MATCH_NAME** (`src/lib/match.ts`, pure):
   - Normalise: lowercase, strip "devi", "ji", "kumari", "ke ghar", "ki"; allow small spelling differences (Sunita = Suneeta, edit distance 2 or less).
   - "X ke bachche / X ka baby / X ki beti" means the child whose `parentId` is X.
   - 1 match: attach `beneficiaryId`.
   - 2 or more matches: ask using husbands' names, e.g. "दो सुनीता हैं। राम प्रसाद वाली या मोहन वाली?" Show the two options as buttons too. Match her reply against the husbands' names.
   - 0 matches: ask "नया रजिस्ट्रेशन करें?" with Yes / No buttons. Yes creates a new beneficiary.
4. **ASK_MISSING:** for each missing required field (section 8), ask one short question from `phrases.ts`, **at most 2 questions per visit**. Her answer (through Flow into the answer box, or the mic) goes to `/api/extract` with `current`, so the server merges it. After 2 failed tries on a field, show large tap buttons or a number input for that field.
5. **CONFIRM_VALUE:** run range checks (section 9). If a value is out of range, speak e.g. "BP 510 बाई 100 सुना। सही है?" Yes keeps the value; No clears it and asks again.
6. **READ_BACK:** `buildReadBack(draft)` in `phrases.ts` makes a sentence like "सुनीता देवी, सातवाँ महीना, BP 150 बाई 100, Hb 9, पैरों में सूजन। सही है?" Use ordinal months (पहला, दूसरा, तीसरा, चौथा, पाँचवाँ, छठा, सातवाँ, आठवाँ, नौवाँ). Show the review card: each field in big text with an icon; missing fields in grey with "?".
7. **CONFIRM:** buttons "सही है / Correct" and "बदलो / Change", plus the answer box. Parse typed or spoken replies with `parseYesNo(text)` in `src/lib/yesno.ts`:
   - yes: haan, ha, haa, han, sahi, theek, thik, ok, okay, yes, हाँ, हां, सही, ठीक
   - no: nahi, nahin, nai, galat, no, badlo, नहीं, गलत, बदलो
   - If the reply is "no" plus more words (e.g. "nahi, BP 140 by 90"), send it to `/api/extract` as a correction with `current`, then go back to READ_BACK.
8. On yes, run `checkDanger(draft)` (section 9):
   - **Any reason → ALERT:** full-width red banner, `navigator.vibrate?.(400)`, speak "ये हाई-रिस्क केस है। आज ही PHC रेफर करें।", and create an ANM alert.
   - **No reasons → SAVED:** green tick.
   - In both cases: save the visit, set the next due date (section 8), mark the beneficiary `highRisk` if applicable, and speak "रिकॉर्ड सेव हो गया। अगली जाँच {date} को।" Format dates with `new Intl.DateTimeFormat('hi-IN', { day: 'numeric', month: 'long' })`.
9. **Safety rule:** if a danger sign was heard but she never confirms (she leaves the screen, or 60 seconds pass), **still create the ANM alert**, tagged "unconfirmed". Never silently drop a danger sign.

## 7. AI extraction (`/api/extract`)

- Server side only. Key in `GEMINI_API_KEY`; model ID in `GEMINI_MODEL` (use a current free-tier Flash model; copy the exact ID from Google AI Studio, as IDs change).
- Ask for JSON output (JSON response MIME type), then validate with the zod schema in `src/lib/schema.ts`. If invalid, retry once; if still invalid, return 502 and the UI asks her to repeat.
- **The AI only extracts. It never decides risk.** Risk is decided only by `checkDanger()`.
- Check the current `@google/genai` docs for exact option names; do not guess.
- Keep the system instruction in `src/lib/extractPrompt.ts`:

```text
You convert what an Indian ASHA health worker says about a home visit into JSON.
She speaks Hindi, English or Hinglish, in Devanagari or Roman script, often mixed in one sentence, possibly with Bhojpuri or Awadhi words and speech-recognition mistakes.

Rules:
- Output ONLY JSON matching the schema. No commentary.
- Never invent a value she did not say. If a value was not said, use null and add the field name to missing_fields.
- If "current" is given, return the full updated record: keep its values, add new information, and apply corrections ("nahi, BP 140 by 90" replaces only BP).
- Numbers: convert Hindi or English number words to digits. "saat" / "saatvan" / "सातवाँ" = 7, "nau" = 9, "dedh sau" = 150, "sau" = 100. "150 by 100", "150 upar 100", "150/100" = bp_systolic 150, bp_diastolic 100.
- Keep English health terms as they are: BP, Hb, IFA, TT, ANC, PNC.
- beneficiary_name: the person's name as said, without phrases like "ke ghar gayi". Use the beneficiaries list only to fix spelling when one name is clearly meant. For a child, return the parent's name plus "ka baccha".
- visit_type: "ANC" = pregnancy check, "PNC" = mother after delivery, "newborn" = baby check, "immunization" = vaccine ("teeka", "tika", "vaccine"), otherwise "other".
- symptoms: use only these codes:
  swelling_feet (pairon / paon mein sujan, soojan)
  swelling_face_hands (chehre / haathon mein sujan)
  bleeding (khoon aana, bleeding)
  severe_headache (tez sir dard)
  blurred_vision (dhundhla dikhna, aankhon ke aage andhera)
  fits (jhatke, daura, convulsion)
  fever (bukhar)
  not_feeding (doodh nahi pee raha, feed nahi le raha)
  fast_breathing (tez saans)
  dizziness (chakkar)
  abdominal_pain (pet dard)
  other (anything else; put her words in notes)
- medicines: short names as said, e.g. "IFA", "calcium".
- vaccines_given: e.g. "Penta 1", "OPV", "BCG". If a vaccine was given but not named, use ["unknown"] and add "vaccines_given" to missing_fields.
```

## 8. Data model (`src/lib/types.ts`)

```ts
export type VisitType = 'ANC' | 'PNC' | 'newborn' | 'immunization' | 'other';
export type Symptom =
  | 'swelling_feet' | 'swelling_face_hands' | 'bleeding' | 'severe_headache'
  | 'blurred_vision' | 'fits' | 'fever' | 'not_feeding' | 'fast_breathing'
  | 'dizziness' | 'abdominal_pain' | 'other';

export interface Beneficiary {
  id: string;
  name: string;            // Roman, e.g. "Sunita Devi"
  nameHi: string;          // Devanagari, for speech
  husbandName: string;
  husbandNameHi: string;
  kind: 'pregnant' | 'mother' | 'child';
  parentId?: string;       // child -> mother
  village: string;
  pregnancyMonth?: number;
  nextDueDate?: string;    // ISO date
  nextDueReason?: string;  // e.g. "ANC follow-up", "Penta 1"
  highRisk?: boolean;
}

export interface VisitDraft {
  beneficiary_name: string | null;
  visit_type: VisitType | null;
  pregnancy_month: number | null;
  bp_systolic: number | null;
  bp_diastolic: number | null;
  hb: number | null;
  weight_kg: number | null;
  symptoms: Symptom[];
  medicines: string[];
  vaccines_given: string[];
  next_due_date: string | null;
  notes: string | null;
  missing_fields: string[];
}

export interface Visit extends VisitDraft {
  id: string;
  beneficiaryId: string;
  createdAt: string;
  rawUtterances: string[];
  confirmed: boolean;
  dangerReasons: string[];
}

export interface Alert {
  id: string;
  visitId: string;
  beneficiaryId: string;
  reasons: string[];
  createdAt: string;
  unconfirmed: boolean;
  seen: boolean;
}
```

**Required fields** (checked in code, merged with the AI's `missing_fields`):
- ANC: beneficiary_name, pregnancy_month, bp_systolic + bp_diastolic, hb
- PNC: beneficiary_name, bp_systolic + bp_diastolic
- newborn: beneficiary_name
- immunization: beneficiary_name, vaccines_given (not "unknown")
- other: beneficiary_name

**Next due date** if she did not say one (demo defaults, labelled "suggested"): ANC +30 days, PNC +7, newborn +7, immunization +28, other none. Add a `// TODO: replace with the official schedule` comment.

## 9. Danger rules and range checks (code, not AI)

`src/lib/danger.ts` exports `checkDanger(v: VisitDraft): string[]` (reason codes; empty means normal). High risk if ANY of:

| Rule | Reason code |
|---|---|
| bp_systolic >= 140 OR bp_diastolic >= 90 | `high_bp` |
| symptoms include swelling_face_hands | `swelling_face_hands` |
| symptoms include bleeding | `bleeding` |
| symptoms include severe_headache | `severe_headache` |
| symptoms include blurred_vision | `blurred_vision` |
| symptoms include fits | `fits` |
| hb !== null and hb < 7 | `severe_anaemia` |
| visit_type newborn AND (not_feeding OR fever OR fast_breathing) | `newborn_danger` |

- Swelling of the feet alone is **not** a danger sign (common in pregnancy). Sunita's demo case is high risk because of BP.
- Each reason code has a Hindi + English label in `phrases.ts` for the ANM screen.
- Put this comment at the top of `danger.ts`: `// Demo rules based on common ASHA danger-sign training. Must be reviewed by doctors before any real use.`

`src/lib/ranges.ts`: bp_systolic 70 to 250, bp_diastolic 40 to 150, hb 3 to 18, pregnancy_month 1 to 9, weight_kg 0.5 to 150. Out-of-range values go to the CONFIRM_VALUE step.

## 10. Storage and offline (`src/lib/store.ts`)

- localStorage keys: `br.beneficiaries`, `br.visits`, `br.alerts`, `br.pending`. Wrap every read and write in try/catch; on a parse error, fall back to seed data.
- **Seed data** (`src/lib/seed.ts`): fictional, loaded on first run. Dates are relative to today.
  1. Sunita Devi (सुनीता देवी), husband Ram Prasad (राम प्रसाद), pregnant, 7th month, ANC due today
  2. Sunita Devi (सुनीता देवी), husband Mohan Lal (मोहन लाल), pregnant, 4th month, due in 10 days
  3. Rekha Kumari (रेखा कुमारी), husband Suresh (सुरेश), mother
  4. Rekha ka baccha (रेखा का बच्चा), child of Rekha, 6 weeks old, Penta 1 due today
  5. Pooja Yadav (पूजा यादव), husband Vikas (विकास), pregnant, new registration due today
  6. Anita Devi (अनीता देवी), husband Rajesh (राजेश), mother, PNC visit due in 2 days
- **Pending queue:** if offline (`!navigator.onLine`) or the request fails, store `{ utterance, createdAt }` in `br.pending`. On the window `online` event and on app load, process the queue one item at a time, then speak "बाकी रिकॉर्ड भेज दिए गए।"

## 11. Morning briefing

`buildBriefing(beneficiaries, today)` in `phrases.ts`: everyone with `nextDueDate` on or before today. Speak e.g. "आज तीन काम हैं: रेखा के बच्चे का टीका, सुनीता का फॉलो-अप, पूजा का रजिस्ट्रेशन।" If none: "आज कोई काम बाकी नहीं।"

## 12. Demo helpers

- On `/record`, a small "डेमो वाक्य / Demo sentence" button, shown only when `NEXT_PUBLIC_DEMO=1`, that fills the textarea with the Sunita sentence. Venues are noisy; this keeps the demo alive.
- README "Demo script":
  1. Home: tap "आज का काम" and hear the briefing.
  2. Record (via Wispr Flow): the Sunita sentence. The app asks which Sunita, then asks for Hb, reads back, and raises a HIGH RISK alert.
  3. Open the ANM dashboard: the alert is there.
  4. Record "BP 510 by 100": the app asks to confirm instead of saving.
  5. Record "Rekha ke bachche ko teeka lagaya": the app asks "कौन सा टीका?"
  6. Turn on airplane mode, record a visit (it goes to pending), turn the network back on (it gets processed).

## 13. Acceptance tests (all must pass before the demo)

**Manual** (keep as a checklist in the README):
1. "Sunita Devi ke ghar gayi, saatvan mahina, BP 150 by 100, pairon mein sujan hai, IFA le rahi hai" → asks which Sunita → "Ram Prasad wali" → asks "Hb टेस्ट हुआ? कितना था?" → "9 tha" → read-back → "haan" → HIGH RISK (`high_bp`), ANM alert created, next due date set.
2. The same sentence with "BP 510 by 100" → asks for confirmation instead of saving.
3. "Rekha ke bachche ko teeka lagaya" → immunization record for Rekha's baby → asks "कौन सा टीका?"
4. Empty or two-word input → "आवाज़ साफ़ नहीं आई, एक बार फिर बोलिए।"
5. Offline → goes to pending → back online → processed.

**Unit tests** (`vitest`, `npm test`), pure modules only, with the AI mocked (never call Gemini in unit tests):
- `danger.ts`: every rule; the Sunita case; feet swelling alone = normal; Hb 6.5 = severe_anaemia.
- `ranges.ts`: in-range and out-of-range values.
- `match.ts`: Sunita vs Suneeta; two Sunitas → disambiguation; "Rekha ke bachche" → child; no match.
- `yesno.ts`: yes words, no words, "nahi, BP 140 by 90" → correction.
- `flow.ts`: at most 2 questions; the safety rule creates an unconfirmed alert.
- `phrases.ts`: read-back with ordinal month and "150 बाई 100"; briefing text.

## 14. Folder structure

```
src/
  app/                 routes from section 5, plus api/extract and api/tts
                       (in a Vite project: src/pages/ for screens, server functions wherever the host expects them)
  components/          BigButton, AnswerBox, ReviewCard, AlertBanner, BeneficiaryList, Footer
  voice/               input.ts, speak.ts
  lib/                 types.ts, schema.ts, extractPrompt.ts, flow.ts, danger.ts, ranges.ts,
                       match.ts, yesno.ts, phrases.ts, store.ts, seed.ts, dates.ts
  lib/__tests__/       unit tests
.env.example
README.md              setup, demo script, acceptance checklist
```

Rule: `src/lib` is plain TypeScript with no React and no browser APIs, except `store.ts`. This keeps the logic testable.

## 15. Build order (commit after each step)

1. **Skeleton:** routes, layout, footer, BigButton, seed + store. *Done when* Home shows the seeded due list.
2. **Voice basics:** record screen with textarea, Done button and mic fallback; `speak()` working. *Done when* typed or spoken text appears and the app speaks prompts in Hindi.
3. **Extraction:** `/api/extract` with zod schema and prompt. *Done when* the Sunita sentence returns correct JSON.
4. **Rules:** `danger.ts`, `ranges.ts` and their tests. *Done when* tests pass.
5. **Flow:** name matching, missing-field questions, read-back, confirm, save/alert. *Done when* acceptance test 1 passes.
6. **Other screens:** ANM dashboard, beneficiaries, month list, morning briefing.
7. **Offline queue.**
8. **Polish and ship:** big UI, Hindi labels, demo button, README demo script. Deploy to Vercel and test on a real Android phone with Wispr Flow.

If time runs short, stop after step 6: that is a complete demo.

## 16. If you are restructuring an existing codebase

1. Read the whole repo first. Report in 5 to 10 lines: framework, what works, what is missing compared with this spec, and where any API keys or AI calls live.
2. Do **not** rewrite from scratch. Move code into the section 14 structure step by step; the app must still run after each step. Commit each step.
3. First priority: move any API key or AI call out of client code into a server function.
4. Pull logic out of components into `src/lib` (danger rules, matching, phrases) and add the unit tests.
5. Replace scattered `useState` flow logic with the reducer in `flow.ts`.
6. Keep existing UI components if they work; restyle them to the section 5 rules.
7. Delete a file only after confirming nothing imports it (search the codebase).
8. Then continue with section 15 from the first unfinished step.

## 17. Rules for Claude

- Follow this spec. If something here is wrong or impossible, say so and propose the smallest fix; do not silently diverge.
- Before editing, write a short plan. After each step, run `npm run build` and `npm test`, fix errors, then commit with a clear message.
- Keep it simple: no state-management libraries, no extra UI kits, no database.
- Never put secrets in client code. Never commit `.env*` files except `.env.example`.
- Never use real patient data. Do not log utterances or health data on the server. (Gemini's free tier may use requests to improve Google products.)
- All user-facing text goes through `phrases.ts`, in Hindi and English.
- When unsure how an external API works (Gemini, Sarvam, Web Speech), check its official docs instead of guessing.

## 18. Commands and environment

```bash
npm install
npm run dev     # local app at http://localhost:3000
npm test        # unit tests
npm run build   # must pass before every commit
```

`.env.local` (copy from `.env.example`):

```bash
GEMINI_API_KEY=        # free key from Google AI Studio
GEMINI_MODEL=          # exact free-tier Flash model ID from Google AI Studio
SARVAM_API_KEY=        # optional: more natural Hindi voice
NEXT_PUBLIC_DEMO=1     # shows the demo sentence button
```

**Deploy:** push to GitHub → import the repo in Vercel → add the environment variables → deploy. Test on Android Chrome over HTTPS, with Wispr Flow installed on the phone.
