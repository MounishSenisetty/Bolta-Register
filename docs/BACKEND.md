# Backend documentation (FastAPI)

Python 3.12 · FastAPI · SQLAlchemy 2 · Alembic · Pydantic v2 · PostgreSQL · `google-genai`.
Interactive API docs: <http://localhost:8000/docs>.

## Module map (`backend/app/`)

| Path | Role |
|---|---|
| `main.py` | App factory, CORS, startup validation (config + DB reachable), global error handlers, `/health` |
| `config.py` | Env-driven settings. Rejects non-PostgreSQL URLs; in `APP_ENV=production` requires `GEMINI_API_KEY` + `FRONTEND_URL` |
| `database.py`, `models.py` | SQLAlchemy engine/session and the 8 tables |
| `schemas.py` | `ExtractedVisit` (the Gemini contract) and request models |
| `constants.py` | Visit types, symptom enum, allowed statuses |
| `errors.py` | `ApiError` → `{"detail": {"code","message","extra"}}` |
| `routers/` | HTTP layer only: `beneficiaries, visits, alerts, referrals, tasks, incentives, dashboard` |
| `services/gemini_service.py` | The **only** place Gemini is called |
| `services/gemini_tts.py` | Hindi speech (Gemini TTS) with Deepgram read-back verification |
| `services/deepgram_service.py` | The **only** place Deepgram is called (STT + TTS) |
| `routers/voice.py` | `POST /voice/transcribe`, `POST /voice/speak` |
| `services/extraction_service.py` | Pure analysis: flags, missing fields, clarification questions |
| `services/risk_engine.py` | Pure deterministic danger-sign rules |
| `services/visit_service.py` | Visit lifecycle (extract → patch → clarify → confirm → verify), alert sync, audit |
| `services/beneficiary_service.py` | Search, duplicate detection, matching names to beneficiaries |
| `utils/normalization.py`, `utils/validation.py` | Number/BP/month parsing; plausible-range checks |
| `seed.py` | Explicit demo data loader (never runs on startup) |
| `alembic/versions/0001_initial_schema.py` | Migration (runs automatically via `start.sh`) |

## The visit pipeline

```
text ──► Gemini (strict JSON schema, temperature 0) ──► Pydantic ExtractedVisit (rejected if invalid)
     ──► beneficiary matching (0 / 1 / many candidates)
     ──► flags: implausible values, model-declared uncertainty, independent regex cross-check of BP & month
     ──► missing mandatory/recommended fields ──► ≤ 2 clarification questions
     ──► risk_engine.evaluate()  (deterministic)  ──► alerts (provisional)
     ──► worker reviews / corrects (PATCH, audited, risk re-run)
     ──► worker explicitly confirms ──► status confirmed|incomplete, alerts → confirmed, follow-up task, incentive record
     ──► ANM reviews alert, referral, verifies visit
```

### Gemini rules enforced in code
* Reads `GEMINI_API_KEY` from the backend env only; missing → `503 gemini_not_configured`.
* API/network failure → `502 gemini_error`; schema-invalid or empty output → `502 invalid_extraction`. **Nothing is saved** and no fallback provider or canned result exists.
* The prompt forbids diagnosis/risk/referral decisions, invention of values, and treating "not mentioned" as "absent" (separate `negated_symptoms`).
* `missing_fields` is computed server-side; the model's opinion is not trusted for it.

### Risk engine (`risk_engine.py`) — prototype, configurable, not diagnostic
| Rule id | Trigger |
|---|---|
| `high_blood_pressure` | systolic ≥ 140 **or** diastolic ≥ 90 (env `RISK_BP_SYSTOLIC/DIASTOLIC`) |
| `severe_anemia` | hemoglobin < 7 (env `RISK_HB_SEVERE_BELOW`) |
| `swelling_face_hands` | swelling of face or hands (feet alone does **not** trigger, per the spec) |
| `bleeding`, `severe_headache` (headache or blurred vision), `convulsions` | reported symptom |
| `newborn_danger_signs` | not feeding, fever or fast breathing |

