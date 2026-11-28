from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, Header
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import AuditLog, Visit
from app.schemas import ClarifyRequest, ConfirmRequest, ExtractRequest, VerifyRequest, VisitPatch
from app.services import visit_service as svc

router = APIRouter(prefix="/visits", tags=["visits"])


@router.post("/extract", status_code=201)
def extract(body: ExtractRequest, db: Session = Depends(get_db), x_actor_role: str = Header(default="asha")):
    """Send the worker's text to Gemini, validate the structured result, run the deterministic
    risk engine and store a visit awaiting review. Nothing is stored if Gemini fails."""
    visit = svc.create_from_text(db, body.text, body.beneficiary_id, x_actor_role, body.input_method)
    return svc.serialize(db, visit)


@router.get("")
def list_visits(beneficiary_id: Optional[int] = None, visit_type: Optional[str] = None,
                risk_level: Optional[str] = None, status: Optional[str] = None,
                date_from: Optional[date] = None, date_to: Optional[date] = None,
                limit: int = 200, db: Session = Depends(get_db)):
    stmt = select(Visit).order_by(Visit.visit_datetime.desc()).limit(min(limit, 500))
    if beneficiary_id:
        stmt = stmt.where(Visit.beneficiary_id == beneficiary_id)
    if visit_type:
        stmt = stmt.where(Visit.visit_type == visit_type)
    if risk_level:
        stmt = stmt.where(Visit.risk_level == risk_level)
    if status:
        stmt = stmt.where(Visit.confirmation_status == status)
    if date_from:
        stmt = stmt.where(Visit.visit_datetime >= date_from)
    if date_to:
        from datetime import timedelta
        stmt = stmt.where(Visit.visit_datetime < date_to + timedelta(days=1))
    return [svc.serialize(db, v, detail=False) for v in db.scalars(stmt)]


@router.get("/{visit_id}")
def get_visit(visit_id: int, db: Session = Depends(get_db)):
    return svc.serialize(db, svc.get_visit(db, visit_id))


@router.patch("/{visit_id}")
def patch_visit(visit_id: int, body: VisitPatch, db: Session = Depends(get_db),
                x_actor_role: str = Header(default="asha")):
    return svc.serialize(db, svc.patch(db, svc.get_visit(db, visit_id), body, x_actor_role))


@router.post("/{visit_id}/clarify")
def clarify(visit_id: int, body: ClarifyRequest, db: Session = Depends(get_db),
            x_actor_role: str = Header(default="asha")):
    return svc.serialize(db, svc.clarify(db, svc.get_visit(db, visit_id), body.answer, x_actor_role, body.input_method))


@router.post("/{visit_id}/confirm")
def confirm(visit_id: int, body: ConfirmRequest, db: Session = Depends(get_db),
            x_actor_role: str = Header(default="asha")):
    return svc.serialize(db, svc.confirm(db, svc.get_visit(db, visit_id), body.confirmed, x_actor_role))


@router.post("/{visit_id}/verify")
def verify(visit_id: int, body: VerifyRequest, db: Session = Depends(get_db)):
    return svc.serialize(db, svc.verify(db, svc.get_visit(db, visit_id), body.verified_by))


@router.get("/{visit_id}/audit")
def audit_trail(visit_id: int, db: Session = Depends(get_db)):
    svc.get_visit(db, visit_id)
    rows = db.scalars(select(AuditLog).where(AuditLog.entity_type == "visit", AuditLog.entity_id == visit_id)
                      .order_by(AuditLog.id))
    return [{"id": r.id, "action": r.action, "actor": r.actor, "before": r.before, "after": r.after,
             "created_at": r.created_at} for r in rows]
