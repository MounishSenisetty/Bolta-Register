// The record flow (CLAUDE.md section 6) as a pure reducer: reduce(state, event) -> [state, effects].
// The Record screen runs the effects (speak, call /api/extract, queue, save). No React, no browser APIs.
//
// ponytail: two spec states are folded into their neighbours, because they never wait on their own:
//   CAPTURE_ANSWER = ASK_MISSING (the question waits for her answer), READ_BACK = CONFIRM (the read-back is the confirm question).
import type { AskField, Beneficiary, VisitDraft, VisitType } from './types';
import { matchDoses, nextPncVisit, nextVaccines, pncReason } from './schedule';
import { emptyDraft } from './types';
import { checkDanger } from './danger';
import { matchHusband, matchName } from './match';
import { outOfRange } from './ranges';
import { parseYesNo } from './yesno';
import { addDays, suggestedNextDue } from './dates';
import { ASK, P, buildReadBack, confirmValue, savedPhrase, whichOne, type Phrase } from './phrases';

export type Step = 'IDLE' | 'CAPTURE' | 'EXTRACTING' | 'MATCH_NAME' | 'ASK_MISSING' | 'CONFIRM_VALUE' | 'CONFIRM' | 'SAVED' | 'ALERT';
type RangeKey = 'bp' | 'hb' | 'pregnancy_month' | 'weight_kg' | 'baby_weight_kg' | 'baby_temp';

export const MAX_QUESTIONS = 2;

export interface SaveRecord {
  visitId: string;
  beneficiaryId: string | null;
  newBeneficiary: boolean; // register draft.beneficiary_name as a new person on save
  draft: VisitDraft;
  utterances: string[];
  dangerReasons: string[];
  nextDue: string | null;
  nextDueReason: string | null; // e.g. "ANC follow-up", "PHC referral follow-up"
  nextDueSuggested: boolean;
  confirmed: boolean;
}

export type Effect =
  | { type: 'say'; phrase: Phrase }
  | { type: 'extract'; utterance: string; question?: string; askedField?: AskField; current?: VisitDraft }
  | { type: 'queue'; utterance: string; visitId?: string }
  | { type: 'save'; record: SaveRecord };

export type FlowEvent =
  | { type: 'START'; visitId: string; today: string }
  | { type: 'ANSWER'; text: string }
  | { type: 'EXTRACTED'; draft: VisitDraft; beneficiaries: Beneficiary[] }
  | { type: 'EXTRACT_FAILED'; retry: boolean } // retry: the AI answer was unusable, ask again; else offline -> queue
  | { type: 'PICK'; id: string } // tapped a person button
  | { type: 'SET_FIELDS'; patch: Partial<VisitDraft> } // typed into the review card
  | { type: 'TIMEOUT' }; // 60 s without confirming, or she left the screen

export interface FlowState {
  step: Step;
  visitId: string;
  today: string;
  draft: VisitDraft;
  pool: Beneficiary[];
  beneficiaryId: string | null;
  newBeneficiary: boolean;
  candidates: string[];
  utterances: string[];
  questions: number;
  askField: AskField | null;
  tries: Partial<Record<AskField, number>>;
  rangeField: RangeKey | null;
  okValues: string[]; // out-of-range values she confirmed, e.g. "bp=510/100"
  correcting: boolean;
  resume: Step; // where to go back to if extraction must be retried
  alertRaised: boolean; // an unconfirmed ANM alert was already created
  dangerReasons: string[];
  nextDue: string | null;
  prompt: Phrase | null;
  notice: Phrase | null; // shown above the question when her last answer did not get through
}

export const initialFlow = (): FlowState => ({
  step: 'IDLE', visitId: '', today: '', draft: emptyDraft(), pool: [], beneficiaryId: null, newBeneficiary: false,
  candidates: [], utterances: [], questions: 0, askField: null, tries: {}, rangeField: null, okValues: [],
  correcting: false, resume: 'CAPTURE', alertRaised: false, dangerReasons: [], nextDue: null, prompt: null, notice: null,
});

type Out = [FlowState, Effect[]];

