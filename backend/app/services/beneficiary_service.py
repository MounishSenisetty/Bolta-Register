from difflib import SequenceMatcher
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Beneficiary
from app.schemas import BeneficiaryCreate
from app.utils.normalization import name_tokens, normalize_name


def _score(query: str, candidate: str) -> float:
    q, c = normalize_name(query), normalize_name(candidate)
    if not q or not c:
        return 0.0
    if q == c:
        return 1.0
    qt, ct = name_tokens(query, True), name_tokens(candidate, True)
    if qt and qt <= ct:  # "Sunita" matches "Sunita Devi"
        return 0.95
    return SequenceMatcher(None, q, c).ratio()


def search(db: Session, q: Optional[str], kind: Optional[str] = None, limit: int = 100) -> list[Beneficiary]:
    stmt = select(Beneficiary).order_by(Beneficiary.name, Beneficiary.id)
    if kind:
        stmt = stmt.where(Beneficiary.kind == kind)
    rows = list(db.scalars(stmt))
    if q and q.strip():
        qn = normalize_name(q)
        rows = [r for r in rows if qn in normalize_name(r.name) or _score(q, r.name) >= 0.85]
    return rows[:limit]


def create(db: Session, data: BeneficiaryCreate) -> Beneficiary:
    b = Beneficiary(beneficiary_code=f"TMP-{id(data)}", **data.model_dump())
    db.add(b)
    db.flush()
    b.beneficiary_code = f"BEN-{b.id:05d}"
    if b.parent_id and not b.household_id:
        parent = db.get(Beneficiary, b.parent_id)
        if parent:
            b.household_id = parent.household_id
    return b


def find_duplicates(db: Session, name: str, village: Optional[str], husband: Optional[str],
                    exclude_id: Optional[int] = None) -> list[Beneficiary]:
    """Possible duplicates: same/similar name (and not clearly a different person)."""
    out = []
    for r in db.scalars(select(Beneficiary)):
        if exclude_id and r.id == exclude_id:
            continue
        s = _score(name, r.name)
        if s < 0.9:
            continue
        same_village = bool(village and r.village and normalize_name(village) == normalize_name(r.village))
        same_husband = bool(husband and r.husband_guardian_name
                            and _score(husband, r.husband_guardian_name) >= 0.85)
        if s >= 0.95 or same_village or same_husband:
            out.append(r)
    return out


def duplicate_groups(db: Session) -> list[list[Beneficiary]]:
    groups: dict[str, list[Beneficiary]] = {}
    for r in db.scalars(select(Beneficiary).order_by(Beneficiary.id)):
        groups.setdefault(" ".join(sorted(name_tokens(r.name, True))), []).append(r)
    return [g for g in groups.values() if len(g) > 1]


def match_for_visit(db: Session, name: Optional[str], subject: Optional[str], child_name: Optional[str]):
    """Return (candidates, note). Candidates are Beneficiary rows; the caller decides on auto-selection."""
    if not name and not child_name:
        return [], "No beneficiary name was found in the description."
    all_rows = list(db.scalars(select(Beneficiary).order_by(Beneficiary.id)))
    women = [r for r in all_rows if r.kind == "woman" and name and _score(name, r.name) >= 0.85]
    if subject == "child":
        children: list[Beneficiary] = []
        if child_name:
            children = [r for r in all_rows if r.kind == "child" and _score(child_name, r.name) >= 0.85]
            if name:
                mother_ids = {w.id for w in women}
                scoped = [c for c in children if c.parent_id in mother_ids]
                children = scoped or children
        else:
            mother_ids = {w.id for w in women}
            children = [r for r in all_rows if r.kind == "child" and r.parent_id in mother_ids]
        if children:
            return children, None
        if women:
            return [], f"{women[0].name} was found, but no child is registered under her. Select or register the child."
        return [], "No matching child found. Select or register the child."
    if women:
        return women, None
    return [], f"No registered beneficiary matches '{name}'. Select an existing beneficiary or register a new one."
