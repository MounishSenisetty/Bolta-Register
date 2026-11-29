// Fictional sample people, loaded on first run. Dates are relative to today.
import type { Beneficiary } from './types';
import { addDays } from './dates';
import { UIP, nextVaccines, nextPncVisit, pncReason } from './schedule';

/** A child's record: born `ageDays` ago with the birth doses given; next due = the next vaccine group. */
function child(b: Omit<Beneficiary, 'kind' | 'dob' | 'vaccinesGiven' | 'nextDueDate' | 'nextDueReason'>, today: string, ageDays: number): Beneficiary {
  const dob = addDays(today, -ageDays);
  const vaccinesGiven = UIP.filter((d) => d.days === 0).map((d) => ({ name: d.name, date: dob }));
  const next = nextVaccines(dob, vaccinesGiven.map((v) => v.name));
  return { ...b, kind: 'child', dob, vaccinesGiven, nextDueDate: next?.date, nextDueReason: next?.names.join(', ') };
}

export function seedBeneficiaries(today: string): Beneficiary[] {
  const anitaDelivered = addDays(today, -5);
  const anitaNext = nextPncVisit(anitaDelivered, today)!; // day 7: in 2 days
  return [
    { id: 'b1', name: 'Sunita Devi', nameHi: 'सुनीता देवी', husbandName: 'Ram Prasad', husbandNameHi: 'राम प्रसाद', kind: 'pregnant',
      village: 'Rampur', pregnancyMonth: 7, nextDueDate: today, nextDueReason: 'ANC follow-up' },
    { id: 'b2', name: 'Sunita Devi', nameHi: 'सुनीता देवी', husbandName: 'Mohan Lal', husbandNameHi: 'मोहन लाल', kind: 'pregnant',
      village: 'Rampur', pregnancyMonth: 4, nextDueDate: addDays(today, 10), nextDueReason: 'ANC follow-up' },
    { id: 'b3', name: 'Rekha Kumari', nameHi: 'रेखा कुमारी', husbandName: 'Suresh', husbandNameHi: 'सुरेश', kind: 'mother', village: 'Rampur',
      deliveryDate: addDays(today, -42) }, // HBNC visits done
    child({ id: 'b4', name: 'Rekha ka baccha', nameHi: 'रेखा का बच्चा', husbandName: 'Suresh', husbandNameHi: 'सुरेश', parentId: 'b3', village: 'Rampur' },
      today, 42), // 6 weeks old: 6-week vaccines (Penta 1 …) due today
    { id: 'b5', name: 'Pooja Yadav', nameHi: 'पूजा यादव', husbandName: 'Vikas', husbandNameHi: 'विकास', kind: 'pregnant',
      village: 'Rampur', nextDueDate: today, nextDueReason: 'New registration' },
    { id: 'b6', name: 'Anita Devi', nameHi: 'अनीता देवी', husbandName: 'Rajesh', husbandNameHi: 'राजेश', kind: 'mother',
      village: 'Rampur', deliveryDate: anitaDelivered, nextDueDate: anitaNext.date, nextDueReason: pncReason(anitaNext.day) },
    child({ id: 'b7', name: 'Anita ka baccha', nameHi: 'अनीता का बच्चा', husbandName: 'Rajesh', husbandNameHi: 'राजेश', parentId: 'b6', village: 'Rampur' },
      today, 5), // 5 days old: checked at Anita's PNC visits
  ];
}
