from datetime import date, datetime
from typing import Optional

from sqlalchemy import (
    Boolean, CheckConstraint, Date, DateTime, ForeignKey, Integer, Numeric, String, Text,
    UniqueConstraint, func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app import constants as C
from app.database import Base


def _in(col: str, values) -> str:
    return f"{col} IN ({', '.join(repr(v) for v in values)})"


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class Beneficiary(Base, TimestampMixin):
    __tablename__ = "beneficiaries"
    __table_args__ = (
        CheckConstraint(_in("kind", C.BENEFICIARY_KINDS), name="ck_beneficiary_kind"),
        CheckConstraint(_in("pregnancy_status", C.PREGNANCY_STATUSES), name="ck_beneficiary_preg"),
    )
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    beneficiary_code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False, index=True)
    kind: Mapped[str] = mapped_column(String(16), nullable=False, default="woman")
    age: Mapped[Optional[int]] = mapped_column(Integer)  # years (women)
    age_months: Mapped[Optional[int]] = mapped_column(Integer)  # months (children)
    husband_guardian_name: Mapped[Optional[str]] = mapped_column(String(200))
    village: Mapped[Optional[str]] = mapped_column(String(200))
    household_id: Mapped[Optional[str]] = mapped_column(String(64), index=True)
    contact_number: Mapped[Optional[str]] = mapped_column(String(20))
    pregnancy_status: Mapped[str] = mapped_column(String(16), nullable=False, default="unknown")
    expected_delivery_date: Mapped[Optional[date]] = mapped_column(Date)
    parent_id: Mapped[Optional[int]] = mapped_column(ForeignKey("beneficiaries.id", ondelete="SET NULL"))
    registration_date: Mapped[date] = mapped_column(Date, server_default=func.current_date(), nullable=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")

    visits = relationship("Visit", back_populates="beneficiary", order_by="Visit.visit_datetime.desc()")


class Visit(Base, TimestampMixin):
    __tablename__ = "visits"
    __table_args__ = (CheckConstraint(_in("confirmation_status", C.CONFIRMATION_STATUSES), name="ck_visit_status"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    beneficiary_id: Mapped[Optional[int]] = mapped_column(ForeignKey("beneficiaries.id", ondelete="RESTRICT"), index=True)
    visit_type: Mapped[Optional[str]] = mapped_column(String(32), index=True)
    visit_datetime: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    raw_text: Mapped[str] = mapped_column(Text, nullable=False)
    confirmation_status: Mapped[str] = mapped_column(String(24), nullable=False, default="draft", index=True)
    # Working record (validated extraction as JSON) and analysis state
    extraction: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    original_values: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    corrected_fields: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    confirmed_fields: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    flags: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    missing: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    questions: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    candidates: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    clarifications: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    clarification_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    risk_level: Mapped[str] = mapped_column(String(24), nullable=False, default="not_assessed", index=True)
    risk_summary: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    follow_up_date: Mapped[Optional[date]] = mapped_column(Date)
    finalized_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    verified_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    verified_by: Mapped[Optional[str]] = mapped_column(String(100))

    beneficiary = relationship("Beneficiary", back_populates="visits")
    observations = relationship("VisitObservation", back_populates="visit", cascade="all, delete-orphan")
    alerts = relationship("Alert", back_populates="visit")


class VisitObservation(Base):
    """Normalised, queryable rows mirroring the visit's extracted fields."""

    __tablename__ = "visit_observations"
    __table_args__ = (UniqueConstraint("visit_id", "field", name="uq_obs_visit_field"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    visit_id: Mapped[int] = mapped_column(ForeignKey("visits.id", ondelete="CASCADE"), nullable=False, index=True)
    field: Mapped[str] = mapped_column(String(64), nullable=False)
    value: Mapped[Optional[dict]] = mapped_column(JSONB)  # {"v": <value>}
    status: Mapped[str] = mapped_column(String(24), nullable=False)  # reported|uncertain|needs_verification|confirmed_as_reported|negated|missing
    original_value: Mapped[Optional[str]] = mapped_column(String(200))
    corrected: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    visit = relationship("Visit", back_populates="observations")


class Alert(Base, TimestampMixin):
    __tablename__ = "alerts"
    __table_args__ = (
        CheckConstraint(_in("status", C.ALERT_STATUSES), name="ck_alert_status"),
        UniqueConstraint("visit_id", "rule_id", name="uq_alert_visit_rule"),
    )
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    visit_id: Mapped[int] = mapped_column(ForeignKey("visits.id", ondelete="CASCADE"), nullable=False, index=True)
    beneficiary_id: Mapped[Optional[int]] = mapped_column(ForeignKey("beneficiaries.id", ondelete="RESTRICT"), index=True)
    rule_id: Mapped[str] = mapped_column(String(64), nullable=False)
    label: Mapped[str] = mapped_column(String(200), nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="provisional", index=True)
    evidence: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    guidance: Mapped[str] = mapped_column(Text, nullable=False)
    note: Mapped[Optional[str]] = mapped_column(Text)
    reviewed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))

    visit = relationship("Visit", back_populates="alerts")
    beneficiary = relationship("Beneficiary")
    referrals = relationship("Referral", back_populates="alert")


class Referral(Base, TimestampMixin):
    __tablename__ = "referrals"
    __table_args__ = (CheckConstraint(_in("status", C.REFERRAL_STATUSES), name="ck_referral_status"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    alert_id: Mapped[Optional[int]] = mapped_column(ForeignKey("alerts.id", ondelete="SET NULL"), index=True)
    visit_id: Mapped[int] = mapped_column(ForeignKey("visits.id", ondelete="CASCADE"), nullable=False, index=True)
    beneficiary_id: Mapped[int] = mapped_column(ForeignKey("beneficiaries.id", ondelete="RESTRICT"), nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="initiated")
    facility: Mapped[Optional[str]] = mapped_column(String(200))
    notes: Mapped[Optional[str]] = mapped_column(Text)
    follow_up_notes: Mapped[Optional[str]] = mapped_column(Text)
    follow_up_date: Mapped[Optional[date]] = mapped_column(Date)

    alert = relationship("Alert", back_populates="referrals")
    beneficiary = relationship("Beneficiary")


class Task(Base, TimestampMixin):
    __tablename__ = "tasks"
    __table_args__ = (CheckConstraint(_in("status", C.TASK_STATUSES), name="ck_task_status"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    beneficiary_id: Mapped[Optional[int]] = mapped_column(ForeignKey("beneficiaries.id", ondelete="CASCADE"), index=True)
    visit_id: Mapped[Optional[int]] = mapped_column(ForeignKey("visits.id", ondelete="SET NULL"), index=True)
    task_type: Mapped[str] = mapped_column(String(32), nullable=False, default="visit")  # visit|follow_up|other
    title: Mapped[str] = mapped_column(String(300), nullable=False)
    due_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="pending", index=True)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))

    beneficiary = relationship("Beneficiary")


class IncentiveRecord(Base, TimestampMixin):
    __tablename__ = "incentive_records"
    __table_args__ = (CheckConstraint(_in("status", C.INCENTIVE_STATUSES), name="ck_incentive_status"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    beneficiary_id: Mapped[Optional[int]] = mapped_column(ForeignKey("beneficiaries.id", ondelete="SET NULL"), index=True)
    visit_id: Mapped[Optional[int]] = mapped_column(ForeignKey("visits.id", ondelete="SET NULL"), index=True)
    activity: Mapped[str] = mapped_column(String(200), nullable=False)
    activity_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="recorded")
    amount: Mapped[Optional[float]] = mapped_column(Numeric(10, 2))  # null unless configured
    notes: Mapped[Optional[str]] = mapped_column(Text)

    beneficiary = relationship("Beneficiary")


class AuditLog(Base):
    __tablename__ = "audit_logs"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    entity_type: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    entity_id: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    action: Mapped[str] = mapped_column(String(48), nullable=False)
    actor: Mapped[str] = mapped_column(String(32), nullable=False, default="asha")
    before: Mapped[Optional[dict]] = mapped_column(JSONB)
    after: Mapped[Optional[dict]] = mapped_column(JSONB)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
