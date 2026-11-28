"""Endpoints that support the hands-free voice assistant. Nothing here writes to the database:
the assistant saves through the normal beneficiary / visit endpoints after the worker says yes."""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.database import get_db
from app.errors import ApiError
from app.models import Beneficiary
from app.schemas import IntentRequest, VisitDraftRequest
from app.services import extraction_service, gemini_service

router = APIRouter(prefix="/assistant", tags=["assistant"])


@router.post("/intent")
async def intent(body: IntentRequest):
    """Classify a short spoken reply (yes / no / skip / repeat / stop / answer / unclear). Language understanding only."""
    r = await run_in_threadpool(gemini_service.classify_intent, body.text, body.expect, body.question)
    return {"intent": r.intent}


@router.post("/visit-draft")
async def visit_draft(body: VisitDraftRequest, db: Session = Depends(get_db)):
    """Extract + analyse the conversation so far WITHOUT saving anything. Drives the live form and the next question.
    Uses exactly the same extractor, validation and deterministic risk engine as a saved visit."""
    if body.beneficiary_id is not None and not db.get(Beneficiary, body.beneficiary_id):
        raise ApiError(404, "beneficiary_not_found", "Beneficiary not found")
    extracted = await run_in_threadpool(gemini_service.extract_visit, body.text)
    data = extracted.model_dump(mode="json")
    a = extraction_service.analyze(data, body.text, [], {}, body.beneficiary_id is not None, 0)
    return {"extraction": data, "missing": a["missing"], "flags": a["flags"], "risk": a["risk"],
            "unresolved": a["unresolved"]}
