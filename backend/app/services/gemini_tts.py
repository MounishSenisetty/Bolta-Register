"""Hindi text-to-speech via Gemini TTS (REST). Deepgram has no Hindi voice, so Hindi read-aloud uses this.

Speech only: this module reads out text that the application already wrote (fixed templates and the
deterministic risk-engine wording). Gemini is never asked to write, translate, judge or change clinical content.
No fallback: any failure is raised as an error and surfaced to the user.
"""
import base64
import io
import logging
import re
import wave
from difflib import SequenceMatcher

import httpx

from app.config import get_settings
from app.services import deepgram_service as dg
from app.services.gemini_service import GeminiConfigError, GeminiError, GeminiRequestError

log = logging.getLogger("bolta.gemini_tts")
URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"


def _pcm_to_wav(pcm: bytes, rate: int = 24000) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(pcm)
    return buf.getvalue()


def _synthesize_once(text: str) -> tuple[bytes, str]:
    s = get_settings()
    if not s.gemini_api_key:
        raise GeminiConfigError("GEMINI_API_KEY is not configured on the server. Set it in the backend environment.")
    body = {
        "contents": [{"parts": [{"text": text}]}],
        "generationConfig": {
            "responseModalities": ["AUDIO"],
            "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": s.gemini_tts_voice}}},
        },
    }
    try:
        r = httpx.post(URL.format(model=s.gemini_tts_model), json=body, timeout=90,
                       headers={"x-goog-api-key": s.gemini_api_key})
    except httpx.TimeoutException as exc:
        raise GeminiRequestError("Hindi speech generation took too long. Please try again.") from exc
    except httpx.HTTPError as exc:
        log.exception("Gemini TTS network error")
        raise GeminiRequestError(f"Could not reach Gemini for speech: {type(exc).__name__}") from exc
    if r.status_code != 200:
        msg = ""
        try:
            msg = r.json()["error"]["message"]
        except Exception:
            msg = r.text[:200]
        log.error("Gemini TTS failed: %s %s", r.status_code, msg)
        raise GeminiRequestError(f"Gemini speech request failed ({r.status_code}): {msg[:200]}")
    try:
        part = r.json()["candidates"][0]["content"]["parts"][0]["inlineData"]
        raw = base64.b64decode(part["data"])
        mime = part.get("mimeType", "audio/wav")
    except (KeyError, IndexError, ValueError, TypeError) as exc:
        raise GeminiError("Gemini returned no audio; nothing can be played.") from exc
    if not raw:
        raise GeminiError("Gemini returned empty audio.")
    if "wav" in mime:
        return raw, "audio/wav"
    if "L16" in mime or "pcm" in mime.lower():  # raw 16-bit PCM @ 24 kHz
        return _pcm_to_wav(raw), "audio/wav"
    return raw, mime


# ---------------------------------------------------------------------------------------------
# Read-back verification. Generative speech models can occasionally ignore or alter the text they
# are given. A spoken danger warning that differs from the on-screen text would be unsafe, so every
# Hindi clip is transcribed by Deepgram and compared with the intended text before it is returned.
# ---------------------------------------------------------------------------------------------
MIN_SIMILARITY = 0.6
MAX_ATTEMPTS = 2
_DEVANAGARI = re.compile(r"[\u0900-\u097F]")


def _deva(s: str) -> str:
    return "".join(_DEVANAGARI.findall(re.sub(r"[\u0964\u0965]", " ", s)))


def _similarity(intended: str, heard: str) -> float:
    a, b = _deva(intended), _deva(heard)
    if not a:
        return 1.0
    return SequenceMatcher(None, a, b).ratio()


class TtsUnverifiedError(GeminiError):
    code = "tts_unverified"
    status = 502


def synthesize(text: str) -> tuple[bytes, str]:
    """Hindi speech with read-back check. Skips the check only for very short text or if Deepgram is not configured."""
    can_check = bool(get_settings().deepgram_api_key) and len(_deva(text)) >= 8
    for attempt in range(1, MAX_ATTEMPTS + 1):
        audio, ctype = _synthesize_once(text)
        if not can_check:
            return audio, ctype
        try:
            heard = dg.transcribe(audio, ctype).text
        except dg.DeepgramError as exc:
            log.warning("TTS verification attempt %d: transcription failed: %s", attempt, exc.message)
            continue
        sim = _similarity(text, heard)
        log.info("TTS verification attempt %d: similarity %.2f", attempt, sim)
        if sim >= MIN_SIMILARITY:
            return audio, ctype
        log.error("TTS read-back mismatch (similarity %.2f). intended=%r heard=%r", sim, text[:80], heard[:80])
    raise TtsUnverifiedError(
        "The spoken Hindi could not be verified against the text, so it was not played. Please read the text on the screen."
    )
