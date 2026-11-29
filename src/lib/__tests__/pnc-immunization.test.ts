import { beforeEach, describe, expect, it } from 'vitest';
import { checkDanger } from '../danger';
import { outOfRange } from '../ranges';
import { matchDoses, nextPncVisit, nextVaccines, vaccinationCard } from '../schedule';
import { initialFlow, nextDueFor, reduce, type Effect, type FlowState } from '../flow';
import { dueTask } from '../phrases';
import { visitsToCsv } from '../csv';
import { seedBeneficiaries } from '../seed';
import { emptyDraft, type Visit, type VisitDraft } from '../types';

const today = '2026-11-28';
const people = seedBeneficiaries(today);
const byId = (id: string) => people.find((b) => b.id === id)!;
const d = (p: Partial<VisitDraft>): VisitDraft => ({ ...emptyDraft(), ...p });

describe('PNC and newborn danger signs', () => {
  it('mother after delivery: fever or foul discharge', () => {
    expect(checkDanger(d({ visit_type: 'PNC', symptoms: ['fever'] }))).toEqual(['postpartum_fever']);
    expect(checkDanger(d({ visit_type: 'ANC', symptoms: ['fever'] }))).toEqual([]); // fever in pregnancy alone: not this rule
    expect(checkDanger(d({ visit_type: 'PNC', symptoms: ['foul_discharge'] }))).toEqual(['foul_discharge']);
  });
  it("the baby's own signs at a PNC visit, and at a newborn visit", () => {
    for (const s of ['jaundice', 'chest_indrawing', 'cold_body', 'not_feeding', 'fast_breathing', 'fever'] as const) {
      expect(checkDanger(d({ visit_type: 'PNC', baby_symptoms: [s] }))).toEqual(['newborn_danger']);
    }
    expect(checkDanger(d({ visit_type: 'newborn', symptoms: ['jaundice'] }))).toEqual(['newborn_danger']);
    expect(checkDanger(d({ visit_type: 'PNC', symptoms: ['dizziness'], baby_symptoms: [] }))).toEqual([]);
  });
  it('baby weight under 2 kg', () => {
    expect(checkDanger(d({ visit_type: 'PNC', baby_weight_kg: 1.8 }))).toEqual(['low_birth_weight']);
    expect(checkDanger(d({ visit_type: 'PNC', baby_weight_kg: 2.5 }))).toEqual([]);
  });
  it('baby too cold or too hot, in Celsius or Fahrenheit', () => {
    expect(checkDanger(d({ visit_type: 'newborn', baby_temp: 35 }))).toEqual(['newborn_temperature']);
    expect(checkDanger(d({ visit_type: 'newborn', baby_temp: 37.6 }))).toEqual(['newborn_temperature']);
    expect(checkDanger(d({ visit_type: 'newborn', baby_temp: 100.4 }))).toEqual(['newborn_temperature']); // 38 °C
    expect(checkDanger(d({ visit_type: 'newborn', baby_temp: 94 }))).toEqual(['newborn_temperature']);   // 34.4 °C
    expect(checkDanger(d({ visit_type: 'newborn', baby_temp: 98.4 }))).toEqual([]);
    expect(checkDanger(d({ visit_type: 'newborn', baby_temp: 36.8 }))).toEqual([]);
  });
  it('odd baby values go to the confirm step', () => {
    expect(outOfRange(d({ baby_weight_kg: 28, baby_temp: 9.86 }))).toEqual(['baby_weight_kg', 'baby_temp']);
    expect(outOfRange(d({ baby_weight_kg: 2.8, baby_temp: 98.6 }))).toEqual([]);
    expect(outOfRange(d({ baby_temp: 37 }))).toEqual([]);
  });
});

describe('vaccine schedule', () => {
  it('matches what she said to schedule doses', () => {
    const birth = ['BCG', 'OPV 0', 'Hep B 0'];
    expect(matchDoses(['Penta 1'], birth)).toEqual(['Penta 1']);
    expect(matchDoses(['OPV'], birth)).toEqual(['OPV 1']); // no number: the next one due
    expect(matchDoses(['polio drops', 'rotavirus', 'pentavalent'], birth)).toEqual(['OPV 1', 'Rota 1', 'Penta 1']);
    expect(matchDoses(['PCV booster', 'Vitamin A'], birth)).toEqual(['PCV booster', 'Vitamin A 1']);
    expect(matchDoses(['OPV', 'OPV'], birth)).toEqual(['OPV 1', 'OPV 2']);
    expect(matchDoses(['TT', 'unknown'], birth)).toEqual([]);
  });
  it("Rekha's baby (6 weeks): birth doses given, 6-week doses due today, later ones upcoming", () => {
    const baby = byId('b4');
    const card = vaccinationCard(baby.dob!, baby.vaccinesGiven!, today);
    const status = (n: string) => card.find((x) => x.name === n)!.status;
    expect([status('BCG'), status('Penta 1'), status('Penta 2'), status('MR 1')]).toEqual(['given', 'due', 'upcoming', 'upcoming']);
    expect(vaccinationCard(baby.dob!, [], today).find((x) => x.name === 'BCG')!.status).toBe('overdue');
    expect(baby.nextDueDate).toBe(today);
    expect(dueTask(baby, people)).toEqual({ hi: 'रेखा के बच्चे का टीका (OPV 1, Penta 1, Rota 1, fIPV 1, PCV 1)', en: "Rekha's baby: OPV 1, Penta 1, Rota 1, fIPV 1, PCV 1" });
  });
  it('next vaccines: the earliest unfinished age group', () => {
    const six = ['BCG', 'OPV 0', 'Hep B 0', 'OPV 1', 'Penta 1', 'Rota 1', 'fIPV 1', 'PCV 1'];
    expect(nextVaccines('2026-10-17', six)).toEqual({ date: '2026-12-26', names: ['OPV 2', 'Penta 2', 'Rota 2'] });
  });
});

