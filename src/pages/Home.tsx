import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck, ChevronRight, ClipboardList, CloudOff, Mic, Siren, Volume2, type LucideIcon } from 'lucide-react';
import { UI, buildBriefing, isDue, type Label, type Phrase, pri, sec, sayText, subText, getLanguage } from '../lib/phrases';
import { formatLongEn, formatLongHi, todayISO } from '../lib/dates';
import { speak } from '../voice/speak';
import { BeneficiaryList } from '../components/BeneficiaryList';
import { useData } from '../components/useData';

export default function Home() {
  const { beneficiaries, visits, alerts, pending } = useData();
  const [briefing, setBriefing] = useState<Phrase | null>(null);
  const today = todayISO();
  const due = beneficiaries.filter((b) => isDue(b, today)).sort((a, b) => (a.nextDueDate ?? '').localeCompare(b.nextDueDate ?? ''));
  const unseen = alerts.filter((a) => !a.seen).length;
  const monthVisits = visits.filter((v) => v.createdAt.slice(0, 7) === today.slice(0, 7)).length;

  const brief = () => {
    const p = buildBriefing(beneficiaries, today);
    setBriefing(p);
    speak(sayText(p));
  };

  return (
    <div className="space-y-5 lg:mx-auto lg:max-w-3xl xl:grid xl:max-w-none xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] xl:items-start xl:gap-8 xl:space-y-0">
      <div className="space-y-5">
      {/* Hero: the top of a living register page — greeting, the slogan, and the one main action. */}
      <section className="relative overflow-hidden rounded-4xl bg-brand-800 p-5 text-white shadow-lift sm:p-6">
        <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{ backgroundImage: 'repeating-linear-gradient(to bottom, transparent 0 37px, #fff 37px 38px)' }} />
        <div className="relative">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-3xl font-extrabold tracking-tight">{pri(UI.namaste)} <span className="text-rose-200">🙏</span></p>
            <p className="shrink-0 text-right text-sm font-semibold text-brand-100">{getLanguage() === 'en' ? formatLongEn(today) : formatLongHi(today)}</p>
          </div>
          <p className="mt-1.5 leading-snug">
            <span className="text-base font-bold text-rose-200">{pri(UI.tagline)}</span>
            <span className="block text-sm font-medium text-brand-100">{sec(UI.tagline)}</span>
          </p>
          <Link to="/record" className="mt-5 flex min-h-[92px] items-center gap-4 rounded-3xl bg-white p-3 text-ink shadow-soft active:scale-[0.98] sm:p-4">
            <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-rose-600 text-white shadow-rose"><Mic size={32} aria-hidden="true" /></span>
            <span className="leading-tight">
              <span className="block text-3xl font-extrabold text-brand-800">{pri(UI.speak)}</span>
              <span className="block text-base font-semibold text-slate-500"><span>{pri(UI.speakHint)}</span> · {sec(UI.speakHint)}</span>
            </span>
            <ChevronRight className="ml-auto mr-1 shrink-0 text-slate-300" aria-hidden="true" />
          </Link>
        </div>
      </section>

      {/* Today's tally — three counts read like entries in a ledger. */}
      <section className="grid grid-cols-3 gap-3">
        <Stat icon={CalendarCheck} value={due.length} label={UI.dueToday} tone="rose" />
        <Stat icon={Siren} value={unseen} label={UI.navAlerts} to="/anm" alert={unseen > 0} />
        <Stat icon={ClipboardList} value={monthVisits} label={UI.thisMonth} to="/month" />
      </section>

      {pending.length > 0 && (
        <p className="flex items-center gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-base font-semibold text-amber-900 ring-1 ring-amber-200">
          <CloudOff size={22} aria-hidden="true" /> {pending.length} {pri(UI.pending)} / {sec(UI.pending)}
        </p>
      )}

      {/* Spoken briefing */}
      <button type="button" onClick={brief} className="card flex w-full items-center gap-4 text-left active:scale-[0.99]">
        <span className="icon-badge h-12 w-12 bg-brand-50 text-brand-700"><Volume2 size={24} aria-hidden="true" /></span>
        <span className="flex-1 leading-tight">
          <span className="block text-xl font-extrabold">{pri(UI.todayWork)}</span>
          <span className="block text-base font-semibold text-slate-500">{pri(UI.listen)} · {sec(UI.todayWork)}</span>
        </span>
        <ChevronRight className="text-slate-400" aria-hidden="true" />
      </button>
      {briefing && (
        <div className="rounded-3xl bg-brand-50 p-4 ring-1 ring-brand-100" aria-live="polite">
          <p className="text-xl font-bold leading-snug">{sayText(briefing)}</p>
          <p className="mt-1 text-base text-slate-600">{subText(briefing)}</p>
        </div>
      )}

      </div>

      <div className="space-y-5">
      <section>
        <h2 className="mb-3 px-1 leading-tight xl:mt-1">
          <span className="block text-xl font-extrabold">{pri(UI.dueList)}</span>
          <span className="block text-sm font-semibold text-slate-500">{sec(UI.dueList)}</span>
        </h2>
        {due.length ? <BeneficiaryList people={due} all={beneficiaries} visits={visits} today={today} className="2xl:grid-cols-2" />
          : <p className="card text-center text-lg font-semibold text-slate-600">✓ {pri(UI.allCaughtUp)} / {sec(UI.allCaughtUp)}</p>}
      </section>

      <Link to="/beneficiaries" className="card flex items-center justify-between text-lg font-bold text-brand-700">
        <span>{pri(UI.beneficiaries)} / {sec(UI.beneficiaries)}</span><ChevronRight aria-hidden="true" />
      </Link>
      </div>
    </div>
  );
}

function Stat({ icon: Icon, value, label, to, alert, tone = 'brand' }: { icon: LucideIcon; value: number; label: Label; to?: string; alert?: boolean; tone?: 'brand' | 'rose' }) {
  const badge = alert ? 'bg-red-100 text-red-600' : tone === 'rose' ? 'bg-rose-50 text-rose-600' : 'bg-brand-50 text-brand-700';
  const num = alert ? 'text-red-600' : tone === 'rose' ? 'text-rose-700' : 'text-brand-800';
  const body = (
    <>
      <span className={'icon-badge h-10 w-10 ' + badge}><Icon size={20} aria-hidden="true" /></span>
      <span className={'mt-2 block border-b-2 border-dotted border-slate-200 pb-1 text-4xl font-extrabold tabular-nums leading-none ' + num}>{value}</span>
      <span className="mt-2 block text-sm font-bold leading-tight">{pri(label)}</span>
      <span className="block text-xs font-semibold text-slate-500">{sec(label)}</span>
    </>
  );
  const cls = 'card flex min-h-[56px] flex-col items-start p-3 ' + (alert ? 'ring-2 ring-red-200' : '');
  return to ? <Link to={to} className={cls}>{body}</Link> : <div className={cls}>{body}</div>;
}
