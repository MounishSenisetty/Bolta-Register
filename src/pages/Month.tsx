import { UI, VISIT_TYPE } from '../lib/phrases';
import { formatDateEn, todayISO } from '../lib/dates';
import type { VisitType } from '../lib/types';
import { useData } from '../components/useData';

const ORDER: (VisitType | 'unknown')[] = ['ANC', 'PNC', 'newborn', 'immunization', 'other', 'unknown'];

export default function Month() {
  const { visits, beneficiaries } = useData();
  const month = todayISO().slice(0, 7);
  const mine = visits.filter((v) => v.createdAt.slice(0, 7) === month); // createdAt is UTC; fine for a month view
  const groups = ORDER.map((t) => ({ t, list: mine.filter((v) => (v.visit_type ?? 'unknown') === t) })).filter((g) => g.list.length);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold" lang="hi">{UI.claimHeading.hi}<span className="block text-base font-semibold text-slate-600">{UI.claimHeading.en}</span></h1>
      {!groups.length && <p className="card text-lg">{UI.noVisits.hi} / {UI.noVisits.en}</p>}
      {groups.map(({ t, list }) => (
        <section key={t} className="card">
          <h2 className="flex items-center justify-between text-xl font-extrabold">
            <span>{t === 'unknown' ? '?' : `${VISIT_TYPE[t].hi} / ${VISIT_TYPE[t].en}`}</span>
            <span className="rounded-full bg-brand-700 px-4 py-1 text-white">{list.length}</span>
          </h2>
          <ul className="mt-2 space-y-1 text-lg">
            {list.map((v) => {
              const b = beneficiaries.find((x) => x.id === v.beneficiaryId);
              return (
                <li key={v.id}>
                  • <span lang="hi">{b?.nameHi ?? v.beneficiary_name ?? '?'}</span> · {formatDateEn(v.createdAt.slice(0, 10))}
                  {v.vaccines_given.filter((x) => x !== 'unknown').length > 0 && ` · ${v.vaccines_given.join(', ')}`}
                  {!v.confirmed && <span className="chip ml-2 bg-amber-200 text-amber-900">{UI.unconfirmed.en}</span>}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
