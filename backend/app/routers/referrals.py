from typing import Optional

from fastapi import APIRouter, Depends, Header
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import constants as C
from app.database import get_db
from app.errors import ApiError
from app.models import Alert, Referral, Visit
from app.schemas import ReferralCreate, ReferralUpdate
from app.services import visit_service as svc

router = APIRouter(prefix="/referrals", tags=["referrals"])


@router.get("")
def list_referrals(status: Optional[str] = None, visit_id: Optional[int] = None, db: Session = Depends(get_db)):
    stmt = select(Referral).order_by(Referral.created_at.desc())
    if status:
        stmt = stmt.where(Referral.status == status)
    if visit_id:
        stmt = stmt.where(Referral.visit_id == visit_id)
    return [svc.referral_dict(r) for r in db.scalars(stmt)]


@router.post("", status_code=201)
def create_referral(body: ReferralCreate, db: Session = Depends(get_db), x_actor_role: str = Header(default="anm")):
    """Records that a referral was initiated. No SMS/WhatsApp/external notification is sent."""
    visit = db.get(Visit, body.visit_id)
    if not visit or visit.beneficiary_id is None:
        raise ApiError(404, "visit_not_found", "Visit not found or has no resolved beneficiary")
    alert = None
    if body.alert_id is not None:
        alert = db.get(Alert, body.alert_id)
        if not alert or alert.visit_id != visit.id:
            raise ApiError(404, "alert_not_found", "Alert not found for this visit")
    r = Referral(alert_id=body.alert_id, visit_id=visit.id, beneficiary_id=visit.beneficiary_id,
                 status="initiated", facility=body.facility, notes=body.notes)
    db.add(r)
    if alert and alert.status in ("provisional", "confirmed"):
        alert.status = "reviewed"
        alert.note = alert.note or "Referral initiated by ANM"
    db.flush()
    svc.audit(db, "referral", r.id, "initiated", x_actor_role, after={"visit_id": visit.id, "facility": body.facility})
    db.commit()
    return svc.referral_dict(r)


@router.patch("/{referral_id}")
def update_referral(referral_id: int, body: ReferralUpdate, db: Session = Depends(get_db),
                    x_actor_role: str = Header(default="anm")):
    r = db.get(Referral, referral_id)
    if not r:
        raise ApiError(404, "referral_not_found", "Referral not found")
    if body.status is not None and body.status not in C.REFERRAL_STATUSES:
        raise ApiError(422, "invalid_status", f"status must be one of {C.REFERRAL_STATUSES}")
    before = svc.referral_dict(r)
    for k in ("status", "facility", "notes", "follow_up_notes", "follow_up_date"):
        v = getattr(body, k)
        if v is not None:
            setattr(r, k, v)
    svc.audit(db, "referral", r.id, "updated", x_actor_role,
              before={k: str(v) for k, v in before.items() if k in body.model_fields_set},
              after=body.model_dump(mode="json", exclude_none=True))
    db.commit()
    return svc.referral_dict(r)
