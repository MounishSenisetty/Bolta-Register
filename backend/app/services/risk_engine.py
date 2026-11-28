"""Deterministic danger-sign rules. NO LLM is involved in any decision or in the wording below.

PROTOTYPE RULES - must be clinically validated before any real-world use.
This is decision support for escalation, not a diagnostic system.
All Hindi text here is fixed, human-written wording (not machine-translated at run time).

Safety semantics
* A missing value is never treated as normal: it is listed under `not_assessed`.
* An uncertain / unverified value that would trigger a rule yields a PROVISIONAL finding
  (`basis_confirmed = False`); it never silently becomes confirmed.
* Symptoms explicitly negated never trigger; symptoms simply not mentioned are "not assessed".
"""
import os
from typing import Optional

# ---- configurable thresholds (env overridable) --------------------------------------
BP_SYSTOLIC_MIN = float(os.getenv("RISK_BP_SYSTOLIC", "140"))
BP_DIASTOLIC_MIN = float(os.getenv("RISK_BP_DIASTOLIC", "90"))
HB_SEVERE_BELOW = float(os.getenv("RISK_HB_SEVERE_BELOW", "7"))

DISCLAIMER = (
    "Prototype decision-support only - NOT a diagnosis. Rules are configurable and must be "
    "clinically validated. Follow national ANC/PNC guidelines and consult the ANM/MO."
)
DISCLAIMER_HI = (
    "यह केवल सहायक सुविधा है, बीमारी की पहचान (डायग्नोसिस) नहीं। नियम बदले जा सकते हैं और उपयोग से पहले "
    "डॉक्टरी जाँच ज़रूरी है। राष्ट्रीय दिशानिर्देश मानें और ए.एन.एम. से सलाह लें।"
)

_GUIDE_GENERIC = (
    "Inform the ANM immediately and arrange referral to the nearest PHC/CHC as per protocol. "
    "Do not delay for confirmation if the woman/child looks unwell."
)
_GUIDE_GENERIC_HI = (
    "तुरंत ए.एन.एम. को सूचित करें और नियम के अनुसार नज़दीकी पी.एच.सी. या सी.एच.सी. में रेफ़र करें। "
    "अगर महिला या बच्चा बीमार दिखे तो पुष्टि का इंतज़ार न करें।"
)

# Symptom-triggered rules: rule_id -> (label, label_hi, triggers, guidance, guidance_hi)
SYMPTOM_RULES = {
    "swelling_face_hands": (
        "Swelling of face or hands", "चेहरे या हाथों में सूजन",
        {"swelling_face", "swelling_hands"},
        "Swelling of face/hands can be a warning sign in pregnancy. " + _GUIDE_GENERIC,
        "चेहरे या हाथों में सूजन गर्भावस्था में खतरे का संकेत हो सकती है। " + _GUIDE_GENERIC_HI,
    ),
    "bleeding": (
        "Bleeding during pregnancy", "गर्भावस्था में रक्तस्राव",
        {"bleeding"},
        "Bleeding is an emergency danger sign. Refer urgently to a facility. " + _GUIDE_GENERIC,
        "रक्तस्राव आपात स्थिति का संकेत है। तुरंत अस्पताल रेफ़र करें। " + _GUIDE_GENERIC_HI,
    ),
    "severe_headache": (
        "Severe headache or blurred vision", "तेज़ सिरदर्द या धुंधला दिखना",
        {"severe_headache", "blurred_vision"},
        "Severe headache/blurred vision with high BP can be serious. " + _GUIDE_GENERIC,
        "तेज़ सिरदर्द या धुंधला दिखना, ख़ासकर उच्च रक्तचाप के साथ, गंभीर हो सकता है। " + _GUIDE_GENERIC_HI,
    ),
    "convulsions": (
        "Convulsions (fits)", "दौरे / झटके",
        {"convulsions"},
        "Fits are an emergency. Arrange immediate transport to a facility with emergency care. " + _GUIDE_GENERIC,
        "दौरे आपात स्थिति हैं। तुरंत आपातकालीन सुविधा वाले अस्पताल पहुँचाने की व्यवस्था करें। " + _GUIDE_GENERIC_HI,
    ),
    "newborn_danger_signs": (
        "Newborn danger sign (not feeding / fever / fast breathing)", "नवजात में खतरे के लक्षण",
        {"newborn_not_feeding", "newborn_fever", "newborn_fast_breathing"},
        "Newborn danger signs need urgent assessment. " + _GUIDE_GENERIC,
        "नवजात में खतरे के लक्षणों की तुरंत जाँच ज़रूरी है। " + _GUIDE_GENERIC_HI,
    ),
}


