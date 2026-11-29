import { useState, type ReactNode } from 'react';
import { Activity, Baby, CalendarDays, Droplet, HeartPulse, House, NotebookText, PenLine, Pill, Scale, Syringe, Thermometer, TriangleAlert, User, type LucideIcon } from 'lucide-react';
import type { AskField, Beneficiary, VisitDraft } from '../lib/types';
import { nextVaccines } from '../lib/schedule';
import { SYMPTOM, UI, VISIT_TYPE, type Label, pri, sec, dueReasonLabel } from '../lib/phrases';
import { formatDateEn, formatDateHi } from '../lib/dates';
import { REFERRAL_REASON, nextDueFor } from '../lib/flow';
import { checkDanger } from '../lib/danger';

/** One big number (month, BP, Hb). Red when that value triggered a danger rule. */
function Tile({ icon: Icon, label, value, danger }: { icon: LucideIcon; label: Label; value: string | number | null; danger?: boolean }) {
  const cls = value === null ? 'bg-slate-50 text-slate-400' : danger ? 'bg-red-50 text-red-700 ring-2 ring-red-300' : 'bg-brand-50 text-ink';
  return (
    <div className={'rounded-2xl p-2 text-center ' + cls}>
      <div className="flex items-center justify-center gap-1 text-sm font-bold leading-tight">
        <Icon size={16} aria-hidden="true" className={danger ? '' : 'text-brand-600'} />{pri(label)}
      </div>
      <div className="text-xs font-semibold opacity-70">{sec(label)}</div>
      <div className="mt-1 flex items-center justify-center gap-1 text-2xl font-extrabold tabular-nums leading-tight">
        {value ?? '?'}{danger && <TriangleAlert size={18} aria-label="danger" />}
      </div>
    </div>
  );
}

const VACCINES = ['BCG', 'OPV', 'Hep B', 'Penta 1', 'Penta 2', 'Penta 3', 'Rota', 'PCV', 'MR', 'TT'];

function Row({ icon: Icon, label, value, danger }: { icon: LucideIcon; label: Label; value: ReactNode; danger?: boolean }) {
  const missing = value === null || value === '';
  return (
    <div className={'flex items-start gap-3 py-2.5 ' + (missing ? 'text-slate-400' : danger ? 'text-red-700' : '')}>
      <span className={'icon-badge mt-0.5 h-9 w-9 rounded-xl ' + (danger ? 'bg-red-100' : missing ? 'bg-slate-100' : 'bg-brand-50 text-brand-700')}>
        <Icon size={18} aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold text-slate-500">{pri(label)} / {sec(label)}</div>
        <div className="text-xl font-bold break-words">{missing ? '?' : value}</div>
      </div>
    </div>
  );
}

/** Tap buttons or number inputs for required fields that are still missing after the voice questions. */
function ManualInput({ field, onSet, vaccines }: { field: AskField; onSet: (p: Partial<VisitDraft>) => void; vaccines: string[] }) {
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const n = (s: string) => (s.trim() === '' || isNaN(Number(s)) ? null : Number(s));
  if (field === 'pregnancy_month') {
    return (
      <div className="grid grid-cols-5 gap-2">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((m) => (
          <button key={m} type="button" className="btn-secondary px-0" onClick={() => onSet({ pregnancy_month: m })}>{m}</button>
        ))}
      </div>
    );
  }
  if (field === 'vaccines_given') {
    return (
      <div className="grid grid-cols-2 gap-2">
        {vaccines.length > 1 && (
          <button type="button" className="btn-primary col-span-2" onClick={() => onSet({ vaccines_given: vaccines })}>{vaccines.join(' + ')}</button>
        )}
        {vaccines.map((v) => <button key={v} type="button" className="btn-secondary" onClick={() => onSet({ vaccines_given: [v] })}>{v}</button>)}
      </div>
    );
  }
  const save = () => {
    if (field === 'bp' && n(a) !== null && n(b) !== null) onSet({ bp_systolic: n(a), bp_diastolic: n(b) });
    if (field === 'hb' && n(a) !== null) onSet({ hb: n(a) });
    if (field === 'baby_weight_kg' && n(a) !== null) onSet({ baby_weight_kg: n(a) });
  };
  return (
    <div className="flex items-center gap-2">
      <input inputMode="decimal" type="number" value={a} onChange={(e) => setA(e.target.value)} aria-label={field === 'bp' ? 'BP systolic' : field === 'hb' ? 'Hb' : 'Baby weight (kg)'} placeholder={field === 'bp' ? '120' : field === 'hb' ? '11' : '2.8'} />
      {field === 'bp' && <><span className="text-2xl font-bold">/</span>
        <input inputMode="numeric" type="number" value={b} onChange={(e) => setB(e.target.value)} aria-label="BP diastolic" placeholder="80" /></>}
      <button type="button" className="btn-primary shrink-0" onClick={save}>{pri(UI.save)}</button>
    </div>
  );
}

const FIELD_LABEL: Record<AskField, Label> = {
  beneficiary_name: UI.name, pregnancy_month: UI.pregMonth, bp: { hi: 'BP', en: 'Blood pressure' }, hb: { hi: 'Hb', en: 'Haemoglobin' }, vaccines_given: UI.vaccines,
  baby_weight_kg: { hi: 'बच्चे का वज़न (किलो)', en: 'Baby weight (kg)' },
};

