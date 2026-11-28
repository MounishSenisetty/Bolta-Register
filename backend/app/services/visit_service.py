"""Visit lifecycle: extract -> review/correct -> clarify (max 2) -> confirm -> verify.
Alerts are produced ONLY by the deterministic risk engine."""
import logging
from datetime import date, datetime, timedelta, timezone
from typing import Optional

from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.errors import ApiError
from app.models import Alert, AuditLog, Beneficiary, IncentiveRecord, Task, Visit, VisitObservation
from app.schemas import EDITABLE_FIELDS, ExtractedVisit, VisitPatch
from app.services import beneficiary_service, extraction_service, gemini_service
from app.utils.dates import today_ist

log = logging.getLogger("bolta.visits")

INCENTIVE_ACTIVITY_LABELS = {  # labels only; amounts/eligibility are configuration, never invented
    "ANC": "ANC home visit",
    "PNC": "PNC home visit",
    "IMMUNIZATION": "Immunization visit",
    "NEWBORN": "Newborn home visit",
}


def now() -> datetime:
    return datetime.now(timezone.utc)


def audit(db: Session, entity: str, entity_id: int, action: str, actor: str,
          before: Optional[dict] = None, after: Optional[dict] = None) -> None:
    db.add(AuditLog(entity_type=entity, entity_id=entity_id, action=action, actor=actor, before=before, after=after))


def get_visit(db: Session, visit_id: int) -> Visit:
    v = db.get(Visit, visit_id)
    if not v:
        raise ApiError(404, "visit_not_found", f"Visit {visit_id} not found")
    return v


def _brief(b: Beneficiary) -> dict:
    return {"id": b.id, "beneficiary_code": b.beneficiary_code, "name": b.name, "kind": b.kind, "age": b.age,
            "age_months": b.age_months, "village": b.village, "husband_guardian_name": b.husband_guardian_name,
            "household_id": b.household_id, "parent_id": b.parent_id}


# --------------------------------------------------------------------------- analysis
def reanalyze(db: Session, visit: Visit) -> dict:
    """Recompute flags/missing/questions/risk, update visit state, observations and alerts."""
    combined = visit.raw_text + "\n" + "\n".join(c["answer"] for c in visit.clarifications or [])
    a = extraction_service.analyze(
        visit.extraction, combined, visit.corrected_fields or [], visit.confirmed_fields or {},
        visit.beneficiary_id is not None, visit.clarification_count,
    )
    visit.flags = a["flags"]
    visit.missing = a["missing"]
    visit.questions = a["questions"]
    visit.risk_summary = a["risk"]
    visit.risk_level = a["risk"]["level"]
    visit.visit_type = visit.extraction.get("visit_type")
    if visit.finalized_at is None:
        visit.confirmation_status = a["suggested_status"]
    db.flush()
    _sync_observations(db, visit)
    _sync_alerts(db, visit, a["risk"])
    return a


def _sync_observations(db: Session, visit: Visit) -> None:
    db.query(VisitObservation).filter(VisitObservation.visit_id == visit.id).delete()
    db.flush()
    for field in EDITABLE_FIELDS:
        val = visit.extraction.get(field)
        empty = val is None or val == [] or val == ""
        if field == "negated_symptoms":
            status = "negated" if not empty else "missing"
        elif empty:
            status = "missing"
        else:
            fl = visit.flags.get(field)
            if field == "symptoms":
                sym = [visit.flags.get(f"symptom:{s}") for s in val]
                fl = next((f for f in sym if f and f["status"] != "confirmed_as_reported"), None)
            status = fl["status"] if fl else "reported"
        orig = visit.original_values.get(field)
        db.add(VisitObservation(
            visit_id=visit.id, field=field, value={"v": val}, status=status,
            original_value=None if orig is None else str(orig)[:200],
            corrected=field in (visit.corrected_fields or []),
        ))


