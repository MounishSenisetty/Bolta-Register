from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.errors import ApiError
from app.models import Beneficiary, Task
from app.schemas import TaskCreate
from app.utils.dates import today_ist

router = APIRouter(prefix="/tasks", tags=["tasks"])


def _d(t: Task) -> dict:
    today = today_ist()
    return {"id": t.id, "beneficiary_id": t.beneficiary_id,
            "beneficiary_name": t.beneficiary.name if t.beneficiary else None,
            "visit_id": t.visit_id, "task_type": t.task_type, "title": t.title, "due_date": t.due_date,
            "status": t.status, "completed_at": t.completed_at,
            "overdue": t.status == "pending" and t.due_date < today}


@router.get("")
def list_tasks(view: Optional[str] = None, db: Session = Depends(get_db)):
    """view: today | upcoming | pending | overdue | completed (default: all)."""
    today = today_ist()
    stmt = select(Task).order_by(Task.due_date, Task.id)
    if view == "today":
        stmt = stmt.where(Task.due_date == today)
    elif view == "upcoming":
        stmt = stmt.where(Task.status == "pending", Task.due_date > today)
    elif view == "pending":
        stmt = stmt.where(Task.status == "pending")
    elif view == "overdue":
        stmt = stmt.where(Task.status == "pending", Task.due_date < today)
    elif view == "completed":
        stmt = stmt.where(Task.status == "completed").order_by(Task.completed_at.desc())
    elif view:
        raise ApiError(422, "invalid_view", "view must be today, upcoming, pending, overdue or completed")
    return [_d(t) for t in db.scalars(stmt)]


@router.post("", status_code=201)
def create_task(body: TaskCreate, db: Session = Depends(get_db)):
    if body.beneficiary_id is not None and not db.get(Beneficiary, body.beneficiary_id):
        raise ApiError(404, "beneficiary_not_found", "Beneficiary not found")
    t = Task(**body.model_dump())
    db.add(t)
    db.commit()
    return _d(t)


@router.post("/{task_id}/complete")
def complete(task_id: int, db: Session = Depends(get_db)):
    t = db.get(Task, task_id)
    if not t:
        raise ApiError(404, "task_not_found", "Task not found")
    if t.status == "completed":
        raise ApiError(409, "already_completed", "Task already completed")
    t.status = "completed"
    t.completed_at = datetime.now(timezone.utc)
    db.commit()
    return _d(t)