const REQUIRED: Record<VisitType, AskField[]> = {
  ANC: ['beneficiary_name', 'pregnancy_month', 'bp', 'hb'],
  PNC: ['beneficiary_name', 'bp', 'baby_weight_kg'],
  newborn: ['beneficiary_name', 'baby_weight_kg'],
  immunization: ['beneficiary_name', 'vaccines_given'],
  other: ['beneficiary_name'],
};

function isMissing(d: VisitDraft, f: AskField): boolean {
  if (f === 'bp') return d.bp_systolic === null || d.bp_diastolic === null;
  if (f === 'vaccines_given') return d.vaccines_given.filter((v) => v !== 'unknown').length === 0;
  return !d[f];
}

export const requiredMissing = (d: VisitDraft): AskField[] => REQUIRED[d.visit_type ?? 'other'].filter((f) => isMissing(d, f));

/** AI's missing_fields (still empty ones only) merged with the code-checked required fields. */
function withMissing(d: VisitDraft): VisitDraft {
  const empty = (f: string) => {
    const v = (d as unknown as Record<string, unknown>)[f];
    return v === null || v === undefined || (Array.isArray(v) && v.every((x) => x === 'unknown'));
  };
  const req = requiredMissing(d).flatMap((f) => (f === 'bp' ? ['bp_systolic', 'bp_diastolic'] : [f]));
  return { ...d, missing_fields: [...new Set([...d.missing_fields.filter(empty), ...req])] };
}

function rangeIssue(d: VisitDraft, ok: string[]): RangeKey | null {
  for (const f of outOfRange(d)) {
    const key: RangeKey = f === 'bp_systolic' || f === 'bp_diastolic' ? 'bp' : f;
    if (!ok.includes(rangeTag(key, d))) return key;
  }
  return null;
}
const rangeTag = (k: RangeKey, d: VisitDraft) => (k === 'bp' ? `bp=${d.bp_systolic}/${d.bp_diastolic}` : `${k}=${d[k]}`);

// Code, not AI: if the type was not said, take it from who the person is.
const inferType = (b: Beneficiary, d: VisitDraft): VisitType =>
  b.kind === 'pregnant' ? 'ANC' : b.kind === 'mother' ? 'PNC' : d.vaccines_given.length ? 'immunization' : 'other';

const say = (s: FlowState, phrase: Phrase, extra: Effect[] = []): Out => [{ ...s, prompt: phrase, notice: null }, [...extra, { type: 'say', phrase }]];

/** Her answer was empty or not understood: never repeat the question silently. Say so, then ask the same question again. */
const again = (s: FlowState): Out => {
  const q = s.prompt ?? P.unclear;
  return [{ ...s, notice: P.unclear }, [{ type: 'say', phrase: P.unclear }, { type: 'say', phrase: q }]];
};

function attach(s: FlowState, id: string): FlowState {
  const b = s.pool.find((x) => x.id === id);
  if (!b) return s;
  const draft = { ...s.draft, beneficiary_name: s.draft.beneficiary_name ?? b.name, visit_type: s.draft.visit_type ?? inferType(b, s.draft) };
  return { ...s, beneficiaryId: id, candidates: [], draft };
}

const nameHi = (s: FlowState) => s.pool.find((b) => b.id === s.beneficiaryId)?.nameHi;

/** Decide the next question: who -> missing fields (max 2 questions) -> odd values -> read-back. */
function advance(s: FlowState): Out {
  if (!s.beneficiaryId && !s.newBeneficiary) {
    if (!s.draft.beneficiary_name) return say({ ...s, step: 'ASK_MISSING', askField: 'beneficiary_name' }, ASK.beneficiary_name);
    const m = matchName(s.draft.beneficiary_name, s.pool, s.utterances.join(' '));
    if (m.kind === 'one') s = attach(s, m.id);
    else if (m.kind === 'many') {
      return say({ ...s, step: 'MATCH_NAME', candidates: m.ids }, whichOne(s.pool.filter((b) => m.ids.includes(b.id))));
    } else return say({ ...s, step: 'MATCH_NAME', candidates: [] }, P.newRegistration);
  }
  const draft = withMissing(s.draft);
  s = { ...s, draft, askField: null, rangeField: null };
  const next = requiredMissing(draft).find((f) => f !== 'beneficiary_name' && (s.tries[f] ?? 0) < 2);
  if (next && s.questions < MAX_QUESTIONS) {
    return say({ ...s, step: 'ASK_MISSING', askField: next, questions: s.questions + 1 }, ASK[next]);
  }
  const bad = rangeIssue(draft, s.okValues);
  if (bad) return say({ ...s, step: 'CONFIRM_VALUE', rangeField: bad }, confirmValue(bad, draft));
  return say({ ...s, step: 'CONFIRM', correcting: false }, buildReadBack(draft, nameHi(s)));
}