def _sync_alerts(db: Session, visit: Visit, risk: dict) -> None:
    finalized = visit.finalized_at is not None
    existing = {a.rule_id: a for a in db.scalars(select(Alert).where(Alert.visit_id == visit.id))}
    triggered = {f["rule_id"]: f for f in risk["findings"]}
    for rid, f in triggered.items():
        target = "confirmed" if (finalized and f["basis_confirmed"]) else "provisional"
        evidence = {"rule": f["rule"], "values": f["evidence"], "unresolved": f["unresolved"],
                    "label_hi": f["label_hi"], "rule_hi": f["rule_hi"], "guidance_hi": f["guidance_hi"],
                    "reported_text": visit.raw_text}
        a = existing.get(rid)
        if a is None:
            db.add(Alert(visit_id=visit.id, beneficiary_id=visit.beneficiary_id, rule_id=rid, label=f["label"],
                         status=target, evidence=evidence, guidance=f["guidance"]))
            continue
        a.beneficiary_id = visit.beneficiary_id
        a.evidence = evidence
        a.guidance = f["guidance"]
        if a.status in ("provisional", "confirmed") or (a.status == "resolved" and (a.note or "").startswith("[auto]")):
            a.status = target
            if (a.note or "").startswith("[auto]"):
                a.note = None
    for rid, a in existing.items():
        if rid not in triggered and a.status in ("provisional", "confirmed"):
            a.status = "resolved"
            a.note = f"[auto] Rule no longer triggered after correction on {now().date().isoformat()}."


# --------------------------------------------------------------------------- create
def create_from_text(db: Session, text: str, beneficiary_id: Optional[int], actor: str,
                     input_method: str = "text") -> Visit:
    if beneficiary_id is not None and not db.get(Beneficiary, beneficiary_id):
        raise ApiError(404, "beneficiary_not_found", "Selected beneficiary not found")
    extracted = gemini_service.extract_visit(text)  # raises GeminiError - nothing is saved on failure
    data = extracted.model_dump(mode="json")
    visit = Visit(
        raw_text=text.strip(), extraction=data, beneficiary_id=beneficiary_id,
        original_values={k: v for k, v in data.items() if v not in (None, [], "") and k != "uncertain_fields"},
        corrected_fields=[], confirmed_fields={}, flags={}, missing={}, questions=[], candidates=[],
        clarifications=[], clarification_count=0, risk_summary={}, confirmation_status="draft",
    )
    db.add(visit)
    db.flush()
    _match_beneficiary(db, visit)
    reanalyze(db, visit)
    audit(db, "visit", visit.id, "extracted", actor, after={"extraction": data, "input_method": input_method})
    db.commit()
    return visit


def _match_beneficiary(db: Session, visit: Visit) -> None:
    d = visit.extraction
    cands, note = beneficiary_service.match_for_visit(db, d.get("beneficiary_name"), d.get("visit_subject"),
                                                      d.get("child_name"))
    visit.candidates = [{**_brief(c)} for c in cands]
    visit.extraction = {**d}
    if visit.beneficiary_id is None and len(cands) == 1:
        visit.beneficiary_id = cands[0].id
    visit.original_values = {**visit.original_values, "_match_note": note} if note else visit.original_values


# --------------------------------------------------------------------------- patch
def patch(db: Session, visit: Visit, body: VisitPatch, actor: str) -> Visit:
    before: dict = {}
    after: dict = {}
    data = dict(visit.extraction)
    corrected = list(visit.corrected_fields or [])
    confirmed = dict(visit.confirmed_fields or {})

    for k, v in body.fields.items():
        if k not in EDITABLE_FIELDS:
            raise ApiError(422, "invalid_field", f"'{k}' is not an editable field")
        data[k] = v
    try:
        validated = ExtractedVisit.model_validate(data).model_dump(mode="json")
    except ValidationError as exc:
        raise ApiError(422, "invalid_value", "One or more values are invalid", {"errors": exc.errors(include_url=False, include_context=False)}) from exc
    for k in body.fields:
        if validated.get(k) != visit.extraction.get(k):
            before[k], after[k] = visit.extraction.get(k), validated.get(k)
            if k not in corrected:
                corrected.append(k)
            confirmed.pop(k, None)
            if k == "symptoms":
                for ck in [c for c in confirmed if c.startswith("symptom:")]:
                    confirmed.pop(ck)
    if body.beneficiary_id is not None and body.beneficiary_id != visit.beneficiary_id:
        if not db.get(Beneficiary, body.beneficiary_id):
            raise ApiError(404, "beneficiary_not_found", "Selected beneficiary not found")
        before["beneficiary_id"], after["beneficiary_id"] = visit.beneficiary_id, body.beneficiary_id
        visit.beneficiary_id = body.beneficiary_id
    if body.follow_up_date is not None and body.follow_up_date != visit.follow_up_date:
        before["follow_up_date"] = visit.follow_up_date.isoformat() if visit.follow_up_date else None
        after["follow_up_date"] = body.follow_up_date.isoformat()
        visit.follow_up_date = body.follow_up_date
        for t in db.scalars(select(Task).where(Task.visit_id == visit.id, Task.task_type == "follow_up",
                                               Task.status == "pending")):
            t.due_date = body.follow_up_date

    visit.extraction = validated
    visit.corrected_fields = corrected
    visit.confirmed_fields = confirmed
    a = extraction_service.analyze(validated, visit.raw_text, corrected, confirmed, visit.beneficiary_id is not None,
                                   visit.clarification_count)
    for key in body.confirm_as_reported:
        if key not in a["flags"]:
            raise ApiError(422, "not_flagged", f"'{key}' has no pending warning to confirm")
        confirmed[key] = validated.get(key) if not key.startswith("symptom:") else True
        after.setdefault("confirmed_as_reported", []).append(key)
    visit.confirmed_fields = confirmed
    reanalyze(db, visit)
    if before or after:
        audit(db, "visit", visit.id, "corrected", actor, before=before, after=after)
    db.commit()
    return visit


