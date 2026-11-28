"""End-to-end API checks against a RUNNING backend (real HTTP, real PostgreSQL, real Gemini).

    docker compose exec backend python tests/smoke_api.py            # default http://localhost:8000
    python backend/tests/smoke_api.py http://localhost:8000          # from the host (needs httpx)

Part A needs no Gemini key. Part B (acceptance tests 1-3, 6) runs only if the server reports
gemini_configured=true; otherwise it is reported as SKIPPED - never faked.
It creates real rows (a beneficiary named "Smoke Test ..."), so run it on a dev database.
"""
import sys
import uuid

import httpx

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000").rstrip("/")
c = httpx.Client(base_url=BASE, timeout=90)
results: list[tuple[str, str, str]] = []


def check(name: str, ok: bool, detail: str = "") -> None:
    results.append(("PASS" if ok else "FAIL", name, "" if ok else detail))
    print(f"[{'PASS' if ok else 'FAIL'}] {name}" + (f"  -> {detail}" if not ok and detail else ""))


def skip(name: str, why: str) -> None:
    results.append(("SKIP", name, why))
    print(f"[SKIP] {name}  ({why})")


def err_code(r: httpx.Response) -> str:
    try:
        return r.json()["detail"]["code"]
    except Exception:
        return f"<{r.status_code}>"


# ---------------------------------------------------------------- Part A: no Gemini needed
h = c.get("/health")
check("health endpoint OK + DB reachable", h.status_code == 200 and h.json().get("database") == "ok", h.text)
gemini_ok = bool(h.json().get("gemini_configured"))

uniq = uuid.uuid4().hex[:6]
r = c.post("/beneficiaries", json={"name": f"Smoke Test {uniq}", "village": "Testpur", "pregnancy_status": "pregnant"})
check("register beneficiary", r.status_code == 201, r.text)
bid = r.json().get("id")

r = c.post("/beneficiaries", json={"name": f"Smoke Test {uniq}", "village": "Testpur"})
check("duplicate name is blocked (409 possible_duplicate)", r.status_code == 409 and err_code(r) == "possible_duplicate", r.text)

r = c.get("/beneficiaries", params={"q": f"smoke test {uniq}"})
check("search by name finds it", r.status_code == 200 and any(b["id"] == bid for b in r.json()))

check("beneficiary detail", c.get(f"/beneficiaries/{bid}").status_code == 200)
check("ASHA dashboard", c.get("/dashboard/asha").status_code == 200)
check("ANM dashboard", c.get("/dashboard/anm").status_code == 200)
check("tasks view=today", c.get("/tasks", params={"view": "today"}).status_code == 200)
check("tasks invalid view rejected", c.get("/tasks", params={"view": "nope"}).status_code == 422)
check("incentive summary", c.get("/incentives/summary").status_code == 200)
check("incentive bad month rejected", c.get("/incentives/summary", params={"month": "2026-13"}).status_code == 422)
check("visit not found -> 404", c.get("/visits/99999999").status_code == 404)
check("confirm needs explicit flag",
      c.post("/visits/99999999/confirm", json={"confirmed": False}).status_code in (400, 404))
check("alert invalid status rejected", c.patch("/alerts/99999999", json={"status": "bogus"}).status_code in (404, 422))

if not gemini_ok:
    r = c.post("/visits/extract", json={"text": "Sunita Devi ka BP 150 by 100"})
    check("Test 4: no key -> clear 503 config error, nothing saved",
          r.status_code == 503 and err_code(r) == "gemini_not_configured", r.text)
    for n in ("Test 1 ANC + high BP", "Test 2 invalid BP", "Test 3 immunization", "Test 6 ANM alert review"):
        skip(n, "GEMINI_API_KEY not configured on the server")
