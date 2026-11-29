import { describe, expect, it } from 'vitest';
import { REFERRAL_REASON, initialFlow, nextDueFor, reduce, type Effect, type FlowEvent, type FlowState } from '../flow';
import { seedBeneficiaries } from '../seed';
import { emptyDraft, type VisitDraft } from '../types';

const today = '2026-11-28';
const people = seedBeneficiaries(today);
const d = (p: Partial<VisitDraft>): VisitDraft => ({ ...emptyDraft(), ...p });

/** Drives the reducer like the Record screen does; `ai` stands in for /api/extract (Gemini is never called). */
function run(ai: (utterance: string, current?: VisitDraft) => VisitDraft) {
  let s: FlowState = initialFlow();
  const effects: Effect[] = [];
  const send = (e: FlowEvent) => {
    const [next, fx] = reduce(s, e);
    s = next;
    effects.push(...fx);
    for (const f of fx) if (f.type === 'extract') send({ type: 'EXTRACTED', draft: ai(f.utterance, f.current), beneficiaries: people });
  };
  send({ type: 'START', visitId: 'v1', today });
  return {
    send, effects,
    get s() { return s; },
    said: () => effects.filter((e) => e.type === 'say').map((e) => (e as { phrase: { speak: string } }).phrase.speak),
    saves: () => effects.filter((e) => e.type === 'save').map((e) => (e as Extract<Effect, { type: 'save' }>).record),
  };
}

const SUNITA = d({ beneficiary_name: 'Sunita Devi', visit_type: 'ANC', pregnancy_month: 7, bp_systolic: 150, bp_diastolic: 100,
  symptoms: ['swelling_feet'], medicines: ['IFA'], missing_fields: ['hb'] });

