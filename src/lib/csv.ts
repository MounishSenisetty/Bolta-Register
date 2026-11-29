// The visit register as CSV, for export (incentive claims, reports). Pure: the screen does the download.
import type { Beneficiary, Visit } from './types';
import { REASON, SYMPTOM, VISIT_TYPE } from './phrases';

const cell = (v: unknown) => {
  const s = v == null ? '' : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const HEADER = ['Date', 'Name', 'Name (Hindi)', 'Husband', 'Visit type', 'Pregnancy month', 'BP', 'Hb', 'Weight (kg)',
  'Baby weight (kg)', 'Baby temperature', 'Symptoms', 'Baby signs', 'Medicines', 'Vaccines', 'Danger signs', 'Confirmed', 'Next due', 'Notes'];

/** One row per visit, oldest first. Starts with a byte-order mark so Excel shows Hindi correctly. */
export function visitsToCsv(visits: Visit[], people: Beneficiary[]): string {
  const rows = [...visits].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map((v) => {
    const b = people.find((p) => p.id === v.beneficiaryId);
    return [
      v.createdAt.slice(0, 10), b?.name ?? v.beneficiary_name ?? '', b?.nameHi ?? '', b?.husbandName ?? '',
      v.visit_type ? VISIT_TYPE[v.visit_type].en : '', v.pregnancy_month,
      v.bp_systolic !== null || v.bp_diastolic !== null ? `${v.bp_systolic ?? '?'}/${v.bp_diastolic ?? '?'}` : '',
      v.hb, v.weight_kg, v.baby_weight_kg, v.baby_temp,
      v.symptoms.map((s) => SYMPTOM[s]?.en ?? s).join('; '), (v.baby_symptoms ?? []).map((s) => SYMPTOM[s]?.en ?? s).join('; '),
      v.medicines.join('; '), v.vaccines_given.filter((x) => x !== 'unknown').join('; '),
      v.dangerReasons.map((r) => REASON[r]?.en ?? r).join('; '), v.confirmed ? 'yes' : 'no', v.next_due_date, v.notes,
    ].map(cell).join(',');
  });
  return '﻿' + [HEADER.join(','), ...rows].join('\r\n') + '\r\n';
}