Semantics: missing value ⇒ listed under `not_assessed`, never "normal"; uncertain / implausible / unverified value ⇒
finding is **provisional** (`basis_confirmed=false`); result level is `high` or `none_detected` (≠ "normal").

### Visit statuses vs alert statuses (stored separately)
* Visit: `draft` → `incomplete` / `pending_confirmation` → `confirmed` (only after explicit `POST /visits/{id}/confirm {"confirmed": true}`).
  Confirming with missing mandatory info saves it as `incomplete`; confirming with unresolved implausible values is refused (`409 needs_verification`).
* Alert: `provisional` → `confirmed` (set by the engine at confirmation) → `reviewed` / `resolved` (ANM). If a correction removes the trigger the alert is auto-resolved with an `[auto]` note.

## Database tables
`beneficiaries`, `visits` (+ JSONB working state), `visit_observations` (one row per extracted field with status/original value/corrected),
`alerts` (unique per visit+rule, evidence JSON), `referrals`, `tasks`, `incentive_records` (amount NULL unless configured), `audit_logs`
(entity, action, actor, before/after). CHECK constraints guard the status columns; FKs link beneficiary ↔ visit ↔ alert ↔ referral.

## Endpoints

| Method & path | Purpose |
|---|---|
| `GET /health` | Liveness + DB check (`gemini_configured` boolean, never the key) |
| `GET /dashboard/asha`, `GET /dashboard/anm` | Counts, today's tasks, alerts, follow-ups |
| `POST /voice/transcribe` | Raw audio body → `{transcript, confidence, duration_seconds}`. Not saved, not extracted |
| `POST /voice/speak` | `{text, language: hi\|en}` → audio. `hi` = Gemini TTS + read-back verification; `en` = Deepgram |
| `GET /beneficiaries?q=&kind=` | Search by name (substring/fuzzy) |
| `POST /beneficiaries[?force=true]` | Register; `409 possible_duplicate` unless forced |
| `GET /beneficiaries/duplicates`, `GET /beneficiaries/{id}` | Same-name groups; detail with household, children, visits, upcoming tasks |
| `POST /visits/extract` | Text → Gemini → validated, analysed visit awaiting review |
| `GET /visits?beneficiary_id=&visit_type=&risk_level=&status=&date_from=&date_to=` | Digital register |
| `GET/PATCH /visits/{id}` | Read; correct fields, choose beneficiary, `confirm_as_reported`, `follow_up_date` (audited) |
| `POST /visits/{id}/clarify` | Answer questions (max 2 rounds), re-extracts and merges (worker's corrections win) |
| `POST /visits/{id}/confirm` | Explicit confirmation |
| `POST /visits/{id}/verify`, `GET /visits/{id}/audit` | ANM verification; audit trail |
| `GET /alerts?status=&active_only=`, `GET/PATCH /alerts/{id}` | ANM list/detail; mark `reviewed`/`resolved` |
| `GET/POST /referrals`, `PATCH /referrals/{id}` | Record referral initiated/status/facility/follow-up. **No SMS/WhatsApp is sent** |
| `GET/POST /tasks?view=today\|upcoming\|pending\|overdue\|completed`, `POST /tasks/{id}/complete` | Follow-ups |
| `GET/POST /incentives`, `GET /incentives/summary?month=YYYY-MM`, `PATCH /incentives/{id}` | Incentive tracking; amounts only from `INCENTIVE_AMOUNTS_JSON` |

Dates for "today/overdue" use India time (IST).

## Configuration
See the table in the root `README.md`. Production extras: `APP_ENV=production` fails fast without `GEMINI_API_KEY`/`FRONTEND_URL`
and drops the localhost CORS origins.

## Privacy
Voice recordings are streamed through the backend to Deepgram (a third-party processor) and are **not stored** by this app;
only the reviewed transcript (as the visit's `raw_text`) is saved. Review Deepgram's data-handling terms and obtain
consent / legal clearance before using real patient speech.

## Known limitations
No authentication (the `X-Actor-Role` header is only recorded in the audit log); Hindi read-aloud needs a paid Gemini plan for real use; thresholds and incentive
activities are prototype values awaiting clinical/official validation; Gemini behaviour for edge-case phrasing should be
reviewed with real ASHA examples.
