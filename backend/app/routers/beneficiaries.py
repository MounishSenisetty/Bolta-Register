from typing import Optional

from fastapi import APIRouter, Depends, Header
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import constants as C
from app.database import get_db
from app.errors import ApiError
from app.models import Beneficiary, Task, Visit
from app.schemas import BeneficiaryCreate, BeneficiaryOut, ExtractBeneficiaryRequest
from app.services import beneficiary_service as svc
from app.services import gemini_service, visit_service

router = APIRouter(prefix="/beneficiaries", tags=["beneficiaries"])


@router.get("", response_model=list[BeneficiaryOut])
def list_beneficiaries(q: Optional[str] = None, kind: Optional[str] = None, db: Session = Depends(get_db)):
    """Search beneficiaries by name (substring or fuzzy)."""
    return svc.search(db, q, kind)


@router.get("/duplicates")
def possible_duplicates(db: Session = Depends(get_db)):
    """Groups of beneficiaries sharing the same name - need disambiguation when recording visits."""
    return [[BeneficiaryOut.model_validate(b) for b in g] for g in svc.duplicate_groups(db)]


@router.post("/extract")
def extract_details(body: ExtractBeneficiaryRequest):
    """Turn a spoken/typed description of a person into form fields. NOTHING is saved: the worker reviews first."""
    return gemini_service.extract_beneficiary(body.text).model_dump()


@router.post("", response_model=BeneficiaryOut, status_code=201)
def register(body: BeneficiaryCreate, force: bool = False, db: Session = Depends(get_db),
             x_actor_role: str = Header(default="asha")):
    if body.kind not in C.BENEFICIARY_KINDS:
        raise ApiError(422, "invalid_kind", f"kind must be one of {C.BENEFICIARY_KINDS}")
    if body.pregnancy_status not in C.PREGNANCY_STATUSES:
        raise ApiError(422, "invalid_pregnancy_status", f"pregnancy_status must be one of {C.PREGNANCY_STATUSES}")
    if body.parent_id is not None and not db.get(Beneficiary, body.parent_id):
        raise ApiError(404, "parent_not_found", "Mother/guardian record not found")
    if not force:
        dups = svc.find_duplicates(db, body.name, body.village, body.husband_guardian_name)
        if dups:
            raise ApiError(409, "possible_duplicate",
                           "A beneficiary with a similar name already exists. Check before creating another.",
                           {"duplicates": [BeneficiaryOut.model_validate(d).model_dump(mode="json") for d in dups]})
    b = svc.create(db, body)
    visit_service.audit(db, "beneficiary", b.id, "registered", x_actor_role, after={"name": b.name})
    db.commit()
    return b


@router.get("/{beneficiary_id}")
def detail(beneficiary_id: int, db: Session = Depends(get_db)):
    b = db.get(Beneficiary, beneficiary_id)
    if not b:
        raise ApiError(404, "beneficiary_not_found", "Beneficiary not found")
    household = []
    if b.household_id:
        household = list(db.scalars(select(Beneficiary).where(Beneficiary.household_id == b.household_id,
                                                              Beneficiary.id != b.id).order_by(Beneficiary.id)))
    children = list(db.scalars(select(Beneficiary).where(Beneficiary.parent_id == b.id)))
    visits = list(db.scalars(select(Visit).where(Visit.beneficiary_id == b.id).order_by(Visit.visit_datetime.desc())))
    tasks = list(db.scalars(select(Task).where(Task.beneficiary_id == b.id, Task.status == "pending").order_by(Task.due_date)))
    return {
        "beneficiary": BeneficiaryOut.model_validate(b),
        "mother": BeneficiaryOut.model_validate(db.get(Beneficiary, b.parent_id)) if b.parent_id else None,
        "children": [BeneficiaryOut.model_validate(c) for c in children],
        "household_members": [BeneficiaryOut.model_validate(h) for h in household],
        "visits": [visit_service.serialize(db, v, detail=False) for v in visits],
        "upcoming_tasks": [{"id": t.id, "title": t.title, "due_date": t.due_date, "status": t.status} for t in tasks],
    }
