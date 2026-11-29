import { useState } from 'react';
import { RotateCcw, TriangleAlert, Users } from 'lucide-react';
import { REASON, UI, VISIT_TYPE, pri, sec } from '../lib/phrases';
import { formatDateEn, todayISO } from '../lib/dates';
import { resetDemo } from '../lib/store';
import { BigButton, PageTitle } from '../components/BigButton';
import { BeneficiaryList } from '../components/BeneficiaryList';
import { useData } from '../components/useData';
import { PncSchedule, VaccineCard } from '../components/Schedules';
import { ExportButton } from '../components/ExportButton';
import { visitsToCsv } from '../lib/csv';

export default function Beneficiaries() {
  const { beneficiaries, visits } = useData();
  const [open, setOpen] = useState<string | null>(null);

  const reset = () => { if (window.confirm(`${pri(UI.resetConfirm)}\n${sec(UI.resetConfirm)}`)) resetDemo(); };

  return (
    <div className="space-y-4">
      <PageTitle icon={<Users size={24} />} label={UI.beneficiaries} />
      <BeneficiaryList people={beneficiaries} all={beneficiaries} visits={visits} today={todayISO()} className="md:grid-cols-2 xl:grid-cols-3"
        onTap={(b) => setOpen(open === b.id ? null : b.id)}>
        {(b) => open === b.id && (<>
          {b.kind === 'child' ? <VaccineCard child={b} today={todayISO()} /> : <PncSchedule mother={b} today={todayISO()} />}
          <ul className="ml-[3.75rem] mt-3 space-y-2">
            {visits.filter((v) => v.beneficiaryId === b.id || v.childId === b.id).sort((x, y) => y.createdAt.localeCompare(x.createdAt)).map((v) => (
              <li key={v.id} className="rounded-2xl bg-slate-50 p-3 text-base ring-1 ring-slate-200">
                <div className="font-bold">
                  {formatDateEn(v.createdAt.slice(0, 10))} · {v.visit_type ? `${pri(VISIT_TYPE[v.visit_type])} / ${sec(VISIT_TYPE[v.visit_type])}` : '—'}
                  {!v.confirmed && <span className="chip ml-2 bg-amber-100 text-amber-900">{pri(UI.unconfirmed)} / {sec(UI.unconfirmed)}</span>}
                </div>
                <div>
                  {v.bp_systolic !== null && `BP ${v.bp_systolic}/${v.bp_diastolic ?? '?'} · `}
                  {v.hb !== null && `Hb ${v.hb} · `}
                  {v.pregnancy_month !== null && `${v.pregnancy_month} ${pri(UI.pregMonth)} · `}
                  {v.baby_weight_kg != null && `${pri(UI.babyWeight)} ${v.baby_weight_kg} kg · `}
                  {v.baby_temp != null && `${pri(UI.babyTemp)} ${v.baby_temp} · `}
                  {v.vaccines_given.filter((x) => x !== 'unknown').join(', ')}
                </div>
                {v.dangerReasons.length > 0 && (
                  <div className="mt-1 flex items-center gap-1 font-bold text-red-700"><TriangleAlert size={16} aria-hidden="true" />{v.dangerReasons.map((r) => (REASON[r] ? pri(REASON[r]) : r)).join(', ')}</div>
                )}
              </li>
            ))}
            {!visits.some((v) => v.beneficiaryId === b.id || v.childId === b.id) && <li className="text-base text-slate-600">{pri(UI.noVisits)} / {sec(UI.noVisits)}</li>}
          </ul>
        </>)}
      </BeneficiaryList>
      <div className="space-y-2">
        {visits.length > 0 && <ExportButton label={UI.exportAll} filename={`bolta-register-${todayISO()}.csv`} csv={() => visitsToCsv(visits, beneficiaries)} />}
        <BigButton icon={<RotateCcw size={20} />} variant="ghost" onClick={reset} label={UI.reset} className="md:w-auto" />
        <p className="px-1 text-sm font-semibold text-slate-500"><span>{pri(UI.resetDaily)}</span> · {sec(UI.resetDaily)}</p>
      </div>
    </div>
  );
}
