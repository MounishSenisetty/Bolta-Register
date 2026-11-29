// Demo copy of India's Universal Immunization Programme schedule and the HBNC home-visit days after delivery.
// TODO: replace with the official schedule (MoHFW UIP / HBNC guidelines) before any real use.
// ponytail: JE is given only in endemic districts and is left out; add a district flag when that matters.
import type { Beneficiary } from './types';
import { addDays } from './dates';
import type { Label } from './phrases';

export interface Dose { name: string; base: string; n: number | 'B'; days: number; age: Label }

const AGE: Record<string, Label> = {
  birth: { hi: 'जन्म पर', en: 'At birth' }, w6: { hi: '6 हफ़्ते', en: '6 weeks' }, w10: { hi: '10 हफ़्ते', en: '10 weeks' },
  w14: { hi: '14 हफ़्ते', en: '14 weeks' }, m9: { hi: '9 महीने', en: '9 months' }, m16: { hi: '16–24 महीने', en: '16–24 months' },
};
const d = (name: string, base: string, n: number | 'B', days: number, age: string): Dose => ({ name, base, n, days, age: AGE[age] });

/** Doses in schedule order. `days` = age at which the dose is due. */
export const UIP: Dose[] = [
  d('BCG', 'bcg', 1, 0, 'birth'), d('OPV 0', 'opv', 0, 0, 'birth'), d('Hep B 0', 'hepb', 0, 0, 'birth'),
  d('OPV 1', 'opv', 1, 42, 'w6'), d('Penta 1', 'penta', 1, 42, 'w6'), d('Rota 1', 'rota', 1, 42, 'w6'), d('fIPV 1', 'fipv', 1, 42, 'w6'), d('PCV 1', 'pcv', 1, 42, 'w6'),
  d('OPV 2', 'opv', 2, 70, 'w10'), d('Penta 2', 'penta', 2, 70, 'w10'), d('Rota 2', 'rota', 2, 70, 'w10'),
  d('OPV 3', 'opv', 3, 98, 'w14'), d('Penta 3', 'penta', 3, 98, 'w14'), d('Rota 3', 'rota', 3, 98, 'w14'), d('fIPV 2', 'fipv', 2, 98, 'w14'), d('PCV 2', 'pcv', 2, 98, 'w14'),
  d('MR 1', 'mr', 1, 270, 'm9'), d('PCV booster', 'pcv', 'B', 270, 'm9'), d('Vitamin A 1', 'vita', 1, 270, 'm9'),
  d('MR 2', 'mr', 2, 480, 'm16'), d('DPT booster', 'dpt', 'B', 480, 'm16'), d('OPV booster', 'opv', 'B', 480, 'm16'), d('Vitamin A 2', 'vita', 2, 480, 'm16'),
];

const BASES: [RegExp, string][] = [
  [/^bcg/, 'bcg'], [/^(opv|polio)/, 'opv'], [/^(hepb|hepatitis)/, 'hepb'], [/^penta/, 'penta'], [/^(rota|rvv)/, 'rota'],
  [/^f?ipv/, 'fipv'], [/^pcv/, 'pcv'], [/^(mr|measles|khasra)/, 'mr'], [/^(vita|vitamina)/, 'vita'], [/^dpt/, 'dpt'],
];

/**
 * Schedule doses for the vaccines she named. "Penta 1" -> Penta 1; "OPV" (no number) -> the earliest OPV dose not yet
 * given; "PCV booster" -> the booster. Unknown names are ignored (they stay on the visit as said).
 */
export function matchDoses(said: string[], given: string[] = []): string[] {
  const out: string[] = [];
  for (const raw of said) {
    const key = raw.toLowerCase().replace(/[^a-z0-9]/g, '');
    const base = BASES.find(([re]) => re.test(key))?.[1];
    if (!base) continue;
    const booster = key.includes('booster');
    const num = key.match(/(\d+)$/)?.[1];
    const doses = UIP.filter((x) => x.base === base && !given.includes(x.name) && !out.includes(x.name));
    const dose = booster ? doses.find((x) => x.n === 'B')
      : num !== undefined ? doses.find((x) => x.n === Number(num))
        : doses.find((x) => x.n !== 'B'); // no number: the earliest one still due
    if (dose) out.push(dose.name);
  }
  return out;
}

export type DoseStatus = 'given' | 'due' | 'overdue' | 'upcoming';

/** The vaccination card: every dose with its due date and status. */
export function vaccinationCard(dob: string, given: { name: string; date: string }[], today: string) {
  return UIP.map((dose) => {
    const due = addDays(dob, dose.days);
    const g = given.find((x) => x.name === dose.name);
    const status: DoseStatus = g ? 'given' : due === today ? 'due' : due < today ? 'overdue' : 'upcoming';
    return { ...dose, due, status, givenOn: g?.date };
  });
}

/** The next vaccines still to give: the earliest unfinished age group. null when the schedule is complete. */
export function nextVaccines(dob: string, given: string[]): { date: string; names: string[] } | null {
  const left = UIP.filter((x) => !given.includes(x.name));
  if (!left.length) return null;
  const days = left[0].days;
  return { date: addDays(dob, days), names: left.filter((x) => x.days === days).map((x) => x.name) };
}

/** HBNC home visits after an institutional delivery: day 3, 7, 14, 21, 28, 42. */
export const HBNC_DAYS = [3, 7, 14, 21, 28, 42];

/** The next HBNC visit after `today`, or null once day 42 has passed. */
export function nextPncVisit(deliveryDate: string, today: string): { date: string; day: number } | null {
  for (const day of HBNC_DAYS) {
    const date = addDays(deliveryDate, day);
    if (date > today) return { date, day };
  }
  return null;
}

export const pncReason = (day: number) => `PNC visit (day ${day})`;

/** The child of this mother (newest first), for linking a PNC visit to the baby. */
export const childOf = (mother: Beneficiary, all: Beneficiary[]) =>
  all.filter((b) => b.kind === 'child' && b.parentId === mother.id).sort((a, b) => (b.dob ?? '').localeCompare(a.dob ?? ''))[0];