describe('next due date with the schedules', () => {
  it('PNC: the next HBNC visit day after delivery', () => {
    const anita = byId('b6'); // delivered 5 days ago
    expect(nextPncVisit(anita.deliveryDate!, today)).toEqual({ date: '2026-11-30', day: 7 });
    expect(nextDueFor(d({ visit_type: 'PNC', bp_systolic: 110, bp_diastolic: 70, baby_weight_kg: 3 }), today, anita))
      .toEqual({ date: '2026-11-30', reason: 'PNC visit (day 7)', suggested: true });
    expect(dueTask(anita, people).hi).toBe('अनीता का PNC विज़िट (दिन 7)');
    expect(nextPncVisit('2026-10-01', today)).toBeNull(); // past day 42
  });
  it('immunization: the next age group, counting today\'s doses', () => {
    const baby = byId('b4');
    const all6 = ['OPV 1', 'Penta 1', 'Rota 1', 'fIPV 1', 'PCV 1'];
    expect(nextDueFor(d({ visit_type: 'immunization', vaccines_given: all6 }), today, baby))
      .toEqual({ date: '2026-12-26', reason: 'OPV 2, Penta 2, Rota 2', suggested: true });
    // only Penta 1 given: the rest of the 6-week doses are still due -> tomorrow, not today
    expect(nextDueFor(d({ visit_type: 'immunization', vaccines_given: ['Penta 1'] }), today, baby))
      .toEqual({ date: '2026-11-29', reason: 'OPV 1, Rota 1, fIPV 1, PCV 1', suggested: true });
  });
  it('a danger sign still means referral follow-up tomorrow', () => {
    expect(nextDueFor(d({ visit_type: 'PNC', baby_weight_kg: 1.7 }), today, byId('b6')).reason).toBe('PHC referral follow-up');
  });
});

describe('PNC visit flow', () => {
  it("asks for the baby's weight when she did not say it", () => {
    let s: FlowState = initialFlow();
    const said: string[] = [];
    const send = (e: Parameters<typeof reduce>[1]) => {
      const [n, fx] = reduce(s, e); s = n;
      for (const f of fx as Effect[]) if (f.type === 'say') said.push(f.phrase.speak);
      for (const f of fx as Effect[]) if (f.type === 'extract') send({ type: 'EXTRACTED', draft: d({ beneficiary_name: 'Anita Devi', visit_type: 'PNC', bp_systolic: 110, bp_diastolic: 70 }), beneficiaries: people });
    };
    send({ type: 'START', visitId: 'v1', today });
    send({ type: 'ANSWER', text: 'Anita Devi ke ghar gayi BP 110 by 70' });
    expect(s.step).toBe('ASK_MISSING');
    expect(said.at(-1)).toBe('बच्चे का वज़न कितना है?');
  });
});

describe('store: vaccine card and PNC link', () => {
  const mem = new Map<string, string>();
  beforeEach(() => {
    mem.clear();
    Object.assign(globalThis, { localStorage: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) } });
  });
  it("records today's doses on the child and links a PNC visit to the baby", async () => {
    const store = await import('../store');
    store.resetDemoIfNewDay(today);
    const base = { newBeneficiary: false, utterances: ['...'], dangerReasons: [], nextDueSuggested: true, confirmed: true };
    store.saveVisit({ ...base, visitId: 'v1', beneficiaryId: 'b4', draft: d({ visit_type: 'immunization', vaccines_given: ['Penta 1', 'OPV'] }),
      nextDue: '2026-11-29', nextDueReason: 'Rota 1, fIPV 1, PCV 1' }, new Date('2026-11-28T10:00:00'));
    const baby = store.getBeneficiaries().find((b) => b.id === 'b4')!;
    expect(baby.vaccinesGiven!.slice(-2)).toEqual([{ name: 'Penta 1', date: '2026-11-28' }, { name: 'OPV 1', date: '2026-11-28' }]);
    store.saveVisit({ ...base, visitId: 'v2', beneficiaryId: 'b6', draft: d({ visit_type: 'PNC', baby_weight_kg: 3 }),
      nextDue: '2026-11-30', nextDueReason: 'PNC visit (day 7)' });
    expect(store.getVisits().find((v) => v.id === 'v2')!.childId).toBe('b7');
  });
});

describe('CSV export', () => {
  it('one row per visit, quoted where needed, Hindi names kept, with a byte-order mark', () => {
    const v: Visit = { ...d({ visit_type: 'PNC', bp_systolic: 150, bp_diastolic: 100, baby_weight_kg: 1.8, symptoms: ['fever'],
      medicines: ['IFA', 'Calcium'], notes: 'said "ok", fine' }), id: 'v1', beneficiaryId: 'b6', createdAt: '2026-11-28T10:00:00Z',
      rawUtterances: [], confirmed: true, dangerReasons: ['high_bp', 'postpartum_fever', 'low_birth_weight'] };
    const csv = visitsToCsv([v], people);
    const [header, row] = csv.slice(1).trim().split('\r\n');
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(header.split(',')[0]).toBe('Date');
    expect(row).toBe('2026-11-28,Anita Devi,अनीता देवी,Rajesh,PNC (after delivery),,150/100,,,1.8,,fever,,IFA; Calcium,,High BP (140/90 or more); Fever after delivery; Baby weight under 2 kg,yes,,"said ""ok"", fine"');
  });
});
