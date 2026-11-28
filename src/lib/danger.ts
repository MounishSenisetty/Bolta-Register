// Demo rules based on common ASHA danger-sign training. Must be reviewed by doctors before any real use.
import type { VisitDraft } from './types';

/** Reason codes; empty array means normal. Swelling of the feet alone is deliberately NOT a danger sign. */
export function checkDanger(v: VisitDraft): string[] {
  const r: string[] = [];
  const has = (s: string) => v.symptoms.includes(s as never);
  if ((v.bp_systolic ?? 0) >= 140 || (v.bp_diastolic ?? 0) >= 90) r.push('high_bp');
  for (const s of ['swelling_face_hands', 'bleeding', 'severe_headache', 'blurred_vision', 'fits']) if (has(s)) r.push(s);
  if (v.hb !== null && v.hb < 7) r.push('severe_anaemia');
  if (v.visit_type === 'newborn' && (has('not_feeding') || has('fever') || has('fast_breathing'))) r.push('newborn_danger');
  return r;
}
