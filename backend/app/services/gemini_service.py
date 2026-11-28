"""Gemini integration: natural-language understanding + structured extraction ONLY.

No fallback provider, no canned results. Every failure is raised as a typed error and
surfaced to the caller; nothing is saved from a failed call.
"""
import logging

from pydantic import ValidationError

from app.config import get_settings
from app.schemas import ExtractedVisit
from app.utils.normalization import clean_text

log = logging.getLogger("bolta.gemini")


class GeminiError(Exception):
    """Base class. `code` and `status` map directly to the API error response."""
    code = "gemini_error"
    status = 502

    def __init__(self, message: str):
        super().__init__(message)
        self.message = message


class GeminiConfigError(GeminiError):
    code = "gemini_not_configured"
    status = 503


class GeminiRequestError(GeminiError):
    code = "gemini_error"
    status = 502


class GeminiInvalidOutput(GeminiError):
    code = "invalid_extraction"
    status = 502


SYSTEM_INSTRUCTION = """You extract structured data from short descriptions of household health visits written by an ASHA worker in rural India.
The text may be Hindi (Devanagari), Hindi in Roman script, Hinglish, English, or a mix of them, including medical terms.

YOUR ONLY JOB is information extraction. Hard rules:
1. Extract ONLY what is explicitly stated. NEVER invent, infer, or assume a value. If something is not stated, use null (or an empty list).
2. Missing is not normal: do NOT assume an unmentioned symptom is absent. Put a symptom in `negated_symptoms` ONLY if the text explicitly says it is absent (e.g. "bleeding nahi hai", "sujan nahi").
3. You must NOT diagnose, assess clinical risk, or decide if referral is needed. Do not output any risk judgement.
4. If a value is ambiguous, unclear, or you are not sure you read it correctly, still report your best literal reading but add the field name to `uncertain_fields`. Use the exact field name (e.g. "pregnancy_month", "blood_pressure_systolic") or "symptom:<enum value>" for a symptom.
5. Copy numeric readings exactly as stated, even if they look implausible (e.g. BP 510 by 100 -> systolic 510). Do not correct them.
6. Normalize: Hindi number words and ordinals to integers (saatvan/सातवां mahina = pregnancy_month 7; "paanch mahine" in pregnancy context = 5). "BP 150 by 100", "150/100", "१५० बाय १००" = systolic 150, diastolic 100. Hemoglobin in g/dL (e.g. "Hb 9.5", "खून 8").
7. visit_type: "ANC" = antenatal check of a pregnant woman; "PNC" = postnatal check of a mother after delivery; "IMMUNIZATION" = vaccination of a child/woman (teeka, tika, टीका, vaccine); "NEWBORN" = newborn (first 28 days) check; "HOME_VISIT" = general household visit; "OTHER". If you cannot tell, null.
8. visit_subject: "child" if the visit is about a child/baby (bachcha, bachche, shishu, baby), "mother" if about the woman herself, else null.
9. beneficiary_name: the person (usually the woman) named in the text, written in Latin letters (transliterate Devanagari). If the text says "Rekha ke bachche ko teeka lagaya", beneficiary_name is "Rekha" (the mother), visit_subject is "child", child_name is null unless the child is named.
10. symptoms: use ONLY these enum values when the text clearly reports them: swelling_face (chehre par sujan), swelling_hands (haathon mein sujan), swelling_feet (pairon mein sujan), bleeding (khoon aa raha hai / bleeding), severe_headache (tez sir dard), blurred_vision (dhundhla dikhna), convulsions (daure / jhatke / fits), newborn_not_feeding (bachcha doodh nahi pi raha), newborn_fever (bachche ko bukhar), newborn_fast_breathing (tez saans). Anything else symptom-like goes in `other_symptoms` as short English phrases.
11. ifa_supplementation: true if iron-folic-acid tablets are stated as taken/given/being taken ("IFA le rahi hai"), false ONLY if explicitly stated not taking, otherwise null.
12. vaccine_name: only if a specific vaccine is named (BCG, OPV, Pentavalent, MR, Hep B, TT, etc.). The generic word "teeka"/"vaccine" alone => null. Never guess which vaccine.
13. The text may contain "Clarification Q:" / "Clarification A:" lines from a guided conversation. Treat each answer as the reply to the question just above it. If a question lists specific symptoms and the answer clearly says no/none, put exactly those listed symptoms in negated_symptoms. A bare "yes" that does not name a symptom adds nothing.
14. Output must be JSON matching the provided schema exactly, with every key present."""


def extract_visit(text: str) -> ExtractedVisit:
    """Call Gemini and return a Pydantic-validated ExtractedVisit, or raise GeminiError."""
    settings = get_settings()
    if not settings.gemini_api_key:
        raise GeminiConfigError("GEMINI_API_KEY is not configured on the server. Set it in the backend environment.")

    from google import genai  # imported lazily so config errors surface cleanly
    from google.genai import errors as genai_errors
    from google.genai import types

    prompt = f"Visit description:\n\"\"\"\n{clean_text(text)}\n\"\"\""
    try:
        client = genai.Client(api_key=settings.gemini_api_key)
        response = client.models.generate_content(
            model=settings.gemini_model,
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=SYSTEM_INSTRUCTION,
                response_mime_type="application/json",
                response_schema=ExtractedVisit,
                temperature=0,
            ),
        )
    except genai_errors.APIError as exc:
        log.error("Gemini API error: %s", exc)
        hint = " (check that GEMINI_API_KEY is valid)" if getattr(exc, "code", None) in (400, 401, 403) else ""
        raise GeminiRequestError(f"Gemini request failed: {getattr(exc, 'message', str(exc))[:300]}{hint}") from exc
    except Exception as exc:  # network / SDK failures - never swallowed, always surfaced
        log.exception("Gemini call failed")
        raise GeminiRequestError(f"Could not reach Gemini: {type(exc).__name__}: {str(exc)[:300]}") from exc

    raw = getattr(response, "text", None)
    if not raw:
        raise GeminiInvalidOutput("Gemini returned an empty response; nothing was saved.")
    try:
        return ExtractedVisit.model_validate_json(raw)
    except ValidationError as exc:
        log.error("Gemini returned invalid structure: %s", exc)
        raise GeminiInvalidOutput(
            "Gemini returned data that does not match the required schema; it was rejected and nothing was saved."
        ) from exc