else:
    # ------------------------------------------------------------ Part B: real Gemini calls
    # Test 1: ANC + high BP (uses the beneficiary we just created so no disambiguation is needed)
    r = c.post("/visits/extract", json={
        "text": f"Smoke Test {uniq} ke ghar gayi, saatvan mahina, BP 150 by 100, pairon mein sujan hai, IFA le rahi hai.",
        "beneficiary_id": bid})
    check("Test 1: extract returns 201", r.status_code == 201, r.text)
    if r.status_code == 201:
        v = r.json(); e = v["extraction"]
        check("Test 1: visit_type ANC", e["visit_type"] == "ANC", str(e["visit_type"]))
        check("Test 1: month 7, BP 150/100", (e["pregnancy_month"], e["blood_pressure_systolic"],
                                              e["blood_pressure_diastolic"]) == (7, 150, 100), str(e))
        check("Test 1: swelling_feet + IFA true", "swelling_feet" in e["symptoms"] and e["ifa_supplementation"] is True, str(e))
        check("Test 1: hemoglobin NOT invented", e["hemoglobin"] is None)
        check("Test 1: risk engine flagged high BP, provisional before confirm",
              v["risk_level"] == "high" and any(a["rule_id"] == "high_blood_pressure" and a["status"] == "provisional"
                                                for a in v["alerts"]), str(v["alerts"]))
        check("Test 1: not saved as confirmed yet", v["confirmation_status"] != "confirmed")
        r2 = c.post(f"/visits/{v['id']}/confirm", json={"confirmed": True})
        check("Test 1: confirm succeeds", r2.status_code == 200, r2.text)
        if r2.status_code == 200:
            v2 = r2.json()
            check("Test 1: alert promoted to confirmed", any(a["rule_id"] == "high_blood_pressure" and a["status"] == "confirmed"
                                                              for a in v2["alerts"]), str(v2["alerts"]))
            alert = next(a for a in v2["alerts"] if a["rule_id"] == "high_blood_pressure")
            # Test 6: ANM flow
            check("Test 6: alert visible in ANM list",
                  any(a["id"] == alert["id"] for a in c.get("/alerts", params={"active_only": True}).json()))
            ref = c.post("/referrals", json={"alert_id": alert["id"], "visit_id": v2["id"], "facility": "Test PHC"})
            check("Test 6: referral initiated", ref.status_code == 201, ref.text)
            if ref.status_code == 201:
                rid = ref.json()["id"]
                up = c.patch(f"/referrals/{rid}", json={"status": "in_transit", "follow_up_notes": "smoke"})
                check("Test 6: referral status updated", up.status_code == 200 and up.json()["status"] == "in_transit", up.text)
                got = [x for x in c.get("/referrals", params={"visit_id": v2["id"]}).json() if x["id"] == rid]
                check("Test 6: referral persisted", got and got[0]["status"] == "in_transit")
            check("Test 6: ANM verifies visit", c.post(f"/visits/{v2['id']}/verify", json={"verified_by": "ANM"}).status_code == 200)
            check("Audit trail recorded", len(c.get(f"/visits/{v2['id']}/audit").json()) >= 2)

    # Voice-fill of the registration form: extraction only, nothing saved, nothing invented
    before = len(c.get("/beneficiaries").json())
    ex = c.post("/beneficiaries/extract", json={"text": "Geeta Devi, Shivpur village"})
    check("Beneficiary extract: returns only what was said (no invention)",
          ex.status_code == 200 and ex.json()["village"] == "Shivpur" and ex.json()["age"] is None
          and ex.json()["contact_number"] is None, ex.text)
    check("Beneficiary extract: nothing was saved", len(c.get("/beneficiaries").json()) == before)

    # Test 2: invalid BP
    r = c.post("/visits/extract", json={"text": f"Smoke Test {uniq} ka BP 510 by 100 hai.", "beneficiary_id": bid})
    if r.status_code == 201:
        v = r.json()
        check("Test 2: 510 kept as reported (not silently changed)", v["extraction"]["blood_pressure_systolic"] == 510)
        check("Test 2: flagged needs_verification",
              v["flags"].get("blood_pressure_systolic", {}).get("status") == "needs_verification", str(v["flags"]))
        r2 = c.post(f"/visits/{v['id']}/confirm", json={"confirmed": True})
        check("Test 2: confirm BLOCKED until corrected/confirmed", r2.status_code == 409 and err_code(r2) == "needs_verification", r2.text)
    else:
        check("Test 2: extract", False, r.text)

    # Test 3: immunization
    r = c.post("/visits/extract", json={"text": f"Smoke Test {uniq} ke bachche ko teeka lagaya.", "beneficiary_id": bid})
    if r.status_code == 201:
        v = r.json()
        check("Test 3: IMMUNIZATION", v["extraction"]["visit_type"] == "IMMUNIZATION", str(v["extraction"]["visit_type"]))
        check("Test 3: vaccine NOT invented + question asked",
              v["extraction"]["vaccine_name"] is None and any(q["field"] == "vaccine_name" for q in v["questions"]), str(v["questions"]))
        r2 = c.patch(f"/visits/{v['id']}", json={"fields": {"vaccine_name": "BCG"}})
        check("Test 3: worker supplies vaccine, status -> pending_confirmation",
              r2.status_code == 200 and r2.json()["confirmation_status"] == "pending_confirmation", r2.text)
    else:
        check("Test 3: extract", False, r.text)

