"""Pydantic schemas: the Gemini extraction contract and API request/response models."""
from datetime import date, datetime
from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

from app.constants import Symptom, VisitSubject, VisitType


# --------------------------------------------------------------------------- extraction
class ExtractedVisit(BaseModel):
    """Contract between Gemini and the application. Every key must be present;
    unknown values must be null (never guessed). Range checks are NOT done here on
    purpose so implausible readings are preserved and flagged for the worker."""

    beneficiary_name: Optional[str]
    visit_subject: Optional[VisitSubject]
    child_name: Optional[str]
    visit_type: Optional[VisitType]
    pregnancy_month: Optional[int]
    blood_pressure_systolic: Optional[int]
    blood_pressure_diastolic: Optional[int]
    hemoglobin: Optional[float]
    weight_kg: Optional[float]
    symptoms: list[Symptom]
    other_symptoms: list[str]
    negated_symptoms: list[Symptom]
    ifa_supplementation: Optional[bool]
    vaccine_name: Optional[str]
    uncertain_fields: list[str]


EDITABLE_FIELDS = [f for f in ExtractedVisit.model_fields if f != "uncertain_fields"]


# --------------------------------------------------------------------------- beneficiaries
class BeneficiaryCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    kind: str = "woman"
    age: Optional[int] = Field(default=None, ge=0, le=120)
    age_months: Optional[int] = Field(default=None, ge=0, le=240)
    husband_guardian_name: Optional[str] = None
    village: Optional[str] = None
    household_id: Optional[str] = None
    contact_number: Optional[str] = Field(default=None, pattern=r"^[0-9+\- ]{6,20}$")
    pregnancy_status: str = "unknown"
    expected_delivery_date: Optional[date] = None
    parent_id: Optional[int] = None


class BeneficiaryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    beneficiary_code: str
    name: str
    kind: str
    age: Optional[int]
    age_months: Optional[int]
    husband_guardian_name: Optional[str]
    village: Optional[str]
    household_id: Optional[str]
    contact_number: Optional[str]
    pregnancy_status: str
    expected_delivery_date: Optional[date]
    parent_id: Optional[int]
    registration_date: date
    is_demo: bool


# --------------------------------------------------------------------------- visits
class ExtractedBeneficiary(BaseModel):
    """Details Gemini heard in a spoken/typed description of a person. Unknown = null (never guessed)."""

    name: Optional[str]
    kind: Optional[Literal["woman", "child"]]
    age: Optional[int]
    age_months: Optional[int]
    husband_guardian_name: Optional[str]
    village: Optional[str]
    household_id: Optional[str]
    contact_number: Optional[str]
    pregnancy_status: Optional[Literal["pregnant", "not_pregnant", "postpartum", "unknown"]]


class IntentRequest(BaseModel):
    text: str = Field(min_length=1, max_length=1000)
    expect: Literal["yes_no", "value"] = "value"
    question: Optional[str] = Field(default=None, max_length=500)


class IntentResult(BaseModel):
    intent: Literal["answer", "yes", "no", "skip", "repeat", "stop", "unclear"]


class VisitDraftRequest(BaseModel):
    text: str = Field(min_length=3, max_length=8000)
    beneficiary_id: Optional[int] = None


class ExtractBeneficiaryRequest(BaseModel):
    text: str = Field(min_length=3, max_length=2000)


class ExtractRequest(BaseModel):
    text: str = Field(min_length=3, max_length=4000)
    beneficiary_id: Optional[int] = None
    input_method: str = Field(default="text", pattern="^(text|voice)$")


class VisitPatch(BaseModel):
    fields: dict[str, Any] = Field(default_factory=dict)
    beneficiary_id: Optional[int] = None
    confirm_as_reported: list[str] = Field(default_factory=list)
    follow_up_date: Optional[date] = None


class ClarifyRequest(BaseModel):
    answer: str = Field(min_length=1, max_length=2000)
    input_method: str = Field(default="text", pattern="^(text|voice)$")


class SpeakRequest(BaseModel):
    text: str = Field(min_length=1, max_length=2000)
    language: str = Field(default="en", pattern="^(hi|en)$")


class ConfirmRequest(BaseModel):
    confirmed: bool = False  # must be explicitly true


class VerifyRequest(BaseModel):
    verified_by: str = Field(default="ANM", max_length=100)


# --------------------------------------------------------------------------- alerts / referrals / tasks / incentives
class AlertUpdate(BaseModel):
    status: str
    note: Optional[str] = None


class ReferralCreate(BaseModel):
    alert_id: Optional[int] = None
    visit_id: int
    facility: Optional[str] = None
    notes: Optional[str] = None


class ReferralUpdate(BaseModel):
    status: Optional[str] = None
    facility: Optional[str] = None
    notes: Optional[str] = None
    follow_up_notes: Optional[str] = None
    follow_up_date: Optional[date] = None


class TaskCreate(BaseModel):
    beneficiary_id: Optional[int] = None
    title: str = Field(min_length=1, max_length=300)
    due_date: date
    task_type: str = "follow_up"


class IncentiveCreate(BaseModel):
    beneficiary_id: Optional[int] = None
    visit_id: Optional[int] = None
    activity: str = Field(min_length=1, max_length=200)
    activity_date: date
    notes: Optional[str] = None


class IncentiveUpdate(BaseModel):
    status: Optional[str] = None
    notes: Optional[str] = None


class ErrorBody(BaseModel):
    code: str
    message: str
    extra: Optional[dict] = None


class Stamped(BaseModel):
    created_at: Optional[datetime] = None
