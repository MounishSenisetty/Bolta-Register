import { describe, expect, it } from 'vitest';
import { localExtract } from '../localExtract';
import { seedBeneficiaries } from '../seed';
import { emptyDraft, type VisitDraft } from '../types';

const people = seedBeneficiaries('2026-11-28').map(({ name, husbandName }) => ({ name, husbandName }));
const run = (utterance: string, extra: Partial<Parameters<typeof localExtract>[0]> = {}) =>
  localExtract({ utterance, beneficiaries: people, ...extra });
const d = (p: Partial<VisitDraft>): VisitDraft => ({ ...emptyDraft(), ...p });

describe('localExtract (basic mode parser)', () => {
  it('parses the full Sunita sentence', () => {
    const r = run('Sunita Devi ke ghar gayi, saatvan mahina, BP 150 by 100, pairon mein sujan hai, IFA le rahi hai');
    expect(r).toMatchObject({
      beneficiary_name: 'Sunita Devi', visit_type: 'ANC', pregnancy_month: 7,
      bp_systolic: 150, bp_diastolic: 100, symptoms: ['swelling_feet'], medicines: ['IFA'],
    });
    expect(r.missing_fields).toContain('hb'); // Hb not said
  });

  it('out-of-range BP reaches the draft so the flow can ask to confirm it', () => {
    expect(run('Sunita Devi ke ghar gayi, BP 510 by 100')).toMatchObject({ bp_systolic: 510, bp_diastolic: 100 });
  });

  it('child + vaccine: "Rekha ke bachche ko teeka lagaya"', () => {
    const r = run('Rekha ke bachche ko teeka lagaya');
    expect(r.beneficiary_name).toBe('Rekha ka baccha');
    expect(r.visit_type).toBe('immunization');
    expect(r.vaccines_given).toEqual(['unknown']); // vaccine given but not named
    expect(r.missing_fields).toContain('vaccines_given');
  });

  it('husband-only answer "Ram Prasad wali" resolves to his wife', () => {
    expect(run('Ram Prasad wali').beneficiary_name).toBe('Sunita Devi');
    expect(run('Mohan Lal wali Sunita').beneficiary_name).toBe('Sunita Devi');
  });

  it('bare answer fills the asked field and keeps the rest: "Haan, 9 tha"', () => {
    const current = d({ beneficiary_name: 'Sunita Devi', visit_type: 'ANC', pregnancy_month: 7, bp_systolic: 150, bp_diastolic: 100 });
    const r = localExtract({ utterance: 'Haan, 9 tha', askedField: 'hb', current, beneficiaries: people });
    expect(r.hb).toBe(9);
    expect(r).toMatchObject({ beneficiary_name: 'Sunita Devi', pregnancy_month: 7, bp_systolic: 150, bp_diastolic: 100 });
  });

  it('names the vaccine: "Penta 1 diya"', () => {
    const r = run('Penta 1 diya');
    expect(r.vaccines_given).toEqual(['Penta 1']);
    expect(r.visit_type).toBe('immunization');
  });

  it('correction "nahi, BP 110 by 70" replaces only BP over the current record', () => {
    const current = d({ beneficiary_name: 'Anita', visit_type: 'PNC', bp_systolic: 150, bp_diastolic: 100, hb: 11 });
    const r = localExtract({ utterance: 'nahi, BP 110 by 70', current, beneficiaries: people });
    expect(r).toMatchObject({ beneficiary_name: 'Anita', visit_type: 'PNC', bp_systolic: 110, bp_diastolic: 70, hb: 11 });
  });

  it('reads BP in several forms, and Hindi/ordinal months', () => {
    expect(run('BP 140/90').bp_systolic).toBe(140);
    expect(run('BP 140 upar 90').bp_diastolic).toBe(90);
    expect(run('BP 140 बाई 90')).toMatchObject({ bp_systolic: 140, bp_diastolic: 90 });
    expect(run('Sunita, nau mahina').pregnancy_month).toBe(9);
    expect(run('सुनीता, सातवाँ महीना').pregnancy_month).toBe(7);
    expect(run('month 4 chal raha hai').pregnancy_month).toBe(4);
  });

  it('reads the danger symptoms from their synonyms', () => {
    expect(run('chehre mein sujan hai').symptoms).toContain('swelling_face_hands');
    expect(run('khoon aa raha hai').symptoms).toContain('bleeding');
    expect(run('tez sir dard').symptoms).toContain('severe_headache');
    expect(run('aankhon ke aage andhera').symptoms).toContain('blurred_vision');
    expect(run('jhatke aa rahe hain').symptoms).toContain('fits');
    expect(run('bukhar hai').symptoms).toContain('fever');
    expect(run('bacche ko doodh nahi pee raha').symptoms).toContain('not_feeding');
  });
});
