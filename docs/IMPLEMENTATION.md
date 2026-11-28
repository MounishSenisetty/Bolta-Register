# What has been implemented

Honest status of the Bolta Register MVP. "Verified" means it was actually executed in this repo.

## Implemented

| Module | Status | Notes |
|---|---|---|
| A. ASHA dashboard | ✅ built | Totals, scheduled/completed/pending today, overdue, high-risk alerts, upcoming follow-ups; nav to all sections |
| B. Beneficiary management | ✅ built | Register, search by name, detail, household/children, previous visits, upcoming tasks, duplicate detection, forced disambiguation on same-name visits |
| C. Visit documentation | ✅ built | Free-text Hindi/Roman/Hinglish/English input; no fixed template |
| D. Gemini extraction | ✅ built | Strict JSON schema + Pydantic validation, explicit-only rules, no fallback. Verified live with `gemini-3.5-flash-lite` (see below) |
| E. Review & missing info | ✅ built | Field-level editing, uncertain/missing highlighting, ≤2 clarification rounds, remains `incomplete` if info is missing, explicit confirm |
| F. Risk engine | ✅ built, unit-tested | Deterministic rules, evidence, provisional vs confirmed, escalation guidance, non-diagnostic disclaimer |
| G. Alerts & ANM | ✅ built | Alerts persisted in PostgreSQL; ANM list/detail, referral initiate/update, follow-up notes, visit verification. No external notifications |
| H. Register & history | ✅ built | Filters by beneficiary, type, date, risk; audit trail on corrections/confirmations |
| I. Tasks | ✅ built | Today/pending/overdue/completed, complete action; follow-up tasks auto-created on confirm |
| J. Incentives | ✅ built | Record/associate/status/monthly summary; amounts only from config (none invented) |
| Voice (STT + TTS) | ✅ built and verified (API level) | Deepgram Nova-3 transcription; transcript always reviewed before extraction; Hindi read-aloud via Gemini TTS with read-back verification; English via Deepgram Aura-2. See docs/VOICE.md |
| Hindi-first interface | ✅ built (build verified, not visually reviewed) | Hindi shown first, English second on every screen; Hindi/English switch in Settings; Hindi risk wording from the backend |
| Responsive web UI | ✅ built | Phone bottom-nav, laptop sidebar |
| Docker Compose | ✅ verified | db + backend + frontend, healthchecks, named volume, migrations on start |
| Vercel/Render config | ⚠ files only | `vercel.json`, `render.yaml`, README steps. **Not deployed or tested live** |

## Verified by execution
* 16 unit tests pass (risk engine, validation, normalization).
* `docker compose up --build` starts all three services healthy; migration applied; seed loads once and refuses a second run.
* API smoke test Part A: 15 checks pass (health/DB, register, duplicate block, search, dashboards, tasks, incentives, validation, 404s).
* Acceptance Test 4: with no key → `503 gemini_not_configured`; with an invalid key → `502 gemini_error`; nothing saved either way.
* Acceptance Test 5 (beneficiary part): data survived `docker compose restart`.
* SPA deep links return 200 from Nginx.

## Live Gemini + Deepgram results
With the real keys (`gemini-3.5-flash-lite`, Deepgram `nova-3`/`aura-2-thalia-en`) `tests/smoke_api.py` passes **44/44** (plus 19 unit tests)
(acceptance tests 1, 2, 3, 4, 6 and the voice round trip). Still not done: a human check of real **Hindi** microphone speech
in a browser, a visual check of the UI, and any live Vercel/Render deployment.

## Not implemented (by design or limitation)
* Languages other than Hindi/English.
* Deepgram Hindi voice — none exists; Hindi speech comes from Gemini TTS instead (free-tier quota is tiny).
* Streaming/live captions — recordings are transcribed after you stop (simpler and more robust on weak networks).
* SMS / WhatsApp / push notifications — referral status is a record only.
* Authentication/authorization — ASHA/ANM is a view switch, not access control. Required before real data.
* Official incentive amounts/eligibility and clinically validated thresholds — configurable placeholders only.

## Design decisions worth knowing
* Missing ≠ normal; unmentioned ≠ absent; uncertain ≠ confirmed (enforced in schema, risk engine, DB statuses and UI).
* Alerts are created at extraction time as **provisional** so the ANM can see them early; they become **confirmed** only when the ASHA confirms the visit with verified values.
* "Swelling" triggers only for face/hands as specified; feet swelling is recorded but not alerted — a clinical reviewer may want to revisit this.
* Seed data is a manual command, flagged `is_demo=true`, and blocked from re-running.