export function ReviewCard({ draft: d, person, today, manual, onSet }: {
  draft: VisitDraft; person?: Beneficiary; today: string; manual: AskField[]; onSet: (p: Partial<VisitDraft>) => void;
}) {
  const nameHi = person?.nameHi;
  const isChild = person?.kind === 'child';
  const vac = d.vaccines_given.filter((v) => v !== 'unknown');
  const due = nextDueFor(d, today, person); // same rule as the saved record (danger -> tomorrow, PNC/vaccine schedules)
  // Tap choices for "which vaccine": the child's next due group from the schedule, else common ones
  const dueNow = person?.dob ? nextVaccines(person.dob, (person.vaccinesGiven ?? []).map((x) => x.name))?.names : undefined;
  const vaccineChoices = dueNow ?? VACCINES;
  const babyChecks = d.visit_type === 'PNC' || d.visit_type === 'newborn' || d.baby_weight_kg != null || d.baby_temp != null;
  const babySigns = d.baby_symptoms ?? [];
  const bp = d.bp_systolic !== null || d.bp_diastolic !== null ? `${d.bp_systolic ?? '?'}/${d.bp_diastolic ?? '?'}` : null;
  const danger = checkDanger(d);
  const showMonth = d.visit_type === 'ANC' || d.pregnancy_month !== null;
  // BP and Hb are not taken for a child, or at a vaccine or newborn visit. A value she did report still shows.
  const noVitals = isChild || d.visit_type === 'immunization' || d.visit_type === 'newborn';
  const showBp = !noVitals || bp !== null;
  const showHb = !noVitals || d.hb !== null;
  const tiles = [showMonth, showBp, showHb].filter(Boolean).length;
  const cols = ['', 'grid-cols-1', 'grid-cols-2', 'grid-cols-3'][tiles];
  return (
    <div className="card divide-y divide-slate-100 py-2">
      <Row icon={User} label={UI.name} value={d.beneficiary_name ? (nameHi ? `${pri({ hi: nameHi, en: d.beneficiary_name })} · ${sec({ hi: nameHi, en: d.beneficiary_name })}` : d.beneficiary_name) : null} />
      <Row icon={House} label={UI.visitType} value={d.visit_type ? `${pri(VISIT_TYPE[d.visit_type])} / ${sec(VISIT_TYPE[d.visit_type])}` : null} />
      {tiles > 0 && (
        <div className={'grid gap-2 py-3 ' + cols}>
          {showMonth && <Tile icon={Baby} label={{ hi: UI.pregMonth.hi, en: 'Month' }} value={d.pregnancy_month} />}
          {showBp && <Tile icon={HeartPulse} label={{ hi: 'BP', en: 'Blood pr.' }} value={bp} danger={danger.includes('high_bp')} />}
          {showHb && <Tile icon={Droplet} label={{ hi: 'Hb', en: 'Haemoglobin' }} value={d.hb} danger={danger.includes('severe_anaemia')} />}
        </div>
      )}
      {d.weight_kg !== null && <Row icon={Scale} label={UI.weight} value={`${d.weight_kg} kg`} />}
      {babyChecks && (
        <div className="grid grid-cols-2 gap-2 py-3">
          <Tile icon={Scale} label={UI.babyWeight} value={d.baby_weight_kg != null ? `${d.baby_weight_kg} kg` : null} danger={danger.includes('low_birth_weight')} />
          <Tile icon={Thermometer} label={UI.babyTemp} value={d.baby_temp != null ? `${d.baby_temp}°${d.baby_temp > 45 ? 'F' : 'C'}` : null} danger={danger.includes('newborn_temperature')} />
        </div>
      )}
      {d.visit_type === 'PNC' && (
        <Row icon={Baby} label={UI.babySymptoms} value={babySigns.length ? babySigns.map((s) => pri(SYMPTOM[s])).join(', ') : null}
          danger={danger.includes('newborn_danger')} />
      )}
      <Row icon={Activity} label={UI.symptoms} value={d.symptoms.length ? d.symptoms.map((s) => pri(SYMPTOM[s])).join(', ') : null}
        danger={d.symptoms.some((s) => danger.includes(s))} />
      <Row icon={Pill} label={UI.medicines} value={d.medicines.join(', ') || null} />
      {(d.visit_type === 'immunization' || d.vaccines_given.length > 0) && <Row icon={Syringe} label={UI.vaccines} value={vac.join(', ') || null} />}
      <Row icon={CalendarDays} label={UI.nextDue} value={due.date ? <>{formatDateHi(due.date)} / {formatDateEn(due.date)}
        {due.reason === REFERRAL_REASON
          ? <span className="chip ml-2 bg-red-100 text-sm text-red-700">{pri(UI.referralFollowUp)} / {sec(UI.referralFollowUp)}</span>
          : due.reason
            ? <span className="chip ml-2 bg-brand-50 text-sm text-brand-800">{pri(dueReasonLabel(due.reason, isChild))}</span>
            : due.suggested && <span className="chip ml-2 bg-slate-100 text-sm text-slate-600">{pri(UI.suggested)} / {sec(UI.suggested)}</span>}</> : null} />
      {d.notes && <Row icon={NotebookText} label={UI.notes} value={d.notes} />}
      {manual.map((f) => (
        <div key={f} className="space-y-2 py-3">
          <div className="flex items-center gap-2 font-bold"><PenLine size={18} className="text-brand-600" aria-hidden="true" />{pri(FIELD_LABEL[f])} / {sec(FIELD_LABEL[f])}</div>
          <ManualInput field={f} onSet={onSet} vaccines={vaccineChoices} />
        </div>
      ))}
    </div>
  );
}
