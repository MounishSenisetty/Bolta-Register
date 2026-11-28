from app.services import gemini_tts
from app.services.risk_engine import SYMPTOM_RULES, evaluate
from app.utils.validation import range_flags


def _data(**kw):
    d = dict(blood_pressure_systolic=None, blood_pressure_diastolic=None, hemoglobin=None, symptoms=[],
             negated_symptoms=[])
    d.update(kw)
    return d


def test_every_rule_has_hindi_label_rule_and_guidance():
    d = _data(blood_pressure_systolic=150, blood_pressure_diastolic=100, hemoglobin=6.0,
              symptoms=["swelling_hands", "bleeding", "severe_headache", "convulsions", "newborn_fever"])
    r = evaluate(d, {})
    assert len(r["findings"]) == 2 + len(SYMPTOM_RULES)
    for f in r["findings"]:
        for key in ("label_hi", "rule_hi", "guidance_hi"):
            assert f[key] and any("ऀ" <= ch <= "ॿ" for ch in f[key]), (f["rule_id"], key)
        assert f["guidance"] and f["label"]  # English still present
    assert any("ऀ" <= ch <= "ॿ" for ch in r["disclaimer_hi"])


def test_implausible_value_has_hindi_reason():
    f = range_flags({"blood_pressure_systolic": 510, "blood_pressure_diastolic": 100})
    assert "510" in f["blood_pressure_systolic"]["reason_hi"]


def test_tts_readback_similarity_accepts_correct_and_rejects_wrong_audio():
    intended = "चेतावनी। सुनीता देवी का ब्लड प्रेशर एक सौ पचास बटा सौ है। कृपया तुरंत ए एन एम को सूचित करें।"
    heard_ok = "चेतावनी, सुनीता देवी का blood pressure एक सौ पचास बटा सौ है. कृपया तुरंत ANM को सूचित करें."
    heard_wrong = "Buster's favorite time of day is when the sun is starting to set."
    heard_other_hindi = "सातवां महीना है पैरों में सूजन है"
    assert gemini_tts._similarity(intended, heard_ok) >= gemini_tts.MIN_SIMILARITY
    assert gemini_tts._similarity(intended, heard_wrong) < gemini_tts.MIN_SIMILARITY
    assert gemini_tts._similarity(intended, heard_other_hindi) < gemini_tts.MIN_SIMILARITY
