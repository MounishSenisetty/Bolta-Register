import { describe, expect, it } from 'vitest';
import { checkDanger } from '../danger';
import { inRange, outOfRange } from '../ranges';
import { emptyDraft, type VisitDraft } from '../types';

const d = (p: Partial<VisitDraft>): VisitDraft => ({ ...emptyDraft(), ...p });

describe('checkDanger', () => {
  it('flags high BP on systolic or diastolic', () => {
    expect(checkDanger(d({ bp_systolic: 140, bp_diastolic: 80 }))).toEqual(['high_bp']);
    expect(checkDanger(d({ bp_systolic: 120, bp_diastolic: 90 }))).toEqual(['high_bp']);
    expect(checkDanger(d({ bp_systolic: 139, bp_diastolic: 89 }))).toEqual([]);
  });
  it.each(['swelling_face_hands', 'bleeding', 'severe_headache', 'blurred_vision', 'fits'] as const)('flags %s', (s) => {
    expect(checkDanger(d({ symptoms: [s] }))).toEqual([s]);
  });
  it('flags severe anaemia below 7 only', () => {
    expect(checkDanger(d({ hb: 6.5 }))).toEqual(['severe_anaemia']);
    expect(checkDanger(d({ hb: 7 }))).toEqual([]);
    expect(checkDanger(d({ hb: null }))).toEqual([]);
  });
  it('flags newborn danger only for newborn visits', () => {
    for (const s of ['not_feeding', 'fever', 'fast_breathing'] as const) {
      expect(checkDanger(d({ visit_type: 'newborn', symptoms: [s] }))).toEqual(['newborn_danger']);
    }
    expect(checkDanger(d({ visit_type: 'ANC', symptoms: ['fever'] }))).toEqual([]);
  });
  it('feet swelling alone is normal', () => {
    expect(checkDanger(d({ visit_type: 'ANC', symptoms: ['swelling_feet'] }))).toEqual([]);
  });
  it('Sunita case is high risk because of BP', () => {
    const sunita = d({ visit_type: 'ANC', pregnancy_month: 7, bp_systolic: 150, bp_diastolic: 100, hb: 9,
      symptoms: ['swelling_feet'], medicines: ['IFA'] });
    expect(checkDanger(sunita)).toEqual(['high_bp']);
  });
});

describe('ranges', () => {
  it('accepts in-range values', () => {
    expect(inRange('bp_systolic', 150)).toBe(true);
    expect(inRange('hb', 9)).toBe(true);
    expect(inRange('pregnancy_month', 9)).toBe(true);
    expect(inRange('weight_kg', 0.5)).toBe(true);
    expect(outOfRange(d({ bp_systolic: 150, bp_diastolic: 100, hb: 9, pregnancy_month: 7, weight_kg: 55 }))).toEqual([]);
  });
  it('rejects out-of-range values and ignores missing ones', () => {
    expect(outOfRange(d({ bp_systolic: 510, bp_diastolic: 100 }))).toEqual(['bp_systolic']);
    expect(outOfRange(d({ bp_diastolic: 30, hb: 25, pregnancy_month: 12, weight_kg: 200 })))
      .toEqual(['bp_diastolic', 'hb', 'pregnancy_month', 'weight_kg']);
    expect(outOfRange(emptyDraft())).toEqual([]);
  });
});

describe('Gemini response schema', () => {
  it('uses anyOf instead of type arrays and has no $schema', async () => {
    const { visitDraftJsonSchema } = await import('../schema');
    const s = JSON.stringify(visitDraftJsonSchema());
    expect(s).not.toContain('$schema');
    expect(s).not.toMatch(/"type":\[/);
    expect(s).toContain('"anyOf":[{"type":"number"},{"type":"null"}]');
  });
});