# --------------------------------------------------------------------------- clarify
def clarify(db: Session, visit: Visit, answer: str, actor: str, input_method: str = "text") -> Visit:
    limit = get_settings().max_clarification_rounds
    if visit.clarification_count >= limit:
        raise ApiError(409, "clarification_limit", f"At most {limit} clarification rounds are allowed. "
                       "Remaining gaps stay incomplete; edit fields directly instead.")
    if not visit.questions:
        raise ApiError(409, "no_open_question", "There is no open clarification question for this visit.")
    q_text = " | ".join(q["text_en"] for q in visit.questions)
    entry = {"question": q_text, "answer": answer.strip(), "at": now().isoformat()}
    combined = visit.raw_text + "\n" + "\n".join(
        f"Clarification Q: {c['question']}\nClarification A: {c['answer']}" for c in [*visit.clarifications, entry])
    new = gemini_service.extract_visit(combined)  # raises GeminiError; nothing changes on failure
    new_data = new.model_dump(mode="json")
    merged = dict(new_data)
    for f in visit.corrected_fields or []:  # worker's manual corrections always win
        merged[f] = visit.extraction.get(f)
    before = {k: visit.extraction.get(k) for k in merged if merged[k] != visit.extraction.get(k)}
    visit.extraction = ExtractedVisit.model_validate(merged).model_dump(mode="json")
    visit.clarifications = [*visit.clarifications, entry]
    visit.clarification_count += 1
    visit.original_values = {**{k: v for k, v in new_data.items() if v not in (None, [], "") and k != "uncertain_fields"},
                             **visit.original_values}
    if visit.beneficiary_id is None:
        _match_beneficiary(db, visit)
    reanalyze(db, visit)
    audit(db, "visit", visit.id, "clarified", actor, before=before, after={"answer": entry["answer"], "input_method": input_method})
    db.commit()
    return visit


