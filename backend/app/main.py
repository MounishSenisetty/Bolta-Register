import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app.config import get_settings
from app.database import engine
from app.errors import ApiError
from app.routers import alerts, assistant, beneficiaries, dashboard, incentives, referrals, tasks, visits, voice
from app.services.deepgram_service import DeepgramError
from app.services.gemini_service import GeminiError

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("bolta")

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings.validate_for_startup()  # fail fast on bad essential config
    with engine.connect() as conn:  # fail fast if the database is unreachable
        conn.execute(text("SELECT 1"))
    log.info("Bolta Register API started (env=%s, gemini_configured=%s)", settings.app_env, bool(settings.gemini_api_key))
    yield


app = FastAPI(
    title="Bolta Register API",
    description="Voice-first digital health register for ASHA workers (text-input MVP). "
                "Decision support only - not a diagnostic system.",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _err(status: int, code: str, message: str, extra: dict | None = None) -> JSONResponse:
    return JSONResponse(status_code=status, content={"detail": {"code": code, "message": message, "extra": extra or {}}})


@app.exception_handler(ApiError)
async def api_error_handler(_: Request, exc: ApiError):
    return _err(exc.status, exc.code, exc.message, exc.extra)


@app.exception_handler(GeminiError)
async def gemini_error_handler(_: Request, exc: GeminiError):
    return _err(exc.status, exc.code, exc.message)


@app.exception_handler(DeepgramError)
async def deepgram_error_handler(_: Request, exc: DeepgramError):
    return _err(exc.status, exc.code, exc.message)


@app.exception_handler(RequestValidationError)
async def validation_handler(_: Request, exc: RequestValidationError):
    errs = [{"loc": list(e["loc"]), "msg": e["msg"]} for e in exc.errors()]
    return _err(422, "validation_error", "Invalid request: " + "; ".join(f"{'.'.join(map(str, e['loc'][1:]))}: {e['msg']}" for e in errs), {"errors": errs})


@app.exception_handler(Exception)
async def unhandled(_: Request, exc: Exception):
    log.exception("Unhandled error")
    return _err(500, "internal_error", "Something went wrong on the server. Nothing was reported as saved unless confirmed.")


@app.get("/health", tags=["system"])
def health():
    """Liveness + database check. Never reveals secrets."""
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception:
        log.exception("Health check: database unreachable")
        return JSONResponse(status_code=503, content={"status": "unhealthy", "database": "unreachable"})
    return {"status": "ok", "database": "ok", "gemini_configured": bool(settings.gemini_api_key),
            "deepgram_configured": bool(settings.deepgram_api_key), "env": settings.app_env}


for r in (beneficiaries, visits, alerts, referrals, tasks, incentives, dashboard, voice, assistant):
    app.include_router(r.router)
