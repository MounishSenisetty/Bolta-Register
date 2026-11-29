import type { ReactNode } from 'react';
import { CalendarDays, ChevronDown, TriangleAlert } from 'lucide-react';
import type { Beneficiary, Visit } from '../lib/types';
import { KIND, UI, dueTask, dueWhen, pri, sec } from '../lib/phrases';
import { formatDateEn } from '../lib/dates';
import { Avatar } from './BigButton';

const lastVisit = (b: Beneficiary, visits: Visit[]) =>
  visits.filter((v) => v.beneficiaryId === b.id).sort((x, y) => y.createdAt.localeCompare(x.createdAt))[0];

/** One row per person. `children(b)` renders extra content under a row (e.g. visit history). */
export function BeneficiaryList({ people, all, visits, today, onTap, children, className = '' }: {
  people: Beneficiary[]; all: Beneficiary[]; visits: Visit[]; today: string; className?: string;
  onTap?: (b: Beneficiary) => void; children?: (b: Beneficiary) => ReactNode;
}) {
  return (
    <ul className={'grid items-start gap-3 ' + className}>
      {people.map((b) => {
        const last = lastVisit(b, visits);
        const when = b.nextDueDate ? dueWhen(b.nextDueDate, today) : null;
        const task = dueTask(b, all);
        const nm = { hi: b.nameHi, en: b.name };
        const chip = !when ? '' : when.late ? 'bg-red-600 text-white' : when.hi === 'आज' ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-700';
        return (
          <li key={b.id} className={'card ' + (b.highRisk ? 'ring-2 ring-red-300' : '')}>
            <button type="button" className="flex w-full items-start gap-3 text-left" onClick={() => onTap?.(b)} disabled={!onTap}>
              <Avatar name={pri(nm)} tone={b.highRisk ? 'red' : 'brand'} />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2">
                  <span className="text-xl font-extrabold">{pri(nm)}</span>
                  <span className="text-base font-semibold text-slate-500">{sec(nm)}</span>
                </span>
                <span className="mt-0.5 block text-base text-slate-600">
                  {pri(KIND[b.kind])} / {sec(KIND[b.kind])}
                  {b.husbandName && b.kind !== 'child' && <> · {pri({ hi: b.husbandNameHi, en: b.husbandName })}</>}
                </span>
                {b.highRisk && (
                  <span className="chip mt-2 bg-red-100 text-red-700"><TriangleAlert size={16} aria-hidden="true" />{pri(UI.highRisk)} / {sec(UI.highRisk)}</span>
                )}
                {b.nextDueDate && when && (
                  <span className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-slate-50 p-2">
                    <span className={'chip shrink-0 text-base ' + chip}><CalendarDays size={16} aria-hidden="true" />{pri(when)}</span>
                    <span className="min-w-[10rem] flex-1 leading-tight">
                      <span className="block text-lg font-bold">{pri(task)}</span>
                      <span className="block text-sm font-semibold text-slate-500">{sec(when)} · {sec(task)}</span>
                    </span>
                  </span>
                )}
                {last && (
                  <span className="mt-2 block text-sm font-semibold text-slate-500">{pri(UI.lastVisit)} / {sec(UI.lastVisit)}: {formatDateEn(last.createdAt.slice(0, 10))}</span>
                )}
              </span>
              {onTap && <ChevronDown className="mt-3 shrink-0 text-slate-400" aria-hidden="true" />}
            </button>
            {children?.(b)}
          </li>
        );
      })}
    </ul>
  );
}
