from app.utils.normalization import find_blood_pressure, find_pregnancy_month, to_ascii_digits
from app.utils.validation import range_flags


def test_devanagari_digits():
    assert to_ascii_digits("१५० बाय १००") == "150 बाय 100"


def test_bp_patterns():
    assert find_blood_pressure("BP 150 by 100 hai") == (150, 100)
    assert find_blood_pressure("bp 140/90") == (140, 90)
    assert find_blood_pressure("बीपी १५० बाय १००") == (150, 100)
    assert find_blood_pressure("koi bp nahi liya") is None


def test_pregnancy_month_words():
    assert find_pregnancy_month("saatvan mahina hai") == 7
    assert find_pregnancy_month("सातवां महीना") == 7
    assert find_pregnancy_month("5th month") == 5
    assert find_pregnancy_month("paanch mahine") == 5
    assert find_pregnancy_month("kuch nahi") is None


def test_range_flags():
    f = range_flags({"blood_pressure_systolic": 510, "blood_pressure_diastolic": 100})
    assert f["blood_pressure_systolic"]["status"] == "needs_verification"
    assert not range_flags({"blood_pressure_systolic": 150, "blood_pressure_diastolic": 100, "hemoglobin": 9.5})
