"""Deepgram speech-to-text (Nova-3) and text-to-speech (Aura-2) via the REST API.

Only this module talks to Deepgram. The API key never leaves the backend. There are no
canned transcripts and no fallback providers: every failure is raised as a typed error.
"""
import logging
from dataclasses import dataclass
from typing import Optional

import httpx

from app.config import get_settings

log = logging.getLogger("bolta.deepgram")
BASE = "https://api.deepgram.com/v1"
MIN_AUDIO_BYTES = 1500  # anything smaller cannot contain usable speech


class DeepgramError(Exception):
    code = "deepgram_error"
    status = 502

    def __init__(self, message: str):
        super().__init__(message)
        self.message = message


class DeepgramConfigError(DeepgramError):
    code = "deepgram_not_configured"
    status = 503


class NoSpeechError(DeepgramError):
    code = "no_speech_detected"
    status = 422


@dataclass
class Transcript:
    text: str
    confidence: Optional[float]
    duration: Optional[float]
    model: str
    language: str


def _key() -> str:
    key = get_settings().deepgram_api_key
    if not key:
        raise DeepgramConfigError("DEEPGRAM_API_KEY is not configured on the server. Set it in the backend environment.")
    return key


def _fail(resp: httpx.Response, what: str) -> DeepgramError:
    detail = ""
    try:
        j = resp.json()
        detail = j.get("err_msg") or j.get("message") or ""
    except Exception:
        detail = resp.text[:200]
    log.error("Deepgram %s failed: %s %s", what, resp.status_code, detail)
    hint = " (check that DEEPGRAM_API_KEY is valid and has access to this model)" if resp.status_code in (401, 403) else ""
    return DeepgramError(f"Deepgram {what} failed ({resp.status_code}): {detail[:200]}{hint}")


def transcribe(audio: bytes, content_type: str) -> Transcript:
    s = get_settings()
    key = _key()
    if len(audio) < MIN_AUDIO_BYTES:
        raise NoSpeechError("The recording was too short. Please tap the microphone and speak again.")
    params = {"model": s.deepgram_stt_model, "language": s.deepgram_stt_language,
              "smart_format": "true", "punctuate": "true"}
    try:
        r = httpx.post(f"{BASE}/listen", params=params, content=audio, timeout=60,
                       headers={"Authorization": f"Token {key}", "Content-Type": content_type})
    except httpx.TimeoutException as exc:
        raise DeepgramError("Deepgram took too long to transcribe. Please try again.") from exc
    except httpx.HTTPError as exc:
        log.exception("Deepgram transcribe network error")
        raise DeepgramError(f"Could not reach Deepgram: {type(exc).__name__}") from exc
    if r.status_code != 200:
        raise _fail(r, "transcription")
    try:
        res = r.json()
        alt = res["results"]["channels"][0]["alternatives"][0]
        text = (alt.get("transcript") or "").strip()
        duration = res.get("metadata", {}).get("duration")
        conf = alt.get("confidence")
    except (KeyError, IndexError, ValueError) as exc:
        raise DeepgramError("Deepgram returned an unexpected response; nothing was transcribed.") from exc
    if not text:
        raise NoSpeechError("No speech was detected. Please speak clearly near the phone and try again.")
    return Transcript(text=text, confidence=conf, duration=duration, model=s.deepgram_stt_model,
                      language=s.deepgram_stt_language)


def synthesize(text: str) -> tuple[bytes, str]:
    """Return (mp3 bytes, content type). Voice/model comes from DEEPGRAM_TTS_MODEL."""
    s = get_settings()
    key = _key()
    try:
        r = httpx.post(f"{BASE}/speak", params={"model": s.deepgram_tts_model, "encoding": "mp3"},
                       json={"text": text}, timeout=30, headers={"Authorization": f"Token {key}"})
    except httpx.TimeoutException as exc:
        raise DeepgramError("Deepgram took too long to generate speech. Please try again.") from exc
    except httpx.HTTPError as exc:
        log.exception("Deepgram speak network error")
        raise DeepgramError(f"Could not reach Deepgram: {type(exc).__name__}") from exc
    if r.status_code != 200:
        raise _fail(r, "speech synthesis")
    if not r.content:
        raise DeepgramError("Deepgram returned empty audio.")
    return r.content, r.headers.get("content-type", "audio/mpeg")
