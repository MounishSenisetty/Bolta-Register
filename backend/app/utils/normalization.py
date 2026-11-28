"""Deterministic text normalisation helpers.

These helpers NEVER invent values. They are used to (a) make the text easier for the
extraction model to read (Devanagari digits -> ASCII) and (b) independently cross-check
what the model reported, so disagreements can be surfaced as "uncertain" to the worker.
"""
import re
from typing import Optional

_DEVANAGARI_DIGITS = str.maketrans("०१२३४५६७८९", "0123456789")

# Hindi / Hinglish ordinal & cardinal words for months 1-10 (Roman and Devanagari spellings)
_MONTH_WORDS = {
    1: ["pehla", "pahla", "pehle", "ek", "पहला", "पहले", "एक"],
    2: ["dusra", "doosra", "dusre", "do", "दूसरा", "दूसरे", "दो"],
    3: ["teesra", "tisra", "teesre", "teen", "तीसरा", "तीसरे", "तीन"],
    4: ["chautha", "chotha", "chauthe", "char", "chaar", "चौथा", "चौथे", "चार"],
    5: ["paanchva", "panchva", "paanchwa", "panchwa", "paanch", "panch", "पांचवा", "पाँचवा", "पांचवां", "पाँचवाँ", "पांच", "पाँच"],
    6: ["chhatha", "chhata", "chhatva", "chhatwa", "chhah", "chhe", "chha", "छठा", "छठवां", "छठा", "छह", "छः", "छे"],
    7: ["saatva", "saatvan", "satvan", "saatwan", "saatwa", "satva", "saat", "sat", "सातवां", "सातवाँ", "सातवा", "सात"],
    8: ["aathva", "athva", "aathwan", "aathvan", "athvan", "aath", "ath", "आठवां", "आठवाँ", "आठवा", "आठ"],
    9: ["nauva", "nauvan", "nawan", "nauwan", "nau", "नौवां", "नौवाँ", "नवां", "नौ"],
    10: ["dasva", "daswan", "dasvan", "das", "दसवां", "दसवाँ", "दस"],
}
_MONTH_UNITS = r"(?:mahina|mahine|mahinay|maheena|mahin|month|months|महीना|महीने|माह|मास)"


def to_ascii_digits(text: str) -> str:
    return (text or "").translate(_DEVANAGARI_DIGITS)


def clean_text(text: str) -> str:
    return re.sub(r"\s+", " ", to_ascii_digits(text or "")).strip()


_BP_SEP = r"(?:/|\\|by|bye|bai|baay|बाय|ऊपर|upar|over|-)"
_BP_RE = re.compile(rf"(?<!\d)(\d{{2,3}})\s*{_BP_SEP}\s*(\d{{2,3}})(?!\d)", re.IGNORECASE)


def find_blood_pressure(text: str) -> Optional[tuple[int, int]]:
    """Return (systolic, diastolic) if text explicitly contains a 'NNN by NNN' style reading."""
    t = clean_text(text)
    # Prefer a match near a BP keyword
    kw = re.search(r"(?:\bbp\b|blood\s*pressure|ब्लड\s*प्रेशर|बीपी|रक्तचाप)", t, re.IGNORECASE)
    matches = list(_BP_RE.finditer(t))
    if not matches:
        return None
    if kw:
        matches.sort(key=lambda m: abs(m.start() - kw.end()))
    m = matches[0]
    return int(m.group(1)), int(m.group(2))


def find_pregnancy_month(text: str) -> Optional[int]:
    """Return the month of pregnancy if text explicitly states '<ordinal> mahina' / '7th month'."""
    t = clean_text(text).lower()
    m = re.search(rf"(?<!\d)(\d{{1,2}})\s*(?:st|nd|rd|th|वां|वाँ|va|wa)?\s*{_MONTH_UNITS}", t)
    if m:
        n = int(m.group(1))
        return n
    for n, words in _MONTH_WORDS.items():
        for w in sorted(words, key=len, reverse=True):
            if re.search(rf"(?<![\wऀ-ॿ]){re.escape(w)}\s*{_MONTH_UNITS}", t):
                return n
    return None


_HONORIFICS = {"devi", "kumari", "bai", "ben", "bibi", "smt", "mrs", "mr", "shri", "shree"}


def normalize_name(name: str) -> str:
    t = re.sub(r"[^\wऀ-ॿ\s]", " ", (name or "").lower())
    return re.sub(r"\s+", " ", t).strip()


def name_tokens(name: str, drop_honorifics: bool = False) -> set[str]:
    toks = set(normalize_name(name).split())
    if drop_honorifics:
        toks = {t for t in toks if t not in _HONORIFICS} or toks
    return toks
