from datetime import timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Alert, Beneficiary, Referral, Task, Visit
from app.routers.tasks import _d as task_dict
from app.services import visit_service as svc
from app.utils.dates import today_ist

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/asha")
def asha_dashboard(db: Session = Depends(get_db)):
    today = today_ist()
    total = db.scalar(select(func.count()).select_from(Beneficiary))
    todays = list(db.scalars(select(Task).where(Task.due_date == today)))
    completed = [t for t in todays if t.status == "completed"]
    pending = [t for t in todays if t.status == "pending"]
    overdue = db.scalar(select(func.count()).select_from(Task).where(Task.status == "pending", Task.due_date < today))
    high = list(db.scalars(select(Alert).where(Alert.status.in_(("provisional", "confirmed"))).order_by(Alert.created_at.desc()).limit(10)))
    upcoming = list(db.scalars(select(Task).where(Task.status == "pending", Task.due_date > today,
                                                  Task.due_date <= today + timedelta(days=7)).order_by(Task.due_date).limit(10)))
    return {
        "total_beneficiaries": total,
        "todays_scheduled": len(todays), "completed_today": len(completed), "pending_today": len(pending),
        "overdue": overdue,
        "high_risk_alerts": [svc.alert_dict(a) for a in high],
        "upcoming_followups": [task_dict(t) for t in upcoming],
        "todays_tasks": [task_dict(t) for t in todays],
    }


@router.get("/anm")
def anm_dashboard(db: Session = Depends(get_db)):
    def cnt(*where):
        return db.scalar(select(func.count()).select_from(Alert).where(*where))
    open_referrals = db.scalar(select(func.count()).select_from(Referral).where(
        Referral.status.in_(("initiated", "in_transit", "reached_facility", "admitted"))))
    unverified = db.scalar(select(func.count()).select_from(Visit).where(
        Visit.finalized_at.is_not(None), Visit.verified_at.is_(None)))
    return {
        "provisional_alerts": cnt(Alert.status == "provisional"),
        "confirmed_alerts": cnt(Alert.status == "confirmed"),
        "reviewed_alerts": cnt(Alert.status == "reviewed"),
        "resolved_alerts": cnt(Alert.status == "resolved"),
        "open_referrals": open_referrals,
        "unverified_visits": unverified,
        "high_risk_beneficiaries": db.scalar(select(func.count(func.distinct(Alert.beneficiary_id))).where(
            Alert.status.in_(("provisional", "confirmed", "reviewed")))),
    }
