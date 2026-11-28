// Fictional sample people, loaded on first run. Dates are relative to today.
import type { Beneficiary } from './types';
import { addDays } from './dates';

export function seedBeneficiaries(today: string): Beneficiary[] {
  return [
    { id: 'b1', name: 'Sunita Devi', nameHi: 'सुनीता देवी', husbandName: 'Ram Prasad', husbandNameHi: 'राम प्रसाद', kind: 'pregnant',
      village: 'Rampur', pregnancyMonth: 7, nextDueDate: today, nextDueReason: 'ANC follow-up' },
    { id: 'b2', name: 'Sunita Devi', nameHi: 'सुनीता देवी', husbandName: 'Mohan Lal', husbandNameHi: 'मोहन लाल', kind: 'pregnant',
      village: 'Rampur', pregnancyMonth: 4, nextDueDate: addDays(today, 10), nextDueReason: 'ANC follow-up' },
    { id: 'b3', name: 'Rekha Kumari', nameHi: 'रेखा कुमारी', husbandName: 'Suresh', husbandNameHi: 'सुरेश', kind: 'mother', village: 'Rampur' },
    { id: 'b4', name: 'Rekha ka baccha', nameHi: 'रेखा का बच्चा', husbandName: 'Suresh', husbandNameHi: 'सुरेश', kind: 'child',
      parentId: 'b3', village: 'Rampur', nextDueDate: today, nextDueReason: 'Penta 1' }, // 6 weeks old
    { id: 'b5', name: 'Pooja Yadav', nameHi: 'पूजा यादव', husbandName: 'Vikas', husbandNameHi: 'विकास', kind: 'pregnant',
      village: 'Rampur', nextDueDate: today, nextDueReason: 'New registration' },
    { id: 'b6', name: 'Anita Devi', nameHi: 'अनीता देवी', husbandName: 'Rajesh', husbandNameHi: 'राजेश', kind: 'mother',
      village: 'Rampur', nextDueDate: addDays(today, 2), nextDueReason: 'PNC visit' },
  ];
}
