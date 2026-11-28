from app.services.extraction_service import analyze
from app.services.risk_engine import evaluate


def base(**kw):
    d = dict(beneficiary_name="X", visit_subject=None, child_name=None, visit_type="ANC", pregnancy_month=None,
             blood_pressure_systolic=None, blood_pressure_diastolic=None, hemoglobin=None, weight_kg=None,
             symptoms=[], other_symptoms=[], negated_symptoms=[], ifa_supplementation=None, vaccine_name=None,
             uncertain_fields=[])
    d.update(kw)
    return d


def ids(r):
    return {f["rule_id"] for f in r["findings"]}


def test_high_bp_systolic_and_diastolic_boundaries():
    assert "high_blood_pressure" in ids(evaluate(base(blood_pressure_systolic=140, blood_pressure_diastolic=80), {}))
    assert "high_blood_pressure" in ids(evaluate(base(blood_pressure_systolic=120, blood_pressure_diastolic=90), {}))
    assert not ids(evaluate(base(blood_pressure_systolic=139, blood_pressure_diastolic=89), {}))


def test_severe_anemia_boundary():
    assert "severe_anemia" in ids(evaluate(base(hemoglobin=6.9), {}))
    assert not ids(evaluate(base(hemoglobin=7.0), {}))


def test_missing_values_are_not_normal():
    r = evaluate(base(), {})
    assert r["level"] == "none_detected" and not r["findings"]
    assert "blood_pressure" in r["not_assessed"] and "hemoglobin" in r["not_assessed"]


def test_swelling_only_face_or_hands_trigger():
    assert "swelling_face_hands" in ids(evaluate(base(symptoms=["swelling_hands"]), {}))
    assert not ids(evaluate(base(symptoms=["swelling_feet"]), {}))


def test_symptom_rules():
    for sym, rule in [("bleeding", "bleeding"), ("severe_headache", "severe_headache"),
                      ("blurred_vision", "severe_headache"), ("convulsions", "convulsions"),
                      ("newborn_fever", "newborn_danger_signs"), ("newborn_not_feeding", "newborn_danger_signs"),
                      ("newborn_fast_breathing", "newborn_danger_signs")]:
        assert rule in ids(evaluate(base(symptoms=[sym]), {})), sym


def test_negated_symptom_does_not_trigger():
    assert not ids(evaluate(base(negated_symptoms=["bleeding"]), {}))


def test_uncertain_value_is_provisional_not_confirmed():
    d = base(symptoms=["bleeding"], uncertain_fields=["bleeding"])
    a = analyze(d, "bleeding", [], {}, True, 0)
    f = a["risk"]["findings"][0]
    assert f["basis_confirmed"] is False


def test_implausible_bp_flagged_and_preserved_and_provisional():
    d = base(blood_pressure_systolic=510, blood_pressure_diastolic=100)
    a = analyze(d, "BP 510 by 100", [], {}, True, 0)
    assert a["flags"]["blood_pressure_systolic"]["status"] == "needs_verification"
    assert d["blood_pressure_systolic"] == 510  # not silently changed
    assert a["unresolved"] and a["risk"]["findings"][0]["basis_confirmed"] is False
    assert a["suggested_status"] == "incomplete"


def test_confirm_as_reported_resolves_flag():
    d = base(blood_pressure_systolic=510, blood_pressure_diastolic=100)
    conf = {"blood_pressure_systolic": 510, "blood_pressure_diastolic": 100}
    a = analyze(d, "BP 510 by 100", [], conf, True, 0)
    assert not a["unresolved"]


def test_anc_example_questions_max_two_and_hb_missing():
    d = base(pregnancy_month=7, blood_pressure_systolic=150, blood_pressure_diastolic=100,
             symptoms=["swelling_feet"], ifa_supplementation=True)
    a = analyze(d, "Sunita Devi ke ghar gayi, saatvan mahina, BP 150 by 100", [], {}, True, 0)
    assert "hemoglobin" in a["missing"]["recommended"]
    assert len(a["questions"]) <= 2
    assert "high_blood_pressure" in ids(a["risk"])
    assert a["suggested_status"] == "pending_confirmation"


def test_immunization_asks_vaccine_and_never_invents():
    d = base(visit_type="IMMUNIZATION", visit_subject="child")
    a = analyze(d, "Rekha ke bachche ko teeka lagaya", [], {}, True, 0)
    assert "vaccine_name" in a["missing"]["mandatory"]
    assert a["questions"][0]["field"] == "vaccine_name"
    assert d["vaccine_name"] is None


def test_no_questions_after_two_rounds():
    d = base(visit_type="IMMUNIZATION")
    assert analyze(d, "x", [], {}, True, 2)["questions"] == []