describe('record flow', () => {
  it('acceptance 1: which Sunita -> Hb -> read-back -> haan -> HIGH RISK', () => {
    const f = run((u, cur) => (u === '9 tha' ? { ...cur!, hb: 9 } : SUNITA));
    f.send({ type: 'ANSWER', text: 'Sunita Devi ke ghar gayi, saatvan mahina, BP 150 by 100, pairon mein sujan hai, IFA le rahi hai' });
    expect(f.s.step).toBe('MATCH_NAME');
    expect(f.said().at(-1)).toBe('दो सुनीता हैं। राम प्रसाद वाली या मोहन लाल वाली?');
    f.send({ type: 'ANSWER', text: 'Ram Prasad wali' });
    expect(f.s.beneficiaryId).toBe('b1');
    expect(f.s.step).toBe('ASK_MISSING');
    expect(f.said().at(-1)).toBe('Hb टेस्ट हुआ? कितना था?');
    f.send({ type: 'ANSWER', text: '9 tha' });
    expect(f.s.step).toBe('CONFIRM');
    expect(f.said().at(-1)).toContain('सातवाँ महीना, BP 150 बाई 100, Hb 9');
    f.send({ type: 'ANSWER', text: 'haan' });
    expect(f.s.step).toBe('ALERT');
    const [rec] = f.saves();
    // danger sign -> PHC referral follow-up tomorrow, not the routine +30 days
    expect(rec).toMatchObject({ beneficiaryId: 'b1', confirmed: true, dangerReasons: ['high_bp'], nextDue: '2026-11-29', nextDueReason: REFERRAL_REASON });
    expect(f.said()).toContain('ये हाई-रिस्क केस है। आज ही PHC रेफर करें।');
    expect(f.said().at(-1)).toBe('रिकॉर्ड सेव हो गया। अगली जाँच 29 नवंबर को।');
  });

  it('acceptance 2: BP 510 asks to confirm instead of saving; "nahi" clears and asks again', () => {
    const f = run((u, cur) => (u === '9 tha' ? { ...cur!, hb: 9 } : u.startsWith('150') ? { ...cur!, bp_systolic: 150 } : { ...SUNITA, bp_systolic: 510 }));
    f.send({ type: 'ANSWER', text: 'Sunita Devi ke ghar gayi, BP 510 by 100' });
    f.send({ type: 'PICK', id: 'b1' });
    f.send({ type: 'ANSWER', text: '9 tha' });
    expect(f.s.step).toBe('CONFIRM_VALUE');
    expect(f.said().at(-1)).toBe('BP 510 बाई 100 सुना। सही है?');
    expect(f.saves()).toEqual([]);
    f.send({ type: 'ANSWER', text: 'nahi' });
    expect(f.s.step).toBe('ASK_MISSING');
    expect(f.said().at(-1)).toBe('BP कितना था?');
  });

  it('acceptance 3: Rekha ke bachche ko teeka -> child record, asks which vaccine', () => {
    const f = run(() => d({ beneficiary_name: 'Rekha ka baccha', visit_type: 'immunization', vaccines_given: ['unknown'], missing_fields: ['vaccines_given'] }));
    f.send({ type: 'ANSWER', text: 'Rekha ke bachche ko teeka lagaya' });
    expect(f.s.beneficiaryId).toBe('b4');
    expect(f.said().at(-1)).toBe('कौन सा टीका?');
  });

  it('acceptance 4: empty or two-word input asks again', () => {
    const f = run(() => SUNITA);
    f.send({ type: 'ANSWER', text: '' });
    f.send({ type: 'ANSWER', text: 'Sunita Devi' });
    expect(f.s.step).toBe('CAPTURE');
    expect(f.said().slice(-2)).toEqual(['आवाज़ साफ़ नहीं आई, एक बार फिर बोलिए।', 'आवाज़ साफ़ नहीं आई, एक बार फिर बोलिए।']);
  });

  it('an empty or unclear answer is never repeated silently: says so, then asks the same question', () => {
    const f = run(() => SUNITA);
    f.send({ type: 'ANSWER', text: 'Sunita Devi ke ghar gayi, BP 150 by 100' });
    const q = f.s.prompt;
    f.send({ type: 'ANSWER', text: '' });
    expect(f.s.step).toBe('MATCH_NAME');
    expect(f.s.prompt).toBe(q);
    expect(f.s.notice?.speak).toBe('आवाज़ साफ़ नहीं आई, एक बार फिर बोलिए।');
    expect(f.said().slice(-2)).toEqual(['आवाज़ साफ़ नहीं आई, एक बार फिर बोलिए।', q!.speak]);
    f.send({ type: 'ANSWER', text: 'रामप्रसाद वाली' }); // phone mic joins the name
    expect(f.s.beneficiaryId).toBe('b1');
    expect(f.s.notice).toBeNull();
  });

  it('asks at most 2 questions per visit', () => {
    const f = run((_u, cur) => cur ?? d({ beneficiary_name: 'Pooja', visit_type: 'ANC' })); // answers never fill anything
    f.send({ type: 'ANSWER', text: 'Pooja ke ghar gayi aaj' });
    f.send({ type: 'ANSWER', text: 'pata nahi' });
    f.send({ type: 'ANSWER', text: 'pata nahi' });
    expect(f.s.step).toBe('CONFIRM');
    expect(f.s.questions).toBe(2);
    expect(f.s.draft.missing_fields).toEqual(expect.arrayContaining(['pregnancy_month', 'bp_systolic', 'bp_diastolic', 'hb']));
  });

  it('safety rule: a danger sign never confirmed still creates an unconfirmed alert, once', () => {
    const f = run(() => SUNITA);
    f.send({ type: 'ANSWER', text: 'Sunita Devi ke ghar gayi, BP 150 by 100' });
    f.send({ type: 'TIMEOUT' });
    f.send({ type: 'TIMEOUT' });
    expect(f.saves()).toHaveLength(1);
    expect(f.saves()[0]).toMatchObject({ visitId: 'v1', confirmed: false, dangerReasons: ['high_bp'] });
  });

  it('no alert on timeout when nothing dangerous was heard', () => {
    const f = run(() => d({ beneficiary_name: 'Anita', visit_type: 'PNC', bp_systolic: 110, bp_diastolic: 70 }));
    f.send({ type: 'ANSWER', text: 'Anita ke ghar gayi BP 110 by 70' });
    f.send({ type: 'TIMEOUT' });
    expect(f.saves()).toEqual([]);
  });

  it('correction at read-back goes back through extraction', () => {
    const f = run((u, cur) => (u.startsWith('nahi') ? { ...cur!, bp_systolic: 140, bp_diastolic: 90 } : d({ beneficiary_name: 'Anita', visit_type: 'PNC', bp_systolic: 110, bp_diastolic: 70, baby_weight_kg: 3 })));
    f.send({ type: 'ANSWER', text: 'Anita ke ghar gayi BP 110 by 70' });
    expect(f.s.step).toBe('CONFIRM');
    f.send({ type: 'ANSWER', text: 'nahi, BP 140 by 90' });
    expect(f.s.step).toBe('CONFIRM');
    expect(f.said().at(-1)).toContain('BP 140 बाई 90');
  });

  it('offline: queues the utterance and returns to IDLE', () => {
    let s = reduce(initialFlow(), { type: 'START', visitId: 'v1', today })[0];
    s = reduce(s, { type: 'ANSWER', text: 'Pooja ke ghar gayi BP 110 by 70' })[0];
    const [next, fx] = reduce(s, { type: 'EXTRACT_FAILED', retry: false });
    expect(next.step).toBe('IDLE');
    expect(fx).toContainEqual({ type: 'queue', utterance: 'Pooja ke ghar gayi BP 110 by 70', visitId: undefined });
  });

  it('husband name already said: picks that Sunita without asking', () => {
    const f = run(() => SUNITA);
    f.send({ type: 'ANSWER', text: 'Mohan Lal wali Sunita Devi ke ghar gayi, BP 150 by 100' });
    expect(f.s.beneficiaryId).toBe('b2');
    expect(f.said()).not.toContain('दो सुनीता हैं। राम प्रसाद वाली या मोहन लाल वाली?');
    expect(f.s.step).toBe('ASK_MISSING'); // straight on to the missing Hb
  });
});

describe('next due date', () => {
  const today = '2026-11-28';
  it('any danger sign: PHC referral follow-up tomorrow, even if she said a later date', () => {
    expect(nextDueFor(d({ visit_type: 'ANC', bp_systolic: 150, bp_diastolic: 100 }), today))
      .toEqual({ date: '2026-11-29', reason: REFERRAL_REASON, suggested: true });
    expect(nextDueFor(d({ visit_type: 'ANC', hb: 6.5, next_due_date: '2026-12-20' }), today).date).toBe('2026-11-29');
    expect(nextDueFor(d({ visit_type: 'newborn', symptoms: ['fever'] }), today).reason).toBe(REFERRAL_REASON);
  });
  it('no danger: the date she said, or the routine default for the visit type', () => {
    expect(nextDueFor(d({ visit_type: 'ANC', bp_systolic: 110, bp_diastolic: 70 }), today))
      .toEqual({ date: '2026-12-28', reason: 'ANC follow-up', suggested: true });
    expect(nextDueFor(d({ visit_type: 'PNC', next_due_date: '2026-12-02' }), today))
      .toEqual({ date: '2026-12-02', reason: 'PNC visit', suggested: false });
    expect(nextDueFor(d({ visit_type: 'other' }), today)).toEqual({ date: null, reason: null, suggested: false });
  });
});
