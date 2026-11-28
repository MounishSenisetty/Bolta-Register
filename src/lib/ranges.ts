import type { VisitDraft } from './types';

export const RANGES = {
  bp_systolic: [70, 250],
  bp_diastolic: [40, 150],
  hb: [3, 18],
  pregnancy_month: [1, 9],
  weight_kg: [0.5, 150],
} as const;

export type RangeField = keyof typeof RANGES;

export const inRange = (field: RangeField, value: number) => value >= RANGES[field][0] && value <= RANGES[field][1];

/** Fields that have a value outside the plausible range (nulls are "missing", not out of range). */
export function outOfRange(d: VisitDraft): RangeField[] {
  return (Object.keys(RANGES) as RangeField[]).filter((f) => d[f] !== null && !inRange(f, d[f] as number));
}
