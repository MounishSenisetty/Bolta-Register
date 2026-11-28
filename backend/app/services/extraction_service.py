"""Turns a visit's extracted data into an analysed record: flags, missing fields,
clarification questions, and a deterministic risk evaluation. Pure functions - no DB, no AI."""
from typing import Optional

from app.config import get_settings
from app.constants import SYMPTOM_VALUES
from app.services import risk_engine
from app.utils import normalization as N
from app.utils import validation as V

MANDATORY = {
    "ANC": ["pregnancy_month", "blood_pressure"],
    "IMMUNIZATION": ["vaccine_name"],
}
RECOMMENDED = {
    "ANC": ["hemoglobin"],
}

FIELD_HI = {
    "blood_pressure": "ब्लड प्रेशर", "blood_pressure_systolic": "ब्लड प्रेशर (ऊपर का)",
    "blood_pressure_diastolic": "ब्लड प्रेशर (नीचे का)", "hemoglobin": "हीमोग्लोबिन",
    "pregnancy_month": "गर्भावस्था का महीना", "weight_kg": "वज़न", "vaccine_name": "टीके का नाम",
    "beneficiary": "लाभार्थी", "visit_type": "विज़िट का प्रकार",
}

QUESTION_TEXT = {
    "pregnancy_month": ("Which month of pregnancy is she in?", "गर्भावस्था का कौन सा महीना चल रहा है?"),
    "blood_pressure": ("What is the blood pressure reading (upper and lower)?", "ब्लड प्रेशर कितना है (ऊपर और नीचे का)?"),
    "vaccine_name": ("Which vaccine was given?", "कौन सा टीका लगाया गया?"),
    "hemoglobin": ("Was hemoglobin (Hb) measured? If yes, what was the value?", "क्या हीमोग्लोबिन (Hb) जांचा गया? कितना आया?"),
    "visit_type": ("What kind of visit was this (ANC, PNC, immunization, newborn)?", "यह किस तरह की विज़िट थी (ANC, PNC, टीकाकरण, नवजात)?"),
}


def compute_flags(data: dict, raw_text: str, corrected: list, confirmed: dict) -> dict:
    flags: dict = {}

    # 1. implausible values
    flags.update(V.range_flags(data))
    inc = V.bp_pair_incomplete(data)
    if inc:
        flags["blood_pressure_systolic" if data.get("blood_pressure_systolic") is None else "blood_pressure_diastolic"] = {
            "status": "uncertain", "reason": inc,
            "reason_hi": "बीपी के दो अंकों में से सिर्फ़ एक बताया गया है।"}

    # 2. model-declared uncertainty
    for u in data.get("uncertain_fields") or []:
        u = (u or "").strip()
        if not u:
            continue
        if u == "symptoms":
            for s in data.get("symptoms") or []:
                flags.setdefault(f"symptom:{s}", {"status": "uncertain", "reason": "Marked uncertain by extraction.",
                                              "reason_hi": "सिस्टम इस जानकारी को लेकर निश्चित नहीं है। कृपया जाँचें।"})
        elif u.startswith("symptom:") or u in SYMPTOM_VALUES:
            key = u if u.startswith("symptom:") else f"symptom:{u}"
            flags.setdefault(key, {"status": "uncertain", "reason": "Marked uncertain by extraction.",
                                              "reason_hi": "सिस्टम इस जानकारी को लेकर निश्चित नहीं है। कृपया जाँचें।"})
        elif u == "blood_pressure":
            for f in ("blood_pressure_systolic", "blood_pressure_diastolic"):
                flags.setdefault(f, {"status": "uncertain", "reason": "Marked uncertain by extraction.",
                                              "reason_hi": "सिस्टम इस जानकारी को लेकर निश्चित नहीं है। कृपया जाँचें।"})
        elif u in data:
            flags.setdefault(u, {"status": "uncertain", "reason": "Marked uncertain by extraction.",
                                              "reason_hi": "सिस्टम इस जानकारी को लेकर निश्चित नहीं है। कृपया जाँचें।"})

    # 3. independent deterministic cross-check against the raw text (never overrides, only flags)
    bp = N.find_blood_pressure(raw_text)
    s, d = data.get("blood_pressure_systolic"), data.get("blood_pressure_diastolic")
    if bp and s is not None and d is not None and (s, d) != bp:
        for f in ("blood_pressure_systolic", "blood_pressure_diastolic"):
            flags.setdefault(f, {"status": "uncertain",
                                 "reason": f"Text appears to say {bp[0]}/{bp[1]} but extraction read {s}/{d}. Please verify.",
                                 "reason_hi": f"विवरण में {bp[0]}/{bp[1]} लगता है, पर पढ़ा गया {s}/{d}। कृपया जाँचें।"})
    pm = N.find_pregnancy_month(raw_text)
    if pm is not None and data.get("pregnancy_month") is not None and pm != data["pregnancy_month"]:
        flags.setdefault("pregnancy_month", {"status": "uncertain",
                                             "reason": f"Text appears to say month {pm} but extraction read {data['pregnancy_month']}.",
                                             "reason_hi": f"विवरण में महीना {pm} लगता है, पर पढ़ा गया {data['pregnancy_month']}। कृपया जाँचें।"})

    # 4. worker's resolutions
    corrected_set = set(corrected or [])
    for key in list(flags):
        st = flags[key]["status"]
        base = key.split(":")[0]
        value_now = data.get(key) if ":" not in key else None
        if key in confirmed and (":" in key or confirmed[key] == value_now):
            flags[key] = {**flags[key], "status": "confirmed_as_reported"}
        elif st == "uncertain" and (key in corrected_set or (base == "symptom" and "symptoms" in corrected_set)):
            del flags[key]
    return flags