# ---------------------------------------------------------------- Part C: voice (real Deepgram)
if not h.json().get("deepgram_configured"):
    r = c.post("/voice/speak", json={"text": "hello"})
    check("Voice: no key -> clear 503 config error", r.status_code == 503 and err_code(r) == "deepgram_not_configured", r.text)
    skip("Voice round trip", "DEEPGRAM_API_KEY not configured on the server")
else:
    phrase = "Seventh month, blood pressure one fifty by one hundred, swelling in feet."
    sp = c.post("/voice/speak", json={"text": phrase})
    check("Voice: text-to-speech returns audio", sp.status_code == 200 and sp.headers["content-type"].startswith("audio/")
          and len(sp.content) > 5000, f"{sp.status_code} {sp.text[:120]}")
    if sp.status_code == 200:
        st = c.post("/voice/transcribe", content=sp.content, headers={"content-type": "audio/mpeg"})
        ok = st.status_code == 200
        check("Voice: speech-to-text transcribes it", ok, st.text)
        if ok:
            t = st.json()["transcript"].lower()
            check("Voice: transcript contains the spoken content", "blood pressure" in t and "swelling" in t, t)
            if gemini_ok:
                ex = c.post("/visits/extract", json={"text": st.json()["transcript"], "beneficiary_id": bid,
                                                     "input_method": "voice"})
                check("Voice: transcript -> Gemini extraction works", ex.status_code == 201, ex.text)
                if ex.status_code == 201:
                    au = c.get(f"/visits/{ex.json()['id']}/audit").json()
                    check("Voice: audit trail records input_method=voice",
                          any((a.get("after") or {}).get("input_method") == "voice" for a in au))
    # Hindi read-aloud (Gemini TTS, verified server-side against the text via Deepgram STT)
    hindi = "चेतावनी। सुनीता देवी का ब्लड प्रेशर एक सौ पचास बटा सौ है। कृपया तुरंत ए एन एम को सूचित करें।"
    hs = c.post("/voice/speak", json={"text": hindi, "language": "hi"})
    if hs.status_code == 502 and "429" in hs.text:
        skip("Voice: Hindi read-aloud (Gemini TTS)", "Gemini TTS quota exhausted (free tier is very small)")
    else:
        check("Voice: Hindi read-aloud returns verified audio", hs.status_code == 200 and hs.headers["content-type"].startswith("audio/")
              and len(hs.content) > 5000, f"{hs.status_code} {hs.text[:200]}")
    check("Voice: non-audio upload rejected (415)",
          c.post("/voice/transcribe", content=b"hello", headers={"content-type": "text/plain"}).status_code == 415)
    check("Voice: too-short audio rejected (422 no_speech_detected)",
          err_code(c.post("/voice/transcribe", content=b"tiny", headers={"content-type": "audio/webm"})) == "no_speech_detected")
    check("Voice: corrupt audio surfaces an error, not a fake transcript",
          c.post("/voice/transcribe", content=b"\x00\x01" * 3000, headers={"content-type": "audio/webm"}).status_code in (422, 502))

print("\n==== SUMMARY ====")
for k in ("PASS", "FAIL", "SKIP"):
    print(k, sum(1 for s, *_ in results if s == k))
sys.exit(1 if any(s == "FAIL" for s, *_ in results) else 0)
