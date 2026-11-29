import type { VisitType } from './types';

const pad = (n: number) => String(n).padStart(2, '0');

/** Local calendar date as YYYY-MM-DD. */
export const todayISO = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function addDays(iso: string, n: number): string {
  const d = new Date(iso + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return todayISO(d);
}

/** Whole days from `from` to `to` (negative if `to` is earlier). */
export const daysBetween = (from: string, to: string) =>
  Math.round((new Date(to + 'T00:00:00').getTime() - new Date(from + 'T00:00:00').getTime()) / 86_400_000);

/** "5 दिसंबर" */
export const formatDateHi = (iso: string) =>
  new Intl.DateTimeFormat('hi-IN', { day: 'numeric', month: 'long' }).format(new Date(iso + 'T00:00:00'));

/** "शनिवार, 29 नवंबर" */
export const formatLongHi = (iso: string) =>
  new Intl.DateTimeFormat('hi-IN', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(iso + 'T00:00:00'));

/** "Sunday, 29 November" */
export const formatLongEn = (iso: string) =>
  new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(iso + 'T00:00:00'));

/** "5 Dec" */
export const formatDateEn = (iso: string) =>
  new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' }).format(new Date(iso + 'T00:00:00'));

// TODO: replace with the official schedule
const SUGGESTED_DAYS: Record<VisitType, number | null> = { ANC: 30, PNC: 7, newborn: 7, immunization: 28, other: null };

/** Demo default next due date when she did not say one. */
export function suggestedNextDue(type: VisitType | null, today: string): string | null {
  const days = type ? SUGGESTED_DAYS[type] : null;
  return days === null ? null : addDays(today, days);
}
