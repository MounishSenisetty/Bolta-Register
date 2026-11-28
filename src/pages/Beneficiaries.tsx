import { useState } from 'react';
import { REASON, UI, VISIT_TYPE } from '../lib/phrases';
import { formatDateEn, todayISO } from '../lib/dates';
import { resetDemo } from '../lib/store';
import { BigButton } from '../components/BigButton';
import { BeneficiaryList } from '../components/BeneficiaryList';
import { useData } from '../components/useData';

export default function Beneficiaries() {
  const { beneficiaries, visits } = useData();
  const [open, setOpen] = useState<string | null>(null);

  const reset = () => { if (window.confirm(`${UI.resetConfirm.hi}\n${UI.resetConfirm.en}`)) resetDemo(); };

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold">{UI.beneficiaries.hi} <span className="block text-base font-semibold text-slate-600">{UI.beneficiaries.en}</span></h1>
      <BeneficiaryList people={beneficiaries} all={beneficiaries} visits={visits} today={todayISO()}
        onTap={(b) => setOpen(open === b.id ? null : b.id)}>
        {(b) => open === b.id && (
          <ul className="mt-3 space-y-2 border-t border-slate-200 pt-3">
            {visits.filter((v) => v.beneficiaryId === b.id).sort((x, y) => y.createdAt.localeCompare(x.createdAt)).map((v) => (
              <li key={v.id} className="rounded-xl bg-slate-100 p-3 text-base">
                <div className="font-bold">
                  {formatDateEn(v.createdAt.slice(0, 10))} · {v.visit_type ? `${VISIT_TYPE[v.visit_type].hi} / ${VISIT_TYPE[v.visit_type].en}` : '—'}
                  {!v.confirmed && <span className="chip ml-2 bg-amber-200 text-amber-900">{UI.unconfirmed.hi} / {UI.unconfirmed.en}</span>}
                </div>
                <div>
                  {v.bp_systolic !== null && `BP ${v.bp_systolic}/${v.bp_diastolic ?? '?'} · `}
                  {v.hb !== null && `Hb ${v.hb} · `}
                  {v.pregnancy_month !== null && `${v.pregnancy_month} ${UI.pregMonth.hi} · `}
                  {v.vaccines_given.filter((x) => x !== 'unknown').join(', ')}
                </div>
                {v.dangerReasons.length > 0 && (
                  <div className="font-bold text-red-700">🚨 {v.dangerReasons.map((r) => REASON[r]?.hi ?? r).join(', ')}</div>
                )}
              </li>
            ))}
            {!visits.some((v) => v.beneficiaryId === b.id) && <li className="text-base text-slate-600">{UI.noVisits.hi} / {UI.noVisits.en}</li>}
          </ul>
        )}
      </BeneficiaryList>
      <BigButton icon="♻️" variant="ghost" onClick={reset} label={UI.reset} />
    </div>
  );
}
