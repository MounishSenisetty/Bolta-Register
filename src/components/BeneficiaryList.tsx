import type { ReactNode } from 'react';
import type { Beneficiary, Visit } from '../lib/types';
import { KIND, UI, dueTask } from '../lib/phrases';
import { formatDateEn, formatDateHi } from '../lib/dates';

const lastVisit = (b: Beneficiary, visits: Visit[]) =>
  visits.filter((v) => v.beneficiaryId === b.id).sort((x, y) => y.createdAt.localeCompare(x.createdAt))[0];

/** One row per person. `children(b)` renders extra content under a row (e.g. visit history). */
export function BeneficiaryList({ people, all, visits, today, onTap, children }: {
  people: Beneficiary[]; all: Beneficiary[]; visits: Visit[]; today: string;
  onTap?: (b: Beneficiary) => void; children?: (b: Beneficiary) => ReactNode;
}) {
  return (
    <ul className="space-y-3">
      {people.map((b) => {
        const last = lastVisit(b, visits);
        const overdue = b.nextDueDate && b.nextDueDate < today;
        const task = dueTask(b, all);
        return (
          <li key={b.id} className={'card ' + (b.highRisk ? 'border-2 border-red-600' : '')}>
            <button type="button" className="w-full text-left" onClick={() => onTap?.(b)} disabled={!onTap}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xl font-extrabold" lang="hi">{b.nameHi}</span>
                <span className="text-lg font-semibold text-slate-700">{b.name}</span>
                {b.highRisk && <span className="chip bg-red-700 text-white">{UI.highRisk.hi} / {UI.highRisk.en}</span>}
              </div>
              <div className="mt-1 text-base text-slate-700">
                {KIND[b.kind].hi} / {KIND[b.kind].en}
                {b.husbandName && b.kind !== 'child' && <> · {UI.husband.hi}: <span lang="hi">{b.husbandNameHi}</span> ({b.husbandName})</>}
              </div>
              <div className="mt-1 text-base text-slate-700">
                {UI.lastVisit.hi} / {UI.lastVisit.en}: {last ? formatDateEn(last.createdAt.slice(0, 10)) : '—'}
              </div>
              {b.nextDueDate && (
                <div className={'mt-1 text-lg font-bold ' + (overdue ? 'text-red-700' : 'text-brand-700')}>
                  📅 {UI.nextDue.hi}: {formatDateHi(b.nextDueDate)} / {formatDateEn(b.nextDueDate)} · <span lang="hi">{task.hi}</span> ({task.en})
                </div>
              )}
            </button>
            {children?.(b)}
          </li>
        );
      })}
    </ul>
  );
}
