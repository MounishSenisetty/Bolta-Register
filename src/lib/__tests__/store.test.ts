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
const { getAlerts, getBeneficiaries, getVisits, resetDemoIfNewDay } = await import('../store');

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