# --------------------------------------------------------------------------- confirm / verify
def confirm(db: Session, visit: Visit, confirmed_flag: bool, actor: str) -> Visit:
    if not confirmed_flag:
        raise ApiError(400, "confirmation_required", "The worker must explicitly confirm the visit (confirmed=true).")
    if visit.finalized_at is not None:
        raise ApiError(409, "already_finalized", "This visit has already been confirmed.")
    if visit.beneficiary_id is None:
        raise ApiError(409, "beneficiary_unresolved", "Select which beneficiary this visit belongs to before confirming.",
                       {"candidates": visit.candidates})
    a = reanalyze(db, visit)
    if a["unresolved"]:
        raise ApiError(409, "needs_verification",
                       "Some values look implausible. Correct them or confirm them as reported before saving.",
                       {"fields": a["unresolved"], "flags": a["flags"]})
    s = get_settings()
    visit.finalized_at = now()
    visit.confirmation_status = "incomplete" if a["missing"]["mandatory"] else "confirmed"
    _sync_alerts(db, visit, a["risk"])  # promote provisional -> confirmed where basis is confirmed
    b = db.get(Beneficiary, visit.beneficiary_id)
    today = today_ist()
    if visit.follow_up_date is None:
        if a["risk"]["level"] == "high":
            visit.follow_up_date = today + timedelta(days=s.followup_days_high_risk)
        elif visit.visit_type == "ANC":
            visit.follow_up_date = today + timedelta(days=s.followup_days_anc)
    if visit.follow_up_date:
        reason = ("उच्च जोखिम फ़ॉलो-अप · high-risk follow-up" if a["risk"]["level"] == "high"
                  else "अगली विज़िट · next visit")
        db.add(Task(beneficiary_id=b.id, visit_id=visit.id, task_type="follow_up",
                    title=f"{b.name}: {reason}", due_date=visit.follow_up_date))
    if visit.confirmation_status == "incomplete":
        db.add(Task(beneficiary_id=b.id, visit_id=visit.id, task_type="follow_up",
                    title=f"{b.name}: छूटी जानकारी जुटाएँ · collect missing info ({', '.join(a['missing']['mandatory'])})",
                    due_date=today + timedelta(days=1)))
    label = INCENTIVE_ACTIVITY_LABELS.get(visit.visit_type or "")
    if label and visit.confirmation_status == "confirmed":
        db.add(IncentiveRecord(beneficiary_id=b.id, visit_id=visit.id, activity=label, activity_date=today,
                               status="recorded", amount=s.incentive_amounts.get(label),
                               notes="Auto-recorded on confirmed visit. Eligibility to be verified per official guidelines."))
    audit(db, "visit", visit.id, "confirmed", actor, after={"status": visit.confirmation_status})
    db.commit()
    return visit


def verify(db: Session, visit: Visit, verified_by: str) -> Visit:
    if visit.finalized_at is None:
        raise ApiError(409, "not_finalized", "Only a visit saved by the ASHA worker can be verified.")
    visit.verified_at = now()
    visit.verified_by = verified_by
    audit(db, "visit", visit.id, "verified", "anm", after={"verified_by": verified_by})
    db.commit()
    return visit


# --------------------------------------------------------------------------- serialisation
def alert_dict(a: Alert) -> dict:
    return {"id": a.id, "visit_id": a.visit_id, "beneficiary_id": a.beneficiary_id, "rule_id": a.rule_id,
            "label": a.label, "status": a.status, "evidence": a.evidence, "guidance": a.guidance, "note": a.note,
            "created_at": a.created_at, "updated_at": a.updated_at, "reviewed_at": a.reviewed_at,
            "beneficiary": _brief(a.beneficiary) if a.beneficiary else None,
            "referrals": [referral_dict(r) for r in a.referrals]}


def referral_dict(r) -> dict:
    return {"id": r.id, "alert_id": r.alert_id, "visit_id": r.visit_id, "beneficiary_id": r.beneficiary_id,
            "status": r.status, "facility": r.facility, "notes": r.notes, "follow_up_notes": r.follow_up_notes,
            "follow_up_date": r.follow_up_date, "created_at": r.created_at, "updated_at": r.updated_at}


def serialize(db: Session, v: Visit, detail: bool = True) -> dict:
    risk = v.risk_summary or {}
    out = {
        "id": v.id, "beneficiary_id": v.beneficiary_id,
        "beneficiary": _brief(v.beneficiary) if v.beneficiary else None,
        "visit_type": v.visit_type, "visit_datetime": v.visit_datetime, "confirmation_status": v.confirmation_status,
        "risk_level": v.risk_level, "follow_up_date": v.follow_up_date, "finalized_at": v.finalized_at,
        "verified_at": v.verified_at, "verified_by": v.verified_by, "raw_text": v.raw_text,
        "extraction": v.extraction,
        "alerts": [alert_dict(a) for a in db.scalars(select(Alert).where(Alert.visit_id == v.id).order_by(Alert.id))],
    }
    if detail:
        limit = get_settings().max_clarification_rounds
        out.update({
            "original_values": {k: x for k, x in v.original_values.items() if not k.startswith("_")},
            "match_note": v.original_values.get("_match_note"),
            "corrected_fields": v.corrected_fields, "confirmed_fields": v.confirmed_fields, "flags": v.flags,
            "missing": v.missing, "questions": v.questions, "candidates": v.candidates,
            "clarifications": v.clarifications, "clarification_count": v.clarification_count,
            "clarifications_remaining": max(0, limit - v.clarification_count),
            "risk": risk,
        })
    return out
