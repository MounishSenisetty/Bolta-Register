import { Baby, CalendarCheck, CircleHelp, ClipboardList, HeartHandshake, Stethoscope, Syringe, type LucideIcon } from 'lucide-react';
import { UI, VISIT_TYPE, pri, sec } from '../lib/phrases';
import { PageTitle } from '../components/BigButton';
import { formatDateEn, todayISO } from '../lib/dates';
import type { VisitType } from '../lib/types';
import { useData } from '../components/useData';
import { ExportButton } from '../components/ExportButton';
import { visitsToCsv } from '../lib/csv';

const ORDER: (VisitType | 'unknown')[] = ['ANC', 'PNC', 'newborn', 'immunization', 'other', 'unknown'];
const ICON: Record<VisitType | 'unknown', LucideIcon> = {
  ANC: Stethoscope, PNC: HeartHandshake, newborn: Baby, immunization: Syringe, other: ClipboardList, unknown: CircleHelp,
};

export default function Month() {
  const { visits, beneficiaries } = useData();
  const month = todayISO().slice(0, 7);
  const mine = visits.filter((v) => v.createdAt.slice(0, 7) === month); // createdAt is UTC; fine for a month view
  const groups = ORDER.map((t) => ({ t, list: mine.filter((v) => (v.visit_type ?? 'unknown') === t) })).filter((g) => g.list.length);

  return (
    <div className="space-y-4">
      <PageTitle icon={<CalendarCheck size={24} />} label={UI.claimHeading} />
      {mine.length > 0 && <ExportButton label={UI.exportMonth} filename={`bolta-register-${month}.csv`} csv={() => visitsToCsv(mine, beneficiaries)} />}
      {!groups.length && <p className="card text-center text-lg font-semibold text-slate-600">{pri(UI.noVisits)} / {sec(UI.noVisits)}</p>}
      <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
      {groups.map(({ t, list }) => { const Icon = ICON[t]; return (
        <section key={t} className="card">
          <h2 className="flex items-center gap-3">
            <span className="icon-badge h-11 w-11 bg-brand-50 text-brand-700"><Icon size={22} aria-hidden="true" /></span>
            <span className="flex-1 leading-tight">
              <span className="block text-xl font-extrabold">{t === 'unknown' ? '?' : pri(VISIT_TYPE[t])}</span>
              <span className="block text-sm font-semibold text-slate-500">{t === 'unknown' ? '' : sec(VISIT_TYPE[t])}</span>
            </span>
            <span className="flex h-11 min-w-[2.75rem] items-center justify-center rounded-full bg-brand-600 px-3 text-xl font-extrabold text-white">{list.length}</span>
          </h2>
          <ul className="mt-3 divide-y divide-slate-100 text-lg">
            {list.map((v) => {
              const b = beneficiaries.find((x) => x.id === v.beneficiaryId);
              return (
                <li key={v.id} className="py-2">
                  <span className="font-bold">{b ? pri({ hi: b.nameHi, en: b.name }) : v.beneficiary_name ?? '?'}</span> · {formatDateEn(v.createdAt.slice(0, 10))}
                  {v.vaccines_given.filter((x) => x !== 'unknown').length > 0 && ` · ${v.vaccines_given.join(', ')}`}
                  {!v.confirmed && <span className="chip ml-2 bg-amber-100 text-amber-900">{sec(UI.unconfirmed)}</span>}
                </li>
              );
            })}
          </ul>
        </section>
      ); })}
      </div>
    </div>
  );
}
