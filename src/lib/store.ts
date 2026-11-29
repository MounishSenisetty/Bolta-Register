// localStorage data. The only module in src/lib allowed to touch browser APIs.
import type { Alert, Beneficiary, ExtractRequest, PendingItem, Visit, VisitDraft, VisitType } from './types';
import type { Lang } from './phrases';
import { emptyDraft } from './types';
import type { SaveRecord } from './flow';
import { checkDanger } from './danger';
import { matchName } from './match';
import { childOf, matchDoses } from './schedule';
import { seedBeneficiaries } from './seed';
import { todayISO } from './dates';

const K = { b: 'br.beneficiaries', v: 'br.visits', a: 'br.alerts', p: 'br.pending' } as const;

const listeners = new Set<() => void>();
/** Re-render hook point; also fires when another tab (e.g. the ANM view) changes the data. */
export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  const onStorage = (e: StorageEvent) => { if (e.key?.startsWith('br.')) fn(); };
  window.addEventListener('storage', onStorage);
  return () => { listeners.delete(fn); window.removeEventListener('storage', onStorage); };
}

function write(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked: keep running */ }
  listeners.forEach((fn) => fn());
}

function read<T>(key: string, fallback: () => T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw !== null) return JSON.parse(raw) as T;
  } catch { /* parse error: fall back */ }
  const v = fallback();
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* ignore */ }
  return v;
}

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8); // works on plain http too

export const getBeneficiaries = () => read<Beneficiary[]>(K.b, () => seedBeneficiaries(todayISO()));
export const getVisits = () => read<Visit[]>(K.v, () => []);
export const getAlerts = () => read<Alert[]>(K.a, () => []);
export const getPending = () => read<PendingItem[]>(K.p, () => []);

const SEEDED_ON = 'br.seededOn';

/** Chosen app language for this device (Hindi by default). */
export const getLang = (): Lang => (read<string>('br.lang', () => 'hi') === 'en' ? 'en' : 'hi');
export const setLang = (l: Lang) => write('br.lang', l);

export function resetDemo(today = todayISO()) {
  write(K.b, seedBeneficiaries(today));
  write(K.v, []);
  write(K.a, []);
  write(K.p, []);
  write(SEEDED_ON, today);
}

/** Demo only: "?reset=1" in the page address resets this device to fresh sample data. Returns true if it reset. */
export function resetDemoFromUrl(url: URL): boolean {
  if (url.searchParams.get('reset') !== '1') return false;
  resetDemo();
  return true;
}

/**
 * Demo only: start each day from fresh sample data, so "due today" really is today and yesterday's test visits
 * and alerts are gone. Runs once per day per device, before the first screen renders. Returns true if it reset.
 */
// ponytail: wipes everything incl. the pending queue; fine for sample data, never do this with real records.
export function resetDemoIfNewDay(today = todayISO()): boolean {
  if (read<string | null>(SEEDED_ON, () => null) === today) return false;
  resetDemo(today);
  return true;
}

export function setAlertSeen(id: string, seen: boolean) {
  write(K.a, getAlerts().map((a) => (a.id === id ? { ...a, seen } : a)));
}

export const addPending = (item: PendingItem) => write(K.p, [...getPending(), item]);

const KIND_FOR: Record<VisitType, Beneficiary['kind']> = { ANC: 'pregnant', PNC: 'mother', newborn: 'child', immunization: 'child', other: 'mother' };

