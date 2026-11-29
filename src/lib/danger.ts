// Demo rules based on common ASHA danger-sign training. Must be reviewed by doctors before any real use.
import type { Symptom, VisitDraft } from './types';

/** HBNC newborn danger signs (in the baby's own symptoms). */
const NEWBORN_SIGNS: Symptom[] = ['not_feeding', 'fever', 'fast_breathing', 'fits', 'jaundice', 'chest_indrawing', 'cold_body'];

/** Baby temperature in Celsius. ASHAs say either scale; above 45 can only be Fahrenheit. */
export const tempC = (t: number) => (t > 45 ? ((t - 32) * 5) / 9 : t);

/** Reason codes; empty array means normal. Swelling of the feet alone is deliberately NOT a danger sign. */
export function checkDanger(v: VisitDraft): string[] {
  const r: string[] = [];
  const has = (s: Symptom) => v.symptoms.includes(s);
  if ((v.bp_systolic ?? 0) >= 140 || (v.bp_diastolic ?? 0) >= 90) r.push('high_bp');
  for (const s of ['swelling_face_hands', 'bleeding', 'severe_headache', 'blurred_vision', 'fits'] as const) if (has(s)) r.push(s);
  if (v.hb !== null && v.hb < 7) r.push('severe_anaemia');
  // Mother after delivery
  if (v.visit_type === 'PNC' && has('fever')) r.push('postpartum_fever');
  if (has('foul_discharge')) r.push('foul_discharge');
  // The newborn: her signs at a newborn visit, the baby's own signs at a PNC visit
  const baby = v.visit_type === 'newborn' ? v.symptoms : (v.baby_symptoms ?? []);
  if (baby.some((s) => NEWBORN_SIGNS.includes(s))) r.push('newborn_danger');
  if (v.baby_weight_kg != null && v.baby_weight_kg < 2) r.push('low_birth_weight');
  if (v.baby_temp != null) {
    const c = tempC(v.baby_temp);
    if (c < 35.5 || c >= 37.5) r.push('newborn_temperature');
  }
  return r;
}
