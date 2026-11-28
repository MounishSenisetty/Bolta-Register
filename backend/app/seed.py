"""EXPLICIT demonstration-data seeding. Run manually:  python -m app.seed

This is NOT executed on application startup. It refuses to run if demo data already exists.
All rows are inserted into PostgreSQL with is_demo = true. Names/villages are fictional.
"""
import sys
from datetime import timedelta

from sqlalchemy import select

from app.database import SessionLocal
from app.models import Beneficiary, Task
from app.utils.dates import today_ist


def main() -> int:
    today = today_ist()
    with SessionLocal() as db:
        if db.scalar(select(Beneficiary.id).where(Beneficiary.is_demo.is_(True)).limit(1)):
            print("Demo data already present - nothing inserted.")
            return 1

        def add(name, age, husband, village, hh, status="pregnant", edd=None, phone=None, kind="woman",
                parent=None, age_months=None):
            b = Beneficiary(beneficiary_code="TMP", name=name, kind=kind, age=age, age_months=age_months,
                            husband_guardian_name=husband, village=village, household_id=hh, pregnancy_status=status,
                            expected_delivery_date=edd, contact_number=phone, parent_id=parent.id if parent else None,
                            is_demo=True)
            db.add(b)
            db.flush()
            b.beneficiary_code = f"BEN-{b.id:05d}"
            return b

        s1 = add("Sunita Devi", 26, "Ramesh Kumar", "Rampur", "HH-101", edd=today + timedelta(days=75))
        s2 = add("Sunita Devi", 31, "Mahesh Yadav", "Shivpur", "HH-214", edd=today + timedelta(days=120))
        rekha = add("Rekha Kumari", 24, "Suresh Singh", "Rampur", "HH-102", status="postpartum")
        baby = add("Baby of Rekha", None, "Suresh Singh", "Rampur", "HH-102", status="unknown", kind="child",
                   parent=rekha, age_months=3)
        geeta = add("Geeta Devi", 22, "Anil Prasad", "Rampur", "HH-103", edd=today + timedelta(days=150))
        meena = add("Meena Kumari", 28, "Dinesh Rao", "Shivpur", "HH-215", status="not_pregnant")
        add("Kavita Bai", 25, "Vijay Meena", "Shivpur", "HH-216", edd=today + timedelta(days=45), phone="9000000001")

        db.add_all([
            Task(beneficiary_id=geeta.id, task_type="visit", title="Geeta Devi: प्रसव-पूर्व जाँच विज़िट · ANC home visit", due_date=today),
            Task(beneficiary_id=s1.id, task_type="visit", title="Sunita Devi (Rampur): प्रसव-पूर्व जाँच विज़िट · ANC home visit", due_date=today),
            Task(beneficiary_id=baby.id, task_type="visit", title="Baby of Rekha: टीकाकरण जाँच · immunization check", due_date=today),
            Task(beneficiary_id=meena.id, task_type="visit", title="Meena Kumari: घर की विज़िट · household visit", due_date=today - timedelta(days=2)),
            Task(beneficiary_id=s2.id, task_type="visit", title="Sunita Devi (Shivpur): प्रसव-पूर्व जाँच विज़िट · ANC home visit", due_date=today + timedelta(days=3)),
        ])
        db.commit()
        print("Inserted demonstration beneficiaries and tasks (is_demo = true).")
        return 0


if __name__ == "__main__":
    sys.exit(main())