BENEFICIARY_INSTRUCTION = """You extract a person's registration details from a short description spoken or typed by an ASHA worker in rural India (Hindi, Hinglish, English or mixed).
Rules: extract ONLY what is explicitly stated; never guess; unknown = null. Do not diagnose or judge anything.
- name: the person's name in Latin letters (transliterate Devanagari). For a child use the child's name if given.
- kind: "child" if the person is a baby/child (bachcha, shishu), "woman" if an adult woman, else null.
- age: years as an integer (women). age_months: months for a child. Convert Hindi number words (chhabbis = 26).
- husband_guardian_name: husband (pati) or guardian/father name in Latin letters.
- village: village (gaon) name in Latin letters.
- household_id: only if a household/parivar ID is stated explicitly (e.g. HH-101).
- contact_number: digits only, as stated (convert spoken digits); null if unclear.
- pregnancy_status: "pregnant" if stated pregnant (garbhwati), "postpartum" if recently delivered, "not_pregnant" if explicitly not pregnant, otherwise null.
The text may contain "Question:" / "Answer:" pairs from a guided conversation: treat each answer as the reply to the question above it (e.g. Question: how old is she? Answer: twenty six -> age 26).
Output JSON matching the schema, every key present."""


def extract_beneficiary(text: str):
    """Gemini -> validated ExtractedBeneficiary, or a GeminiError. Nothing is saved here."""
    from app.schemas import ExtractedBeneficiary

    settings = get_settings()
    if not settings.gemini_api_key:
        raise GeminiConfigError("GEMINI_API_KEY is not configured on the server. Set it in the backend environment.")
    from google import genai
    from google.genai import errors as genai_errors
    from google.genai import types

    prompt = f"Description:\n\"\"\"\n{clean_text(text)}\n\"\"\""
    try:
        client = genai.Client(api_key=settings.gemini_api_key)
        response = client.models.generate_content(
            model=settings.gemini_model, contents=prompt,
            config=types.GenerateContentConfig(system_instruction=BENEFICIARY_INSTRUCTION,
                                               response_mime_type="application/json",
                                               response_schema=ExtractedBeneficiary, temperature=0))
    except genai_errors.APIError as exc:
        log.error("Gemini API error: %s", exc)
        raise GeminiRequestError(f"Gemini request failed: {getattr(exc, 'message', str(exc))[:300]}") from exc
    except Exception as exc:
        log.exception("Gemini call failed")
        raise GeminiRequestError(f"Could not reach Gemini: {type(exc).__name__}: {str(exc)[:300]}") from exc
    raw = getattr(response, "text", None)
    if not raw:
        raise GeminiInvalidOutput("Gemini returned an empty response; nothing was filled in.")
    try:
        return ExtractedBeneficiary.model_validate_json(raw)
    except ValidationError as exc:
        raise GeminiInvalidOutput("Gemini returned data that does not match the required schema; it was rejected.") from exc


INTENT_INSTRUCTION = """You classify ONE short spoken reply from an ASHA worker (Hindi, Hinglish or English) during a guided conversation.
You are given the question that was asked (may be empty) and what kind of reply it expects. Output only the intent:
- "yes": agreement / confirmation (haan, ji, theek hai, sahi hai, correct).
- "no": disagreement / denial (nahi, galat).
- "skip": the worker does not know / did not measure / wants to skip (pata nahi, nahi liya, chhodo, skip).
- "repeat": asks to hear the question again.
- "stop": wants to stop the conversation.
- "answer": gives information (a value, a name, a description).
- "unclear": noise or cannot tell.
Language understanding only. Never judge anything medical."""


def classify_intent(text: str, expect: str, question):
    """Gemini -> validated IntentResult. Used only when simple word matching on the client cannot decide."""
    from app.schemas import IntentResult

    settings = get_settings()
    if not settings.gemini_api_key:
        raise GeminiConfigError("GEMINI_API_KEY is not configured on the server. Set it in the backend environment.")
    from google import genai
    from google.genai import errors as genai_errors
    from google.genai import types

    prompt = f"Expected reply type: {expect}\nQuestion asked: {question or '(none)'}\nWorker said: {clean_text(text)}"
    try:
        client = genai.Client(api_key=settings.gemini_api_key)
        response = client.models.generate_content(
            model=settings.gemini_model, contents=prompt,
            config=types.GenerateContentConfig(system_instruction=INTENT_INSTRUCTION, response_mime_type="application/json",
                                               response_schema=IntentResult, temperature=0))
    except genai_errors.APIError as exc:
        raise GeminiRequestError(f"Gemini request failed: {getattr(exc, 'message', str(exc))[:300]}") from exc
    except Exception as exc:
        log.exception("Gemini intent call failed")
        raise GeminiRequestError(f"Could not reach Gemini: {type(exc).__name__}: {str(exc)[:300]}") from exc
    raw = getattr(response, "text", None)
    if not raw:
        raise GeminiInvalidOutput("Gemini returned an empty response.")
    try:
        return IntentResult.model_validate_json(raw)
    except ValidationError as exc:
        raise GeminiInvalidOutput("Gemini returned data that does not match the required schema; it was rejected.") from exc