def compute_missing(data: dict, beneficiary_resolved: bool) -> dict:
    vt = data.get("visit_type")
    mandatory, recommended = [], []
    if not beneficiary_resolved:
        mandatory.append("beneficiary")
    if not vt:
        mandatory.append("visit_type")
    for f in MANDATORY.get(vt, []):
        if f == "blood_pressure":
            if data.get("blood_pressure_systolic") is None or data.get("blood_pressure_diastolic") is None:
                mandatory.append("blood_pressure")
        elif data.get(f) in (None, ""):
            mandatory.append(f)
    for f in RECOMMENDED.get(vt, []):
        if data.get(f) is None:
            recommended.append(f)
    return {"mandatory": mandatory, "recommended": recommended}


def build_questions(data: dict, flags: dict, missing: dict, rounds_used: int) -> list[dict]:
    """At most two focused clarification questions per visit (across all rounds)."""
    limit = get_settings().max_clarification_rounds
    if rounds_used >= limit:
        return []
    qs: list[dict] = []
    # unresolved implausible values first
    for f, fl in flags.items():
        if fl["status"] == "needs_verification" and not f.startswith("symptom:"):
            group = "blood_pressure" if f.startswith("blood_pressure") else f
            if any(q["field"] == group for q in qs):
                continue
            qs.append({"field": group, "text_en": f"Please verify {group.replace('_', ' ')}: {fl['reason']}",
                       "text_hi": f"कृपया {FIELD_HI.get(group, group)} जाँचकर बताएं। {fl.get('reason_hi', '')}".strip()})
    for f in missing["mandatory"]:
        if f in QUESTION_TEXT and not any(q["field"] == f for q in qs):
            qs.append({"field": f, "text_en": QUESTION_TEXT[f][0], "text_hi": QUESTION_TEXT[f][1]})
    for f in missing["recommended"]:
        if f in QUESTION_TEXT and not any(q["field"] == f for q in qs):
            qs.append({"field": f, "text_en": QUESTION_TEXT[f][0], "text_hi": QUESTION_TEXT[f][1]})
    return qs[:2]


def analyze(data: dict, raw_text: str, corrected: list, confirmed: dict, beneficiary_resolved: bool,
            rounds_used: int) -> dict:
    flags = compute_flags(data, raw_text, corrected, confirmed)
    missing = compute_missing(data, beneficiary_resolved)
    questions = build_questions(data, flags, missing, rounds_used)
    risk = risk_engine.evaluate(data, flags)
    unresolved = [k for k, f in flags.items() if f["status"] == "needs_verification"]
    if not beneficiary_resolved:
        status = "draft"
    elif missing["mandatory"] or unresolved:
        status = "incomplete"
    else:
        status = "pending_confirmation"
    return {"flags": flags, "missing": missing, "questions": questions, "risk": risk,
            "unresolved": unresolved, "suggested_status": status}


def original_values_for(data: dict, flags: dict, existing: Optional[dict] = None) -> dict:
    """Preserve the originally reported value of any flagged numeric field."""
    out = dict(existing or {})
    for f, fl in flags.items():
        if f in data and f not in out and fl["status"] in ("needs_verification", "uncertain"):
            out[f] = data[f]
    return out
