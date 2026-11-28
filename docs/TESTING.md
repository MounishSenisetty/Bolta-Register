# Testing the backend

Three levels, from fastest to most realistic. All commands run from the repo root with the stack up
(`docker compose up --build -d`).

## 1. Unit tests (no network, no key needed)

```bash
docker compose exec backend python -m pytest -v
```

Covers the pure logic in `backend/tests/`:

| File | What it proves |
|---|---|
| `test_risk_engine.py` | Every danger-sign rule and its boundary (BP 140/90, Hb < 7), face/hands swelling only, negated symptom never triggers, missing value ⇒ "not assessed" (never normal), uncertain ⇒ **provisional**, implausible BP (510) is flagged **and preserved**, "confirm as reported" resolves the flag, ≤ 2 clarification questions, immunization asks for the vaccine and never invents one |
| `test_normalization.py` | Devanagari digits, "150 by 100" / "150/100" / "१५० बाय १००", "saatvan / सातवां mahina" → 7, range checks |

No Gemini is involved in these tests: the risk engine and validators are deterministic by design.
(Gemini output is never mocked anywhere in this repo.)

## 2. API smoke test (real HTTP + real PostgreSQL)

```bash
docker compose exec backend python tests/smoke_api.py
```

* **Part A** (always runs): health/DB, register beneficiary, duplicate blocking, search, dashboards, tasks, incentives,
  input validation, 404s, and **Test 4** (no key ⇒ clean 503, nothing saved).
* **Part B** runs **only when the server has a working `GEMINI_API_KEY`** and exercises acceptance tests
  **1, 2, 3 and 6** with real Gemini calls (ANC + high BP → provisional alert → confirm → confirmed alert → ANM referral →
  verify → audit; BP 510 flagged and confirmation blocked; "teeka lagaya" asks for the vaccine instead of inventing one).
  Without a key those are printed as `SKIP`, never faked.

* **Part C** (voice, needs `DEEPGRAM_API_KEY`): synthesizes a sentence with Deepgram TTS, feeds that audio back into STT, checks the transcript, runs it through Gemini extraction with `input_method=voice` and verifies the audit trail; plus rejection of non-audio / too-short / corrupt audio.

It creates real rows named `Smoke Test <id>`; use a development database.

## 3. Manual / interactive

* Swagger UI: <http://localhost:8000/docs> — try any endpoint ("Try it out").
* Health: `curl localhost:8000/health` → `{"status":"ok","database":"ok","gemini_configured":true,...}`.
* Quick extraction by hand:
  ```bash
  curl -s -X POST localhost:8000/visits/extract -H 'content-type: application/json' \
    -d '{"text":"Sunita Devi ke ghar gayi, saatvan mahina, BP 150 by 100, pairon mein sujan hai, IFA le rahi hai."}'
  ```

## Acceptance test checklist

| # | Scenario | How to run | Needs Gemini |
|---|---|---|---|
| 1 | ANC + high BP → alert → ANM | smoke Part B, or UI: New Visit → paste the sentence → confirm → switch to ANM | yes |
| 2 | Invalid BP 510/100 | smoke Part B, or UI: warning card + "Originally reported" | yes |
| 3 | Immunization, ask vaccine | smoke Part B, or UI | yes |
| 4 | Gemini failure | smoke Part A (no key) or set a wrong key → `502 gemini_error` | no |
| 5 | Persistence | register a beneficiary → `docker compose restart` (or `down` then `up`, **without** `-v`) → still there | no |
| 6 | ANM alert review | smoke Part B, or UI ANM view → open alert → mark referral initiated → change status | yes |

Reset all data: `docker compose down -v`, then `up` and re-run `docker compose exec backend python -m app.seed`.

## Voice in the browser (manual)
1. Open the app on `http://localhost:3000` (mic works on localhost/HTTPS only).
2. New Visit → 🎤 → allow the microphone → speak → tap again. Edit the transcript if needed → Extract.
3. On the review page try 🔊 *Listen to warning* / *Listen to questions* and 🎤 *Speak your answer*.
4. Denying mic permission must show a clear message; stopping the backend must show a connection error, not a fake transcript.

## Useful database inspection

```bash
docker compose exec db psql -U bolta -d bolta_db -c "select id,rule_id,status from alerts;"
docker compose exec db psql -U bolta -d bolta_db -c "select id,confirmation_status,risk_level from visits;"
```
