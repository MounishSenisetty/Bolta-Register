import hashlib
import os
from collections import OrderedDict
from pathlib import Path

from fastapi import APIRouter, Request, Response
from starlette.concurrency import run_in_threadpool

from app.config import get_settings
from app.errors import ApiError
from app.schemas import SpeakRequest
from app.services import deepgram_service as dg
from app.services import gemini_tts

router = APIRouter(prefix="/voice", tags=["voice"])

# Speech cache. Fixed assistant prompts repeat constantly, so after the first (verified) generation they are instant
# and cost no further Gemini/Deepgram calls. Memory + a small on-disk cache; the key is (language, voice model, exact text).
_CACHE_DIR = Path(os.getenv("TTS_CACHE_DIR", "/tmp/bolta_tts"))
_mem: "OrderedDict[str, tuple[bytes, str]]" = OrderedDict()
_MEM_MAX = 200


def _key(language: str, text: str) -> str:
    s = get_settings()
    model = s.gemini_tts_model + s.gemini_tts_voice if language == "hi" else s.deepgram_tts_model
    return hashlib.sha256(f"{language}|{model}|{text}".encode("utf-8")).hexdigest()


def _cache_get(k: str):
    if k in _mem:
        _mem.move_to_end(k)
        return _mem[k]
    try:
        f = _CACHE_DIR / k
        if f.exists() and (_CACHE_DIR / (k + ".type")).exists():
            v = (f.read_bytes(), (_CACHE_DIR / (k + ".type")).read_text())
            _mem[k] = v
            return v
    except OSError:
        pass
    return None


def _cache_put(k: str, audio: bytes, ctype: str) -> None:
    _mem[k] = (audio, ctype)
    while len(_mem) > _MEM_MAX:
        _mem.popitem(last=False)
    try:
        _CACHE_DIR.mkdir(parents=True, exist_ok=True)
        (_CACHE_DIR / k).write_bytes(audio)
        (_CACHE_DIR / (k + ".type")).write_text(ctype)
    except OSError:
        pass  # cache is an optimisation only


def _too_large(limit: int) -> ApiError:
    return ApiError(413, "audio_too_large", f"Recording is too large (max {limit // (1024 * 1024)} MB).")


@router.post("/transcribe")
async def transcribe(request: Request):
    """Speech-to-text. Body = raw audio bytes (Content-Type: audio/webm, audio/ogg, audio/mp4, audio/wav...).
    Returns the transcript only; it is NOT saved and NOT extracted - the worker reviews it first."""
    full_type = request.headers.get("content-type", "")
    ctype = full_type.split(";")[0].strip().lower()
    if not (ctype.startswith("audio/") or ctype in ("video/webm", "video/mp4")):
        raise ApiError(415, "unsupported_media_type", "Send the recording as raw audio (Content-Type: audio/*).")
    limit = get_settings().max_audio_bytes
    declared = request.headers.get("content-length")
    if declared and declared.isdigit() and int(declared) > limit:
        raise _too_large(limit)
    audio = await request.body()
    if len(audio) > limit:
        raise _too_large(limit)
    t = await run_in_threadpool(dg.transcribe, audio, full_type or ctype)
    return {"transcript": t.text, "confidence": t.confidence, "duration_seconds": t.duration,
            "model": t.model, "language_mode": t.language}


@router.post("/speak")
async def speak(body: SpeakRequest):
    """Text-to-speech. language='hi' -> Gemini TTS (Deepgram has no Hindi voice); 'en' -> Deepgram Aura.
    Only reads out the text it is given (fixed templates / deterministic rule wording)."""
    k = _key(body.language, body.text)
    hit = _cache_get(k)
    if hit:
        return Response(content=hit[0], media_type=hit[1], headers={"Cache-Control": "no-store", "X-TTS-Cache": "hit"})
    fn = gemini_tts.synthesize if body.language == "hi" else dg.synthesize
    audio, ctype = await run_in_threadpool(fn, body.text)  # Hindi audio is verified before it is returned/cached
    _cache_put(k, audio, ctype)
    return Response(content=audio, media_type=ctype, headers={"Cache-Control": "no-store", "X-TTS-Cache": "miss"})
