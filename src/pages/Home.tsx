import { useState } from 'react';
import { Link } from 'react-router-dom';
import { UI, buildBriefing, isDue, type Phrase } from '../lib/phrases';
import { todayISO } from '../lib/dates';
import { speak } from '../voice/speak';
import { BigButton } from '../components/BigButton';
import { BeneficiaryList } from '../components/BeneficiaryList';
import { useData } from '../components/useData';

export default function Home() {
  const { beneficiaries, visits, alerts, pending } = useData();
  const [briefing, setBriefing] = useState<Phrase | null>(null);
  const today = todayISO();
  const due = beneficiaries.filter((b) => isDue(b, today)).sort((a, b) => (a.nextDueDate ?? '').localeCompare(b.nextDueDate ?? ''));
  const unseen = alerts.filter((a) => !a.seen).length;

  const brief = () => {
    const p = buildBriefing(beneficiaries, today);
    setBriefing(p);
    speak(p.speak);
  };

  return (
    <div className="space-y-4">
      {unseen > 0 && (
        <Link to="/anm" className="btn-danger w-full justify-between">
          <span>🚨 {UI.alerts.hi} / {UI.alerts.en}</span>
          <span className="rounded-full bg-white px-3 py-1 text-xl font-extrabold text-red-700">{unseen}</span>
        </Link>
      )}
      <BigButton big icon="🎤" to="/record" label={UI.speak} />
      <BigButton icon="📋" variant="secondary" onClick={brief} label={UI.todayWork} />
      {briefing && (
        <div className="card bg-brand-50" aria-live="polite">
          <p className="text-xl font-bold" lang="hi">{briefing.speak}</p>
          <p className="text-base text-slate-700">{briefing.show}</p>
        </div>
      )}
      {pending.length > 0 && <p className="card text-base">⏳ {pending.length} {UI.pending.hi} / {UI.pending.en}</p>}

      <h2 className="pt-2 text-xl font-extrabold">{UI.dueList.hi} <span className="block text-base font-semibold text-slate-600">{UI.dueList.en}</span></h2>
      {due.length ? <BeneficiaryList people={due} all={beneficiaries} visits={visits} today={today} />
        : <p className="card text-lg">{UI.nothingDue.hi} / {UI.nothingDue.en}</p>}

      <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2">
        <BigButton icon="👩" variant="ghost" to="/beneficiaries" label={UI.beneficiaries} />
        <BigButton icon="🗓️" variant="ghost" to="/month" label={UI.month} />
      </div>
    </div>
  );
}
