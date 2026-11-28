import re
from collections import defaultdict
from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, Header
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import constants as C
from app.config import get_settings
from app.database import get_db
from app.errors import ApiError
from app.models import Beneficiary, IncentiveRecord, Visit
from app.schemas import IncentiveCreate, IncentiveUpdate
from app.services import visit_service as svc
from app.utils.dates import today_ist

router = APIRouter(prefix="/incentives", tags=["incentives"])


def _d(i: IncentiveRecord) -> dict:
    return {"id": i.id, "beneficiary_id": i.beneficiary_id,
            "beneficiary_name": i.beneficiary.name if i.beneficiary else None, "visit_id": i.visit_id,
            "activity": i.activity, "activity_date": i.activity_date, "status": i.status,
            "amount": float(i.amount) if i.amount is not None else None, "notes": i.notes}


def _month_range(month: Optional[str]) -> tuple[date, date]:
    if month is None:
        t = today_ist()
        month = f"{t.year:04d}-{t.month:02d}"
    if not re.fullmatch(r"\d{4}-(0[1-9]|1[0-2])", month):
        raise ApiError(422, "invalid_month", "month must be YYYY-MM")
    y, m = int(month[:4]), int(month[5:])
    return date(y, m, 1), date(y + (m == 12), (m % 12) + 1, 1)


@router.get("")
def list_incentives(month: Optional[str] = None, db: Session = Depends(get_db)):
    lo, hi = _month_range(month)
    rows = db.scalars(select(IncentiveRecord).where(IncentiveRecord.activity_date >= lo, IncentiveRecord.activity_date < hi)
                      .order_by(IncentiveRecord.activity_date.desc(), IncentiveRecord.id.desc()))
    return [_d(i) for i in rows]


@router.get("/summary")
def summary(month: Optional[str] = None, db: Session = Depends(get_db)):
    lo, hi = _month_range(month)
    rows = list(db.scalars(select(IncentiveRecord).where(IncentiveRecord.activity_date >= lo, IncentiveRecord.activity_date < hi)))
    by_activity: dict = defaultdict(lambda: {"count": 0, "amount": 0.0})
    by_status: dict = defaultdict(int)
    configured_total = 0.0
    for r in rows:
        by_activity[r.activity]["count"] += 1
        by_status[r.status] += 1
        if r.amount is not None:
            by_activity[r.activity]["amount"] += float(r.amount)
            configured_total += float(r.amount)
    return {"month": f"{lo.year:04d}-{lo.month:02d}", "total_records": len(rows), "by_status": dict(by_status),
            "by_activity": dict(by_activity), "total_configured_amount": configured_total,
            "amounts_configured": bool(get_settings().incentive_amounts),
            "note": "Amounts come only from INCENTIVE_AMOUNTS_JSON; none are built in."}


@router.post("", status_code=201)
def create(body: IncentiveCreate, db: Session = Depends(get_db), x_actor_role: str = Header(default="asha")):
    if body.beneficiary_id is not None and not db.get(Beneficiary, body.beneficiary_id):
        raise ApiError(404, "beneficiary_not_found", "Beneficiary not found")
    if body.visit_id is not None and not db.get(Visit, body.visit_id):
        raise ApiError(404, "visit_not_found", "Visit not found")
    i = IncentiveRecord(**body.model_dump(), status="recorded", amount=get_settings().incentive_amounts.get(body.activity))
    db.add(i)
    db.flush()
    svc.audit(db, "incentive", i.id, "recorded", x_actor_role, after={"activity": i.activity})
    db.commit()
    return _d(i)


@router.patch("/{incentive_id}")
def update(incentive_id: int, body: IncentiveUpdate, db: Session = Depends(get_db),
           x_actor_role: str = Header(default="asha")):
    i = db.get(IncentiveRecord, incentive_id)
    if not i:
        raise ApiError(404, "incentive_not_found", "Incentive record not found")
    if body.status is not None:
        if body.status not in C.INCENTIVE_STATUSES:
            raise ApiError(422, "invalid_status", f"status must be one of {C.INCENTIVE_STATUSES}")
        svc.audit(db, "incentive", i.id, "status_changed", x_actor_role, before={"status": i.status},
                  after={"status": body.status})
        i.status = body.status
    if body.notes is not None:
        i.notes = body.notes
    db.commit()
    return _d(i)