function extract(s: FlowState, text: string, question?: string, askedField?: AskField): Out {
  const first = s.step === 'CAPTURE';
  return [
    { ...s, step: 'EXTRACTING', resume: s.step, utterances: [...s.utterances, text] },
    [{ type: 'extract', utterance: text, question, askedField, current: first ? undefined : s.draft }],
  ];
}

export const REFERRAL_REASON = 'PHC referral follow-up';
const DUE_REASON: Record<VisitType, string | null> = {
  ANC: 'ANC follow-up', PNC: 'PNC visit', newborn: 'Newborn check', immunization: 'Next vaccine', other: null,
};

/**
 * The next due date and why. Any danger sign: follow up tomorrow on the PHC referral (overrides the routine date).
 * Otherwise the date she said, or the demo default for the visit type ("suggested").
 */
export function nextDueFor(d: VisitDraft, today: string, person?: Beneficiary): { date: string | null; reason: string | null; suggested: boolean } {
  if (checkDanger(d).length) return { date: addDays(today, 1), reason: REFERRAL_REASON, suggested: true };
  const none = { date: null, reason: null, suggested: false };
  if (!d.next_due_date && d.visit_type === 'PNC' && person?.deliveryDate) {
    // HBNC: the next home-visit day after delivery (day 3, 7, 14, 21, 28, 42)
    const next = nextPncVisit(person.deliveryDate, today);
    return next ? { date: next.date, reason: pncReason(next.day), suggested: true } : none;
  }
  if (!d.next_due_date && d.visit_type === 'immunization' && person?.dob) {
    // Vaccine schedule: the next age group still not given, counting today's doses
    const before = (person.vaccinesGiven ?? []).map((x) => x.name);
    const next = nextVaccines(person.dob, [...before, ...matchDoses(d.vaccines_given, before)]);
    if (!next) return none;
    return { date: next.date > today ? next.date : addDays(today, 1), reason: next.names.join(', '), suggested: true };
  }
  const date = d.next_due_date ?? suggestedNextDue(d.visit_type, today);
  return { date, reason: date ? DUE_REASON[d.visit_type ?? 'other'] : null, suggested: !d.next_due_date && !!date };
}

function record(s: FlowState, confirmed: boolean): SaveRecord {
  const person = s.pool.find((b) => b.id === s.beneficiaryId);
  const due = confirmed ? nextDueFor(s.draft, s.today, person) : { date: null, reason: null, suggested: false };
  return {
    visitId: s.visitId, beneficiaryId: s.beneficiaryId, newBeneficiary: s.newBeneficiary, draft: s.draft, utterances: s.utterances,
    dangerReasons: checkDanger(s.draft), nextDue: due.date, nextDueReason: due.reason, nextDueSuggested: due.suggested, confirmed,
  };
}

function finish(s: FlowState): Out {
  const rec = record(s, true);
  const alert = rec.dangerReasons.length > 0;
  const saved = savedPhrase(rec.nextDue);
  const effects: Effect[] = [{ type: 'save', record: rec }];
  if (alert) effects.push({ type: 'say', phrase: P.highRisk });
  effects.push({ type: 'say', phrase: saved });
  return [{ ...s, step: alert ? 'ALERT' : 'SAVED', dangerReasons: rec.dangerReasons, nextDue: rec.nextDue, prompt: saved }, effects];
}

/** Safety rule: a danger sign that was heard but never confirmed still reaches the ANM, tagged unconfirmed. */
function raiseUnconfirmed(s: FlowState): Out {
  if (s.alertRaised || ['IDLE', 'SAVED', 'ALERT'].includes(s.step) || !checkDanger(s.draft).length) return [s, []];
  return [{ ...s, alertRaised: true }, [{ type: 'save', record: record(s, false) }]];
}