/** Saves (or updates) a visit; creates/updates its ANM alert; on a confirmed visit, updates the person's due date. */
export function saveVisit(rec: SaveRecord, now = new Date()): Visit {
  let people = getBeneficiaries();
  let bId = rec.beneficiaryId;
  const d = rec.draft;
  if (!bId && rec.newBeneficiary && rec.confirmed && d.beneficiary_name) {
    bId = newId();
    people = [...people, { id: bId, name: d.beneficiary_name, nameHi: d.beneficiary_name, husbandName: '', husbandNameHi: '',
      kind: KIND_FOR[d.visit_type ?? 'ANC'], village: '' }];
  }
  const person = people.find((b) => b.id === bId);
  // PNC: the baby is checked with the mother; link the visit so it shows in the baby's history too.
  const childId = d.visit_type === 'PNC' && person ? childOf(person, people)?.id : undefined;
  const visit: Visit = { ...d, next_due_date: rec.nextDue, id: rec.visitId, beneficiaryId: bId ?? '', createdAt: now.toISOString(),
    rawUtterances: rec.utterances, confirmed: rec.confirmed, dangerReasons: rec.dangerReasons, ...(childId ? { childId } : {}) };
  write(K.v, [...getVisits().filter((v) => v.id !== visit.id), visit]);

  if (rec.dangerReasons.length) {
    const alerts = getAlerts();
    const old = alerts.find((a) => a.visitId === visit.id);
    const alert: Alert = { id: old?.id ?? newId(), visitId: visit.id, beneficiaryId: visit.beneficiaryId, reasons: rec.dangerReasons,
      createdAt: old?.createdAt ?? visit.createdAt, unconfirmed: !rec.confirmed, seen: false };
    write(K.a, [...alerts.filter((a) => a.visitId !== visit.id), alert]);
  }
  // ponytail: an unconfirmed alert stays even if the confirmed values turn out normal; the ANM can mark it seen.

  if (rec.confirmed && bId) {
    people = people.map((b) => (b.id !== bId ? b : {
      ...b,
      nextDueDate: rec.nextDue ?? undefined,
      nextDueReason: rec.nextDueReason ?? undefined,
      highRisk: b.highRisk || rec.dangerReasons.length > 0,
      // Vaccines: record today's doses on the child's card (names matched to the schedule)
      ...(d.visit_type === 'immunization' && b.kind === 'child' ? {
        vaccinesGiven: [...(b.vaccinesGiven ?? []),
          ...matchDoses(d.vaccines_given, (b.vaccinesGiven ?? []).map((x) => x.name)).map((name) => ({ name, date: todayISO(now) }))],
      } : {}),
      pregnancyMonth: d.pregnancy_month ?? b.pregnancyMonth,
    }));
  }
  write(K.b, people);
  return visit;
}

let processing = false;

/**
 * Sends queued visits one at a time. Each becomes an unconfirmed visit (she was not there to confirm it);
 * danger signs still raise an unconfirmed ANM alert. Stops at the first network failure. Returns how many were sent.
 */
export async function processPending(
  extract: (req: ExtractRequest) => Promise<VisitDraft>,
  isRetryable: (e: unknown) => boolean,
): Promise<number> {
  if (processing) return 0;
  processing = true;
  let sent = 0;
  try {
    for (let item = getPending()[0]; item; item = getPending()[0]) {
      let draft: VisitDraft;
      try {
        const people = getBeneficiaries();
        draft = await extract({ utterance: item.utterance, beneficiaries: people.map(({ id, name, husbandName }) => ({ id, name, husbandName })) });
      } catch (e) {
        if (!isRetryable(e)) break; // still offline: try again later
        draft = { ...emptyDraft(), notes: item.utterance }; // AI could not read it: keep her words, never drop the visit
      }
      const m = draft.beneficiary_name ? matchName(draft.beneficiary_name, getBeneficiaries(), item.utterance) : { kind: 'none' as const };
      saveVisit({ visitId: item.visitId ?? newId(), beneficiaryId: m.kind === 'one' ? m.id : null, newBeneficiary: false, draft,
        utterances: [item.utterance], dangerReasons: checkDanger(draft), nextDue: null, nextDueReason: null, nextDueSuggested: false, confirmed: false });
      write(K.p, getPending().slice(1));
      sent++;
    }
  } finally {
    processing = false;
  }
  return sent;
}
