# Bolta Register · बोलता रजिस्टर

> **"ASHA bolti hai, register khud bharta hai."**

A mobile-first **web application** (React + FastAPI + PostgreSQL) that helps ASHA workers document household
visits. The worker **speaks** (or types) a visit description in Hindi / Hinglish / English; Deepgram turns speech into
text, the worker checks the transcript, Gemini turns it into a structured record; the worker reviews and corrects it; a **deterministic Python risk engine** checks danger signs; the
confirmed visit is saved to the digital register and surfaced to the ANM.

> Decision-support prototype — **not a diagnostic system**. Risk rules are configurable prototype values and must be
> clinically validated before any real-world use.
>
> **Language & voice:** the whole interface is **Hindi first, English underneath** (Settings lets the user choose Hindi or
> English-only). Speech-to-text uses Deepgram Nova-3 (Hindi/English). Reading aloud uses the selected language: **Hindi via
> Gemini TTS** (verified against the text by Deepgram before playing) and English via Deepgram Aura-2. See docs/VOICE.md,
> including the Gemini free-tier TTS quota limit and privacy notes.

## Documentation

* [docs/IMPLEMENTATION.md](docs/IMPLEMENTATION.md) — what is built, verified, and not built
* [docs/BACKEND.md](docs/BACKEND.md) — modules, pipeline, risk rules, endpoints
* [docs/FRONTEND.md](docs/FRONTEND.md) — screens, safety UX, responsive layout
* [docs/ASSISTANT.md](docs/ASSISTANT.md) — the hands-free voice assistant (conversation that fills the form, registers new people)
* [docs/VOICE.md](docs/VOICE.md) — voice (STT/TTS) design, behaviour, limits, privacy
* [docs/TESTING.md](docs/TESTING.md) — how to test (unit, API smoke, manual, acceptance checklist)

## Architecture

| Layer | Responsibility |
|---|---|
| `frontend/` React + Vite + Tailwind | UI, forms, review/correction, dashboards. Talks **only** to the backend (`VITE_API_BASE_URL`). Never sees the Gemini key. |
| `backend/` FastAPI | REST API, Gemini call, Pydantic validation, business logic, deterministic risk engine, DB access. |
| Deepgram (REST, via backend) | `POST /voice/transcribe` (speech→text) and `POST /voice/speak` (text→speech). Key stays server-side. |
| Gemini (`google-genai`) | Natural-language understanding + structured extraction **only**. No risk levels, no diagnosis. Strict JSON schema. |
| `risk_engine.py` | Explicit rules → alerts (`provisional` / `confirmed`). No LLM involvement. |
| PostgreSQL | beneficiaries, visits, visit_observations, alerts, referrals, tasks, incentive_records, audit_logs. |

Extraction is independent of the input method (`gemini_service.extract_visit(text)`): typed text and Deepgram transcripts go through the same pipeline.

Voice flow: 🎤 record in browser → backend → Deepgram STT → **editable transcript shown to the worker** → Extract → Gemini → review → confirm. Transcripts are never auto-submitted.

## Run locally (Docker only — no Python/Node/Postgres install needed)

```bash
cp .env.example .env          # then edit: set GEMINI_API_KEY and a real POSTGRES_PASSWORD
# keep DATABASE_URL's password identical to POSTGRES_PASSWORD
docker compose up --build
```

* Frontend: http://localhost:3000 (change with `FRONTEND_PORT` in `.env` if the port is busy; then also set `FRONTEND_URL` to match)
* Backend API: http://localhost:8000 · Docs: http://localhost:8000/docs · Health: http://localhost:8000/health

Load the clearly-labelled **demonstration beneficiaries** (explicit, one-time, never automatic):

```bash
docker compose exec backend python -m app.seed
```

Teardown:

```bash
docker compose down        # stop, KEEP data (named volume bolta_pgdata)
docker compose down -v     # stop and DELETE all data
```

Migrations (Alembic) run automatically on backend start (`backend/start.sh`).

## Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | yes (extraction returns a `503 gemini_not_configured` error without it; **required at startup in production**) | Backend-only secret |
| `GEMINI_MODEL` | no (default `gemini-2.5-flash`; this project's `.env` uses `gemini-3.5-flash-lite`) | Model name |
| `DEEPGRAM_API_KEY` | needed for voice (**required at startup in production**; legacy name `Deepgram_api` also accepted) | Backend-only secret |
| `GEMINI_TTS_MODEL`, `GEMINI_TTS_VOICE` | no (`gemini-3.8-flash-lite-tts`, `Kore`) | Hindi read-aloud |
| `DEEPGRAM_STT_MODEL`, `DEEPGRAM_STT_LANGUAGE` | no (`nova-3`, `multi`) | Speech-to-text model / language mode |
| `DEEPGRAM_TTS_MODEL` | no (`aura-2-thalia-en`) | Read-aloud voice (English) |
| `DATABASE_URL` | yes (startup fails without it; must be PostgreSQL) | e.g. `postgresql://bolta:pw@db:5432/bolta_db` |
| `POSTGRES_USER/PASSWORD/DB` | yes (compose) | DB container credentials |
| `APP_ENV` | no (`development`/`production`) | Production enforces required vars, disables localhost CORS |
| `FRONTEND_URL` | yes in production | CORS origin(s), comma separated |
| `VITE_API_BASE_URL` | yes (frontend build) | Public backend URL (not a secret) |
| `INCENTIVE_AMOUNTS_JSON` | no | e.g. `{"ANC home visit": 200}` — **no amounts are built in** |
| `FOLLOWUP_DAYS_ANC`, `FOLLOWUP_DAYS_HIGH_RISK` | no | Default follow-up scheduling |
| `RISK_BP_SYSTOLIC`, `RISK_BP_DIASTOLIC`, `RISK_HB_SEVERE_BELOW` | no | Override risk thresholds (defaults 140 / 90 / 7) |

## Deploy (Vercel + Render) — instructions only

> **Status: not deployed by the author of this repo.** The config files below are provided but a live deployment has not been performed or tested.

1. **Backend + DB on Render:** push the repo to GitHub → Render → *New → Blueprint* → select this repo (`render.yaml`).
   Set `GEMINI_API_KEY` and `FRONTEND_URL` (your Vercel URL) in the dashboard. `DATABASE_URL` is wired from the managed Postgres.
   Migrations run on every start. Use a **paid plan** so the service doesn't sleep during a live demo (free web services sleep; free Postgres expires).
2. **Frontend on Vercel:** import the repo, set **Root Directory** = `frontend`, framework Vite, and the env var
   `VITE_API_BASE_URL=https://<your-render-service>.onrender.com`. `frontend/vercel.json` rewrites all routes to `index.html` so refreshing nested routes never 404s.
3. Put the Vercel URL into Render's `FRONTEND_URL` and redeploy the backend (CORS).
4. Verify: open `<render-url>/health` → `{"status":"ok"}`; open the Vercel URL, run a visit end to end.

## Safety design

* Gemini extracts only what is stated; missing ≠ normal; unmentioned symptom ≠ absent (a separate `negated_symptoms` list exists).
* Gemini output is validated with Pydantic; invalid output is rejected and nothing is saved. No fallback provider, no canned results.
* Implausible values (e.g. BP 510/100) are **flagged, preserved as originally reported, and block confirmation** until corrected or explicitly "confirmed as reported".
* Alerts: `provisional` when based on unverified/uncertain values or an unconfirmed visit; `confirmed` only after the worker confirms the visit with verified values.
* Max two clarification rounds; remaining gaps keep the visit `incomplete`.
* Alerts are stored in PostgreSQL. **No SMS/WhatsApp/push is sent** — referral status is a record only.
* Rule note: the "swelling" rule triggers on **face or hands** per the spec; swelling of feet is recorded but does not by itself trigger an alert.

## API endpoints

`GET /health` · `POST /voice/transcribe` · `POST /voice/speak` · `GET /dashboard/asha` · `GET /dashboard/anm`
`GET|POST /beneficiaries` · `GET /beneficiaries/duplicates` · `GET /beneficiaries/{id}`
`POST /visits/extract` · `GET /visits` (filters: beneficiary_id, visit_type, risk_level, status, date_from, date_to) · `GET|PATCH /visits/{id}` · `POST /visits/{id}/clarify|confirm|verify` · `GET /visits/{id}/audit`
`GET /alerts` · `GET|PATCH /alerts/{id}`
`GET|POST /referrals` · `PATCH /referrals/{id}`
`GET|POST /tasks` · `POST /tasks/{id}/complete`
`GET|POST /incentives` · `GET /incentives/summary` · `PATCH /incentives/{id}`

Errors are `{"detail": {"code", "message", "extra"}}`.

## Known limitations

* **No authentication.** The ASHA/ANM switch in the UI is a view selector only; the `X-Actor-Role` header is recorded in the audit log but is not a security control. Add real auth before handling real data.
* Hindi read-aloud depends on Gemini TTS, whose free tier allows only ~10 requests/day per model — use a paid plan. It is slower (≈5–10 s) because each clip is verified.
* Only Hindi and English are offered in the UI; other languages need their strings added (`frontend/src/labels.js`, `readout.js`, backend Hindi wording).
* Microphone access needs HTTPS or `localhost`; opening the app from a phone over plain `http://<laptop-ip>` will not allow recording (the Vercel deployment is HTTPS).
* No external notifications (SMS/WhatsApp).
* Risk rules and incentive activities are prototype configuration, not official guidance.

## Tests

```bash
docker compose exec backend python -m pytest         # unit tests
docker compose exec backend python tests/smoke_api.py   # API smoke/acceptance (see docs/TESTING.md)
```
