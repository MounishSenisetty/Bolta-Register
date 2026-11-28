"""Plausibility validation. Out-of-range values are FLAGGED, never silently corrected."""
from typing import Optional

# Plausible measurement ranges (prototype values; configurable here)
RANGES = {
    "blood_pressure_systolic": (60, 260),
    "blood_pressure_diastolic": (30, 160),
    "hemoglobin": (2.0, 20.0),
    "pregnancy_month": (1, 10),
    "weight_kg": (0.5, 200.0),
}


def range_flags(data: dict) -> dict[str, dict]:
    """Return {field: {"status": "needs_verification", "reason": str}} for implausible values."""
    flags: dict[str, dict] = {}
    for field, (lo, hi) in RANGES.items():
        v = data.get(field)
        if v is None:
            continue
        if not (lo <= v <= hi):
            flags[field] = {
                "status": "needs_verification",
                "reason": f"Reported value {v} is outside the plausible range {lo}-{hi}. Please verify the measurement.",
                "reason_hi": f"बताया गया मान {v} सामान्य सीमा {lo}-{hi} से बाहर है। कृपया माप दोबारा जाँचें।",
            }
    s, d = data.get("blood_pressure_systolic"), data.get("blood_pressure_diastolic")
    if s is not None and d is not None and s <= d:
        for f in ("blood_pressure_systolic", "blood_pressure_diastolic"):
            flags.setdefault(
                f,
                {"status": "needs_verification",
                 "reason": f"Systolic ({s}) should be higher than diastolic ({d}). Please verify the reading.",
                 "reason_hi": f"ऊपर का ({s}) नीचे के ({d}) से ज़्यादा होना चाहिए। कृपया रीडिंग जाँचें।"},
            )
    return flags


def bp_pair_incomplete(data: dict) -> Optional[str]:
    s, d = data.get("blood_pressure_systolic"), data.get("blood_pressure_diastolic")
    if (s is None) != (d is None):
        return "Only one of the two blood pressure numbers was given."
    return None
