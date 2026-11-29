import { Check, Clock, Syringe, CalendarHeart } from 'lucide-react';
import type { Beneficiary } from '../lib/types';
import { UI, pri, sec, type Label } from '../lib/phrases';
import { formatDateEn, formatDateHi } from '../lib/dates';
import { HBNC_DAYS, nextPncVisit, vaccinationCard, type DoseStatus } from '../lib/schedule';
import { addDays } from '../lib/dates';

const STATUS: Record<DoseStatus, { cls: string; label: Label }> = {
  given: { cls: 'bg-green-50 text-green-800 ring-green-200', label: UI.doseGiven },
  due: { cls: 'bg-brand-600 text-white ring-brand-600', label: UI.doseDue },
  overdue: { cls: 'bg-red-50 text-red-700 ring-red-300', label: UI.doseOverdue },
  upcoming: { cls: 'bg-slate-50 text-slate-500 ring-slate-200', label: UI.doseUpcoming },
};

/** Vaccination card: doses grouped by age, each given (with date) / due today / overdue / upcoming. */
export function VaccineCard({ child, today }: { child: Beneficiary; today: string }) {
  if (!child.dob) return null;
  const card = vaccinationCard(child.dob, child.vaccinesGiven ?? [], today);
  const groups = [...new Set(card.map((d) => d.days))].map((days) => card.filter((d) => d.days === days));
  return (
    <section className="mt-3 rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200">
      <h3 className="mb-2 flex items-center gap-2 font-extrabold">
        <Syringe size={18} className="text-brand-600" aria-hidden="true" />{pri(UI.vaccineCard)} / {sec(UI.vaccineCard)}
        <span className="ml-auto text-sm font-semibold text-slate-500">{pri(UI.born)}: {formatDateEn(child.dob)}</span>
      </h3>
      <ul className="space-y-2">
        {groups.map((g) => (
          <li key={g[0].days}>
            <p className="text-sm font-bold text-slate-600">{pri(g[0].age)} · {formatDateHi(g[0].due)}</p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {g.map((dose) => (
                <span key={dose.name} className={'chip ring-1 ' + STATUS[dose.status].cls} title={sec(STATUS[dose.status].label)}>
                  {dose.status === 'given' && <Check size={14} aria-hidden="true" />}
                  {dose.status === 'overdue' && <Clock size={14} aria-hidden="true" />}
                  {dose.name}
                  <span className="font-semibold opacity-80">· {dose.status === 'given' && dose.givenOn ? formatDateEn(dose.givenOn) : pri(STATUS[dose.status].label)}</span>
                </span>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** HBNC home visits after delivery: day 3 … 42, the next one highlighted. */
export function PncSchedule({ mother, today }: { mother: Beneficiary; today: string }) {
  if (!mother.deliveryDate) return null;
  const next = nextPncVisit(mother.deliveryDate, today);
  return (
    <section className="mt-3 rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200">
      <h3 className="mb-2 flex items-center gap-2 font-extrabold">
        <CalendarHeart size={18} className="text-brand-600" aria-hidden="true" />{pri(UI.pncSchedule)} / {sec(UI.pncSchedule)}
        <span className="ml-auto text-sm font-semibold text-slate-500">{pri(UI.delivered)}: {formatDateEn(mother.deliveryDate)}</span>
      </h3>
      <div className="flex flex-wrap gap-1.5">
        {HBNC_DAYS.map((day) => {
          const date = addDays(mother.deliveryDate!, day);
          const cls = next?.day === day ? 'bg-brand-600 text-white ring-brand-600' : date <= today ? 'bg-slate-100 text-slate-500 ring-slate-200' : 'bg-white text-slate-700 ring-slate-200';
          return (
            <span key={day} className={'chip ring-1 ' + cls}>
              {pri({ hi: `दिन ${day}`, en: `Day ${day}` })} · {formatDateEn(date)}
            </span>
          );
        })}
      </div>
    </section>
  );
}
