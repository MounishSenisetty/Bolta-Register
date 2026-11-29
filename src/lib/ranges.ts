import type { VisitDraft } from './types';

export const RANGES = {
  bp_systolic: [70, 250],
  bp_diastolic: [40, 150],
  hb: [3, 18],
  pregnancy_month: [1, 9],
  weight_kg: [0.5, 150],
  baby_weight_kg: [0.5, 6],
} as const;

/** baby_temp is checked separately: it may be said in Celsius or Fahrenheit. */
export type RangeField = keyof typeof RANGES | 'baby_temp';

const tempOk = (t: number) => (t >= 30 && t <= 43) || (t >= 86 && t <= 110);

export const inRange = (field: RangeField, value: number) =>
  field === 'baby_temp' ? tempOk(value) : value >= RANGES[field][0] && value <= RANGES[field][1];

/** Fields that have a value outside the plausible range (nulls are "missing", not out of range). */
export function outOfRange(d: VisitDraft): RangeField[] {
  const fields = [...Object.keys(RANGES), 'baby_temp'] as RangeField[];
  return fields.filter((f) => d[f] != null && !inRange(f, d[f] as number));
}
