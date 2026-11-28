# Frontend documentation (React + Vite + Tailwind)

React 18 · Vite 6 · Tailwind 3 · React Router 6 · native `fetch`. A responsive **web app** (not a native app): phone-first,
with a sidebar layout on tablets/laptops.

## Run
* With Docker (production build served by Nginx): `docker compose up --build` → <http://localhost:3000> (`FRONTEND_PORT` to change).
* Hot-reload development (optional, needs Node 20+): `cd frontend && npm install && npm run dev` → <http://localhost:5173>
  with `VITE_API_BASE_URL=http://localhost:8000` (the backend allows this origin when `APP_ENV=development`).

`VITE_API_BASE_URL` is baked in at **build time** and is public — no secrets ever go in the frontend. The browser never calls Gemini.

## Structure (`frontend/src/`)
| File | Purpose |
|---|---|
| `lang.jsx` | `LangProvider`, `<B hi en />` (selected language first, English second), `useTr()`; choice saved in localStorage; default Hindi |
| `labels.js` | Fixed bilingual labels (visit types, symptoms, statuses) and Hindi versions of API error messages |
| `readout.js` | Builds the Hindi/English text read aloud (record, alert, dashboard) from fixed templates |
| `pages/Settings.jsx` | Language choice + voice feature status |
| `api.js` | The single API client; typed `ApiError` (`code`, `message`, `extra`); sends `X-Actor-Role` |
| `App.jsx` | Layout + routes. Phones: top bar + bottom tabs. ≥768px: left sidebar. ASHA/ANM view switch |
| `components/Voice.jsx` | `VoiceInput` (record → backend → transcript) and `SpeakButton` (read aloud) |
| `components/ui.jsx` | Shared pieces: `Page`, `Stat`, chips (`AlertChip`, `StatusChip`, `RiskChip`), `Spinner`, `ErrorBox`, `useLoad`, `Disclaimer` |
| `pages/Dashboard.jsx` | ASHA home: totals, today's scheduled/completed/pending, overdue, high-risk alerts, upcoming follow-ups |
| `pages/Beneficiaries.jsx`, `BeneficiaryForm.jsx`, `BeneficiaryDetail.jsx` | Search, register (duplicate warning), detail with household, visits, follow-ups |
| `pages/NewVisit.jsx` | Free-text description (+ optional beneficiary) → extraction |
| `pages/VisitReview.jsx` | Core screen: beneficiary disambiguation, risk panel, editable fields, flags, clarification, confirm, audit trail |
| `pages/History.jsx` | Digital register with filters (beneficiary, type, risk, date range) |
| `pages/Tasks.jsx` | Today / pending / overdue / completed with "Done" |
| `pages/Incentives.jsx` | Monthly summary, record activity, change status |
| `pages/AnmDashboard.jsx`, `AnmAlert.jsx` | ANM counts, alert list/filter, alert review, referral, verify |

Routing: `vercel.json` (Vercel) and `nginx.conf` (Docker) both fall back to `index.html`, so refreshing e.g. `/visits/12` never 404s.

## Screens & the safety rules the UI enforces
* **New Visit** – 🎤 *Tap to speak* records audio (MediaRecorder), sends it to the backend and drops the **transcript into the editable text box** with a "check what was heard" notice (and a warning when recognition confidence is low). Nothing is submitted until the worker presses *Extract*. Typing still works.
* **Clarification** – 🔊 *Listen to questions* and 🎤 *Speak your answer*. **Risk panel** – 🔊 *Listen to warning*. Controls only appear when the server reports Deepgram configured and the browser can record; otherwise a short explanation is shown instead of a dead button.
* **Review** – every extracted field is editable. Fields not stated show a **"Not recorded"** badge. Symptoms are tri-state
  (*Not mentioned / Present / Absent*) so "unmentioned" is never shown as "absent".
* **Uncertain / implausible values** (e.g. BP 510) show an amber/red card with the reason and the **"Originally reported"** value;
  the worker must correct it or press *Confirm as reported* before saving.
* **Same-name beneficiaries** (e.g. two "Sunita Devi") force an explicit choice before Confirm is enabled.
* **Risk panel** – red banner with rule, evidence, escalation guidance, and a **PROVISIONAL** vs **CONFIRMED** chip.
  "No danger sign reported" is worded so it never implies "healthy", and lists what was *not assessed*.
* **Confirm** is a separate explicit button; edits are saved with *Save corrections* (audited). Max two clarification rounds are shown.
* Errors from the API (including Gemini failures) are shown verbatim in a red box; nothing is shown as saved unless the API succeeded.
* The ANM referral screen states that **no SMS/WhatsApp is sent** — it only records status.

## Language
Every screen shows the selected language first and English beneath/after it (`<B>`); with **English** selected only English is shown. Switch with the हि/EN toggle in the header, the sidebar, or **Settings**. Dates use the Hindi locale. API error codes have Hindi explanations (`ERROR_HI`). Server-written risk wording (labels, guidance, flag reasons) comes from the backend in both languages.

**Read aloud:** 🔊 *सुनें / Listen* appears on the dashboard, the whole visit record (for verification before confirming), each danger-sign warning, clarification questions, and ANM alert pages. It speaks the selected language only.

## Responsive behaviour
| Width | Layout |
|---|---|
| < 768px (phones) | Single column, top bar, fixed bottom tab bar, ≥ 48px touch targets |
| ≥ 768px (tablet/laptop) | Left sidebar (with Incentives link and role switch), content up to 1024px, 2-column lists, 4–6 column stat grids, forms/detail pages centered at a readable width |

## Styling
Tailwind with a teal "brand" palette, high contrast, Noto Sans + Noto Sans Devanagari, red/amber/green reserved for clinical status.
Hindi labels appear next to English ones on key controls.

## Voice on every form
* **Register beneficiary:** the top card fills the whole form from one spoken description (Deepgram speech-to-text, then Gemini extraction via `POST /beneficiaries/extract`). Only what was said is filled; the worker reviews and presses Register. Nothing is saved by the extraction.
* **Single fields:** a small 🎤 beside the label fills that one field (beneficiary name/husband/village, search boxes, referral facility and notes, ANM review note, incentive activity).
* Numeric/ID fields (age, phone, household ID) are filled by the whole-form voice fill, not per-field.