def _flag_status(flags: dict, *keys: str) -> Optional[str]:
    """Worst unresolved flag among keys: needs_verification > uncertain > None.
    A value the worker explicitly 'confirmed as reported' no longer counts as unresolved."""
    worst = None
    for k in keys:
        f = flags.get(k)
        if not f:
            continue
        st = f.get("status")
        if st == "confirmed_as_reported":
            continue
        if st == "needs_verification":
            return "needs_verification"
        if st == "uncertain":
            worst = "uncertain"
    return worst


def evaluate(data: dict, flags: dict) -> dict:
    """Evaluate extracted observations against the deterministic rules.

    Returns {"level", "findings": [...], "not_assessed": [...], "disclaimer", "disclaimer_hi"}.
    level: "high" if any rule triggered (confirmed or provisional), else "none_detected"
    (meaning "no danger sign detected in the REPORTED data", never "normal").
    """
    findings: list[dict] = []
    not_assessed: list[str] = []

    # --- High blood pressure -------------------------------------------------------
    sys_, dia = data.get("blood_pressure_systolic"), data.get("blood_pressure_diastolic")
    if sys_ is None and dia is None:
        not_assessed.append("blood_pressure")
    else:
        hit = (sys_ is not None and sys_ >= BP_SYSTOLIC_MIN) or (dia is not None and dia >= BP_DIASTOLIC_MIN)
        if hit:
            fl = _flag_status(flags, "blood_pressure_systolic", "blood_pressure_diastolic")
            findings.append({
                "rule_id": "high_blood_pressure",
                "label": "High blood pressure",
                "label_hi": "उच्च रक्तचाप",
                "rule": f"Systolic >= {BP_SYSTOLIC_MIN:g} OR diastolic >= {BP_DIASTOLIC_MIN:g}",
                "rule_hi": f"ऊपर का >= {BP_SYSTOLIC_MIN:g} या नीचे का >= {BP_DIASTOLIC_MIN:g}",
                "evidence": {"blood_pressure_systolic": sys_, "blood_pressure_diastolic": dia},
                "basis_confirmed": fl is None,
                "unresolved": fl,
                "guidance": "BP at/above threshold. " + _GUIDE_GENERIC,
                "guidance_hi": "रक्तचाप तय सीमा या उससे ऊपर है। " + _GUIDE_GENERIC_HI,
            })
        if (sys_ is None) != (dia is None):
            not_assessed.append("blood_pressure (only one value given)")

    # --- Severe anaemia ------------------------------------------------------------
    hb = data.get("hemoglobin")
    if hb is None:
        not_assessed.append("hemoglobin")
    elif hb < HB_SEVERE_BELOW:
        fl = _flag_status(flags, "hemoglobin")
        findings.append({
            "rule_id": "severe_anemia",
            "label": "Severe anemia",
            "label_hi": "गंभीर खून की कमी",
            "rule": f"Hemoglobin < {HB_SEVERE_BELOW:g} g/dL",
            "rule_hi": f"हीमोग्लोबिन < {HB_SEVERE_BELOW:g} g/dL",
            "evidence": {"hemoglobin": hb},
            "basis_confirmed": fl is None,
            "unresolved": fl,
            "guidance": "Low hemoglobin. " + _GUIDE_GENERIC,
            "guidance_hi": "हीमोग्लोबिन बहुत कम है। " + _GUIDE_GENERIC_HI,
        })

    # --- Symptom rules -------------------------------------------------------------
    reported = list(data.get("symptoms") or [])
    for rule_id, (label, label_hi, triggers, guidance, guidance_hi) in SYMPTOM_RULES.items():
        hits = [s for s in reported if s in triggers]
        if not hits:
            continue
        fl = _flag_status(flags, "symptoms", *[f"symptom:{h}" for h in hits])
        findings.append({
            "rule_id": rule_id,
            "label": label,
            "label_hi": label_hi,
            "rule": "Reported symptom: " + " / ".join(sorted(triggers)),
            "rule_hi": "बताया गया लक्षण",
            "evidence": {"symptoms": hits},
            "basis_confirmed": fl is None,
            "unresolved": fl,
            "guidance": guidance,
            "guidance_hi": guidance_hi,
        })

    if not reported and not (data.get("negated_symptoms") or []):
        not_assessed.append("danger_symptoms (none stated)")

    return {
        "level": "high" if findings else "none_detected",
        "findings": findings,
        "not_assessed": not_assessed,
        "disclaimer": DISCLAIMER,
        "disclaimer_hi": DISCLAIMER_HI,
    }
