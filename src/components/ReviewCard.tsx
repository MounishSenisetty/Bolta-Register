import { useState, type ReactNode } from 'react';
import type { AskField, VisitDraft } from '../lib/types';
import { SYMPTOM, UI, VISIT_TYPE, type Label } from '../lib/phrases';
import { formatDateEn, formatDateHi, suggestedNextDue } from '../lib/dates';

const VACCINES = ['BCG', 'OPV', 'Hep B', 'Penta 1', 'Penta 2', 'Penta 3', 'Rota', 'PCV', 'MR', 'TT'];

function Row({ icon, label, value }: { icon: string; label: Label; value: ReactNode }) {
  const missing = value === null || value === '';
  return (
    <div className={'flex items-start gap-3 py-2 ' + (missing ? 'text-slate-400' : '')}>
      <span className="text-3xl" aria-hidden="true">{icon}</span>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold">{label.hi} / {label.en}</div>
        <div className="text-2xl font-bold break-words">{missing ? '?' : value}</div>
      </div>
    </div>
  );
}

/** Tap buttons or number inputs for required fields that are still missing after the voice questions. */
function ManualInput({ field, onSet }: { field: AskField; onSet: (p: Partial<VisitDraft>) => void }) {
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
        {VACCINES.map((v) => <button key={v} type="button" className="btn-secondary" onClick={() => onSet({ vaccines_given: [v] })}>{v}</button>)}
      </div>
    );
  }
  const save = () => {
    if (field === 'bp' && n(a) !== null && n(b) !== null) onSet({ bp_systolic: n(a), bp_diastolic: n(b) });
    if (field === 'hb' && n(a) !== null) onSet({ hb: n(a) });
  };
  return (
    <div className="flex items-center gap-2">
      <input inputMode="decimal" type="number" value={a} onChange={(e) => setA(e.target.value)} aria-label={field === 'bp' ? 'BP systolic' : 'Hb'} placeholder={field === 'bp' ? '120' : '11'} />
      {field === 'bp' && <><span className="text-2xl font-bold">/</span>
        <input inputMode="numeric" type="number" value={b} onChange={(e) => setB(e.target.value)} aria-label="BP diastolic" placeholder="80" /></>}
      <button type="button" className="btn-primary shrink-0" onClick={save}>{UI.save.hi}</button>
    </div>
  );
}

const FIELD_LABEL: Record<AskField, Label> = {
  beneficiary_name: UI.name, pregnancy_month: UI.pregMonth, bp: { hi: 'BP', en: 'Blood pressure' }, hb: { hi: 'Hb', en: 'Haemoglobin' }, vaccines_given: UI.vaccines,
};

export function ReviewCard({ draft: d, nameHi, today, manual, onSet }: {
  draft: VisitDraft; nameHi?: string; today: string; manual: AskField[]; onSet: (p: Partial<VisitDraft>) => void;
}) {
  const vac = d.vaccines_given.filter((v) => v !== 'unknown');
  const next = d.next_due_date ?? suggestedNextDue(d.visit_type, today);
  const bp = d.bp_systolic !== null || d.bp_diastolic !== null ? `${d.bp_systolic ?? '?'} / ${d.bp_diastolic ?? '?'}` : null;
  return (
    <div className="card divide-y divide-slate-100">
      <Row icon="👤" label={UI.name} value={d.beneficiary_name ? <>{nameHi && <span lang="hi">{nameHi} · </span>}{d.beneficiary_name}</> : null} />
      <Row icon="🏠" label={UI.visitType} value={d.visit_type ? `${VISIT_TYPE[d.visit_type].hi} / ${VISIT_TYPE[d.visit_type].en}` : null} />
      {(d.visit_type === 'ANC' || d.pregnancy_month !== null) && <Row icon="🤰" label={UI.pregMonth} value={d.pregnancy_month} />}
      <Row icon="🩺" label={{ hi: 'BP', en: 'Blood pressure' }} value={bp} />
      <Row icon="🩸" label={{ hi: 'Hb', en: 'Haemoglobin' }} value={d.hb} />
      {d.weight_kg !== null && <Row icon="⚖️" label={UI.weight} value={`${d.weight_kg} kg`} />}
      <Row icon="🤒" label={UI.symptoms} value={d.symptoms.length ? d.symptoms.map((s) => SYMPTOM[s].hi).join(', ') : null} />
      <Row icon="💊" label={UI.medicines} value={d.medicines.join(', ') || null} />
      {(d.visit_type === 'immunization' || d.vaccines_given.length > 0) && <Row icon="💉" label={UI.vaccines} value={vac.join(', ') || null} />}
      <Row icon="📅" label={UI.nextDue} value={next ? <>{formatDateHi(next)} / {formatDateEn(next)}{!d.next_due_date && <span className="chip ml-2 bg-slate-200 text-slate-700">{UI.suggested.hi} / {UI.suggested.en}</span>}</> : null} />
      {d.notes && <Row icon="📝" label={UI.notes} value={d.notes} />}
      {manual.map((f) => (
        <div key={f} className="space-y-2 py-3">
          <div className="font-bold">✍️ {FIELD_LABEL[f].hi} / {FIELD_LABEL[f].en}</div>
          <ManualInput field={f} onSet={onSet} />
        </div>
      ))}
    </div>
  );
}