const words = (t: string) => t.split(/\s+/).filter(Boolean).length;

export function reduce(s: FlowState, e: FlowEvent): Out {
  switch (e.type) {
    case 'START':
      return say({ ...initialFlow(), step: 'CAPTURE', visitId: e.visitId, today: e.today }, P.askVisit);

    case 'TIMEOUT':
      return raiseUnconfirmed(s);

    case 'EXTRACTED': {
      if (s.step !== 'EXTRACTING') return [s, []];
      const tries = { ...s.tries };
      if (s.resume === 'ASK_MISSING' && s.askField && isMissing(e.draft, s.askField)) tries[s.askField] = (tries[s.askField] ?? 0) + 1;
      return advance({ ...s, draft: e.draft, pool: e.beneficiaries, tries });
    }

    case 'EXTRACT_FAILED': {
      if (s.step !== 'EXTRACTING') return [s, []];
      if (e.retry) return again({ ...s, step: s.resume, utterances: s.utterances.slice(0, -1) });
      // Offline: queue everything she said for this visit. If a danger sign is already known, alert the ANM now.
      const [, alertFx] = raiseUnconfirmed({ ...s, step: s.resume });
      const queue: Effect = { type: 'queue', utterance: s.utterances.join('। '), visitId: alertFx.length || s.alertRaised ? s.visitId : undefined };
      return say({ ...initialFlow(), today: s.today }, P.queued, [...alertFx, queue]);
    }

    case 'PICK':
      if (s.step === 'MATCH_NAME' || (s.step === 'ASK_MISSING' && s.askField === 'beneficiary_name')) return advance(attach(s, e.id));
      return [s, []];

    case 'SET_FIELDS':
      if (!['ASK_MISSING', 'CONFIRM_VALUE', 'CONFIRM'].includes(s.step)) return [s, []];
      return advance({ ...s, draft: { ...s.draft, ...e.patch } });

    case 'ANSWER': {
      const text = e.text.trim();
      switch (s.step) {
        case 'CAPTURE':
          return words(text) < 3 ? say(s, P.unclear) : extract(s, text);

        case 'ASK_MISSING':
          return text ? extract(s, text, s.askField ? ASK[s.askField].speak : undefined, s.askField ?? undefined) : again(s);

        case 'MATCH_NAME': {
          if (s.candidates.length) {
            const id = matchHusband(text, s.pool.filter((b) => s.candidates.includes(b.id)));
            return id ? advance(attach(s, id)) : again(s);
          }
          const yn = parseYesNo(text);
          if (yn.kind === 'yes') return advance({ ...s, newBeneficiary: true });
          if (yn.kind === 'no') return advance({ ...s, draft: { ...s.draft, beneficiary_name: null } });
          return again(s);
        }

        case 'CONFIRM_VALUE': {
          const yn = parseYesNo(text);
          const k = s.rangeField;
          if (!k) return advance(s);
          if (yn.kind === 'yes') return advance({ ...s, okValues: [...s.okValues, rangeTag(k, s.draft)] });
          if (yn.kind === 'no') {
            const cleared = k === 'bp' ? { bp_systolic: null, bp_diastolic: null } : { [k]: null };
            return advance({ ...s, draft: { ...s.draft, ...cleared } });
          }
          if (yn.kind === 'correction') return extract(s, text);
          return again(s);
        }

        case 'CONFIRM': {
          if (s.correcting) return text ? extract({ ...s, correcting: false }, text) : again(s);
          const yn = parseYesNo(text);
          if (yn.kind === 'yes') return finish(s);
          if (yn.kind === 'no') return say({ ...s, correcting: true }, P.whatToChange);
          if (yn.kind === 'correction') return extract(s, text);
          return again(s);
        }

        default:
          return [s, []];
      }
    }
  }
}

/** Fields the review card should offer as tap/number inputs: required ones still missing. */
export const manualFields = (s: FlowState) => requiredMissing(s.draft).filter((f) => f !== 'beneficiary_name');
