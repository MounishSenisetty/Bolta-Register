import { REASON, UI } from '../lib/phrases';
import { setAlertSeen } from '../lib/store';
import { useData } from '../components/useData';

const time = (iso: string) => new Intl.DateTimeFormat('hi-IN', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));

export default function Anm() {
  const { alerts, beneficiaries, visits } = useData();
  const sorted = [...alerts].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold">🚨 {UI.alerts.hi} <span className="block text-base font-semibold text-slate-600">ANM · {UI.alerts.en}</span></h1>
      {!sorted.length && <p className="card text-lg">{UI.noAlerts.hi} / {UI.noAlerts.en}</p>}
      <ul className="space-y-3">
        {sorted.map((a) => {
          const b = beneficiaries.find((x) => x.id === a.beneficiaryId);
          const v = visits.find((x) => x.id === a.visitId);
          return (
            <li key={a.id} className={'card border-2 ' + (a.seen ? 'border-slate-200 opacity-70' : 'border-red-600')}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xl font-extrabold" lang="hi">{b?.nameHi ?? v?.beneficiary_name ?? '?'}</span>
                {b && <span className="text-lg font-semibold">{b.name} ({b.husbandName})</span>}
                {a.unconfirmed && <span className="chip bg-amber-200 text-amber-900">{UI.unconfirmed.hi} / {UI.unconfirmed.en}</span>}
              </div>
              <ul className="mt-2 text-lg">
                {a.reasons.map((r) => <li key={r}>• <span lang="hi" className="font-bold">{REASON[r]?.hi ?? r}</span> / {REASON[r]?.en ?? r}</li>)}
              </ul>
              {v && (v.bp_systolic !== null || v.hb !== null) && (
                <p className="mt-1 text-base text-slate-700">{v.bp_systolic !== null && `BP ${v.bp_systolic}/${v.bp_diastolic ?? '?'} `}{v.hb !== null && `· Hb ${v.hb}`}</p>
              )}
              <p className="mt-1 text-base text-slate-600">{time(a.createdAt)}</p>
              <button type="button" aria-pressed={a.seen} onClick={() => setAlertSeen(a.id, !a.seen)}
                className={'mt-3 w-full ' + (a.seen ? 'btn-ghost' : 'btn-primary')}>
                {a.seen ? `✔️ ${UI.seenDone.hi} / ${UI.seenDone.en}` : `👁️ ${UI.markSeen.hi} / ${UI.markSeen.en}`}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
