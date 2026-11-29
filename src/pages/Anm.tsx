import { Check, Clock, Eye, ShieldCheck, Siren } from 'lucide-react';
import { REASON, UI, pri, sec } from '../lib/phrases';
import { setAlertSeen } from '../lib/store';
import { useData } from '../components/useData';
import { Avatar, PageTitle } from '../components/BigButton';

const time = (iso: string) => new Intl.DateTimeFormat('hi-IN', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));

export default function Anm() {
  const { alerts, beneficiaries, visits } = useData();
  const sorted = [...alerts].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="space-y-4">
      <PageTitle icon={<Siren size={24} />} tone="red" label={{ hi: `${UI.alerts.hi} · ANM`, en: `${UI.alerts.en} · ANM` }} />
      {!sorted.length && (
        <p className="card flex items-center justify-center gap-2 text-lg font-semibold text-slate-600">
          <ShieldCheck className="text-green-600" aria-hidden="true" />{pri(UI.noAlerts)} / {sec(UI.noAlerts)}
        </p>
      )}
      <ul className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
        {sorted.map((a) => {
          const b = beneficiaries.find((x) => x.id === a.beneficiaryId);
          const v = visits.find((x) => x.id === a.visitId);
          const name = b ? pri({ hi: b.nameHi, en: b.name }) : v?.beneficiary_name ?? '?';
          return (
            <li key={a.id} className={'card overflow-hidden border-l-8 ' + (a.seen ? 'border-slate-300 opacity-75' : 'border-red-600')}>
              <div className="flex items-start gap-3">
                <Avatar name={name} tone={a.seen ? 'brand' : 'red'} />
                <div className="min-w-0 flex-1">
                  <p className="text-xl font-extrabold">{name}</p>
                  {b && <p className="text-base font-semibold text-slate-500">{b.name} · {b.husbandName}</p>}
                  {a.unconfirmed && <span className="chip mt-1 bg-amber-100 text-amber-900">{pri(UI.unconfirmed)} / {sec(UI.unconfirmed)}</span>}
                </div>
              </div>
              <ul className="mt-3 flex flex-wrap gap-2">
                {a.reasons.map((r) => (
                  <li key={r} className="chip bg-red-50 text-base text-red-700 ring-1 ring-red-200"><span>{REASON[r] ? pri(REASON[r]) : r}</span> / {REASON[r] ? sec(REASON[r]) : r}</li>
                ))}
              </ul>
              {v && (v.bp_systolic !== null || v.hb !== null) && (
                <p className="mt-2 text-lg font-bold">{v.bp_systolic !== null && `BP ${v.bp_systolic}/${v.bp_diastolic ?? '?'}`}{v.hb !== null && ` · Hb ${v.hb}`}</p>
              )}
              <p className="mt-1 flex items-center gap-1 text-base text-slate-500"><Clock size={16} aria-hidden="true" />{time(a.createdAt)}</p>
              <button type="button" aria-pressed={a.seen} onClick={() => setAlertSeen(a.id, !a.seen)}
                className={'mt-3 w-full ' + (a.seen ? 'btn-ghost' : 'btn-primary')}>
                {a.seen ? <Check size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
                {a.seen ? `${pri(UI.seenDone)} / ${sec(UI.seenDone)}` : `${pri(UI.markSeen)} / ${sec(UI.markSeen)}`}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
