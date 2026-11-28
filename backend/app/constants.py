from enum import Enum


class VisitType(str, Enum):
    ANC = "ANC"
    PNC = "PNC"
    IMMUNIZATION = "IMMUNIZATION"
    NEWBORN = "NEWBORN"
    HOME_VISIT = "HOME_VISIT"
    OTHER = "OTHER"


class VisitSubject(str, Enum):
    MOTHER = "mother"
    CHILD = "child"


class Symptom(str, Enum):
    SWELLING_FACE = "swelling_face"
    SWELLING_HANDS = "swelling_hands"
    SWELLING_FEET = "swelling_feet"
    BLEEDING = "bleeding"
    SEVERE_HEADACHE = "severe_headache"
    BLURRED_VISION = "blurred_vision"
    CONVULSIONS = "convulsions"
    NEWBORN_NOT_FEEDING = "newborn_not_feeding"
    NEWBORN_FEVER = "newborn_fever"
    NEWBORN_FAST_BREATHING = "newborn_fast_breathing"


SYMPTOM_VALUES = [s.value for s in Symptom]

CONFIRMATION_STATUSES = ("draft", "incomplete", "pending_confirmation", "confirmed")
ALERT_STATUSES = ("provisional", "confirmed", "reviewed", "resolved")
REFERRAL_STATUSES = ("initiated", "in_transit", "reached_facility", "admitted", "completed", "cancelled")
TASK_STATUSES = ("pending", "completed")
INCENTIVE_STATUSES = ("recorded", "claimed", "approved", "paid", "rejected")
BENEFICIARY_KINDS = ("woman", "child")
PREGNANCY_STATUSES = ("pregnant", "not_pregnant", "postpartum", "unknown")
