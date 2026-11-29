import { beforeEach, describe, expect, it } from 'vitest';

// store.ts is the one lib module that uses browser storage: give it an in-memory localStorage.
const mem = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  },
});
const { getAlerts, getBeneficiaries, getVisits, resetDemoFromUrl, resetDemoIfNewDay, saveVisit } = await import('../store');
const { REFERRAL_REASON } = await import('../flow');
const { dueTask } = await import('../phrases');
const { emptyDraft } = await import('../types');

describe('daily demo reset', () => {
  beforeEach(() => mem.clear());

  it('first open: loads sample data due today', () => {
    expect(resetDemoIfNewDay('2026-11-28')).toBe(true);
    expect(getBeneficiaries().find((b) => b.id === 'b1')?.nextDueDate).toBe('2026-11-28');
  });

  it('same day: keeps her visits and alerts', () => {
    resetDemoIfNewDay('2026-11-28');
    mem.set('br.visits', JSON.stringify([{ id: 'v1' }]));
    expect(resetDemoIfNewDay('2026-11-28')).toBe(false);
    expect(getVisits()).toHaveLength(1);
  });

  it('next day: fresh sample data, yesterday cleared, due dates move to today', () => {
    resetDemoIfNewDay('2026-11-28');
    mem.set('br.visits', JSON.stringify([{ id: 'v1' }]));
    mem.set('br.alerts', JSON.stringify([{ id: 'a1' }]));
    expect(resetDemoIfNewDay('2026-11-29')).toBe(true);
    expect(getVisits()).toEqual([]);
    expect(getAlerts()).toEqual([]);
    expect(getBeneficiaries().find((b) => b.id === 'b1')?.nextDueDate).toBe('2026-11-29');
  });
});

describe('saving a high-risk visit', () => {
  beforeEach(() => mem.clear());
  it('sets the person due tomorrow for the PHC referral follow-up', () => {
    resetDemoIfNewDay('2026-11-28');
    saveVisit({ visitId: 'v1', beneficiaryId: 'b1', newBeneficiary: false, utterances: ['...'],
      draft: { ...emptyDraft(), beneficiary_name: 'Sunita Devi', visit_type: 'ANC', bp_systolic: 150, bp_diastolic: 100 },
      dangerReasons: ['high_bp'], nextDue: '2026-11-29', nextDueReason: REFERRAL_REASON, nextDueSuggested: true, confirmed: true });
    const sunita = getBeneficiaries().find((b) => b.id === 'b1')!;
    expect(sunita).toMatchObject({ nextDueDate: '2026-11-29', nextDueReason: 'PHC referral follow-up', highRisk: true });
    expect(dueTask(sunita, getBeneficiaries())).toEqual({ hi: 'सुनीता का PHC रेफरल फॉलो-अप', en: 'Sunita: PHC referral follow-up' });
  });
});

describe('demo reset link', () => {
  beforeEach(() => mem.clear());
  it('?reset=1 on any page resets this device; anything else leaves the data alone', () => {
    resetDemoIfNewDay('2026-11-28');
    mem.set('br.visits', JSON.stringify([{ id: 'v1' }]));
    mem.set('br.lang', JSON.stringify('en'));
    expect(resetDemoFromUrl(new URL('https://bolta-register.vercel.app/anm?reset=0'))).toBe(false);
    expect(resetDemoFromUrl(new URL('https://bolta-register.vercel.app/'))).toBe(false);
    expect(getVisits()).toHaveLength(1);
    expect(resetDemoFromUrl(new URL('https://bolta-register.vercel.app/record?reset=1'))).toBe(true);
    expect(getVisits()).toEqual([]);
    expect(getBeneficiaries()).toHaveLength(7);
    expect(mem.get('br.lang')).toBe(JSON.stringify('en')); // the language choice survives a reset
  });
});
