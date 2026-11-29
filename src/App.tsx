import { useEffect, useState } from 'react';
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { CalendarCheck, House, Mic, NotebookPen, RotateCcw, Send, Siren, Users, VolumeX, X, type LucideIcon } from 'lucide-react';
import { P, UI, type Label, pri, sec, sayText, subText } from './lib/phrases';
import { useData } from './components/useData';
import { NO_HINDI_VOICE_EVENT, speak } from './voice/speak';
import { getLang, processPending, setLang } from './lib/store';
import { ExtractError, extractVisit } from './api';
import { Footer } from './components/Footer';
import Home from './pages/Home';
import Record from './pages/Record';
import Beneficiaries from './pages/Beneficiaries';
import Anm from './pages/Anm';
import Month from './pages/Month';

export default function App({ justReset = false }: { justReset?: boolean }) {
  const [noVoice, setNoVoice] = useState(false);
  const [resetNotice, setResetNotice] = useState(justReset);
  const [sentNotice, setSentNotice] = useState(false);
  const onRecord = useLocation().pathname === '/record'; // the chat screen has its own header and composer

  useEffect(() => {
    const on = () => setNoVoice(true);
    window.addEventListener(NO_HINDI_VOICE_EVENT, on);
    return () => window.removeEventListener(NO_HINDI_VOICE_EVENT, on);
  }, []);

  // Offline queue: send pending visits on app load and whenever the network comes back.
  useEffect(() => {
    const flush = async () => {
      const sent = await processPending(async (req) => (await extractVisit(req)).draft, (e) => e instanceof ExtractError && e.retry);
      if (sent) { setSentNotice(true); speak(sayText(P.pendingDone)); }
    };
    flush();
    window.addEventListener('online', flush);
    return () => window.removeEventListener('online', flush);
  }, []);

  return (
    <div className="lg:flex">
    <Sidebar />
    <div className={'mx-auto flex min-h-screen w-full max-w-2xl flex-col lg:max-w-none lg:flex-1 ' + (onRecord ? '' : 'pb-28 lg:pb-0')}>
      {!onRecord && (
        <header className="flex items-center justify-between gap-3 px-4 pb-1 pt-3 lg:hidden">
          <Link to="/" className="flex min-h-[56px] items-center gap-3">
            <span className="icon-badge h-11 w-11 bg-brand-600 text-white shadow-lift"><NotebookPen size={22} /></span>
            <span className="leading-tight">
              <span className="block text-xl font-extrabold">{pri(UI.appName)}</span>
              <span className="block text-sm font-semibold text-slate-500">{sec(UI.appName)}</span>
            </span>
          </Link>
          <LangToggle />
        </header>
      )}
      {resetNotice && <Banner icon={RotateCcw} tone="green" onClose={() => setResetNotice(false)}>{pri(UI.resetDone)} / {sec(UI.resetDone)}</Banner>}
      {noVoice && <Banner icon={VolumeX} tone="amber" onClose={() => setNoVoice(false)}>{P.noHindiVoice.speak} / {P.noHindiVoice.en}</Banner>}
      {sentNotice && (
        <Banner icon={Send} tone="green" onClose={() => setSentNotice(false)}>
          <span>{sayText(P.pendingDone)}</span> <span className="font-normal">{subText(P.pendingDone)}</span>
        </Banner>
      )}
      <main className={onRecord ? 'flex flex-1 flex-col' : 'mx-auto w-full max-w-6xl flex-1 px-4 py-3 lg:px-10 lg:py-8'}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/record" element={<Record />} />
          <Route path="/beneficiaries" element={<Beneficiaries />} />
          <Route path="/anm" element={<Anm />} />
          <Route path="/month" element={<Month />} />
          <Route path="*" element={<Home />} />
        </Routes>
      </main>
      {!onRecord && <Footer />}
      {!onRecord && <BottomNav />}
    </div>
    </div>
  );
}

/** Laptop navigation (lg and up): the bottom tab bar becomes a left sidebar with Speak as the first, biggest item. */
function Sidebar() {
  const unseen = useData().alerts.filter((a) => !a.seen).length;
  return (
    <aside className="sticky top-0 hidden h-screen w-72 shrink-0 flex-col gap-2 border-r border-slate-200 bg-white px-4 py-6 lg:flex">
      <Link to="/" className="mb-4 flex items-center gap-3 px-2">
        <span className="icon-badge h-12 w-12 bg-brand-600 text-white shadow-lift"><NotebookPen size={24} /></span>
        <span className="leading-tight">
          <span className="block text-2xl font-extrabold">{pri(UI.appName)}</span>
          <span className="block text-sm font-semibold text-slate-500">{sec(UI.appName)}</span>
        </span>
      </Link>
      <Link to="/record" className="btn-primary mb-4 justify-start gap-4 px-4 text-xl">
        <span className="icon-badge h-10 w-10 rounded-full bg-rose-500 text-white"><Mic size={22} aria-hidden="true" /></span>
        <span className="leading-tight"><span className="block">{pri(UI.speak)}</span><span className="block text-sm opacity-80">{sec(UI.speak)}</span></span>
      </Link>
      <nav aria-label="Main" className="flex flex-col gap-1">
        {TABS.filter((t) => t.to !== '/record').map(({ to, icon: Icon, label }) => (
          <NavLink key={to} to={to} end className={({ isActive }) =>
            'flex min-h-[56px] items-center gap-3 rounded-2xl px-3 font-bold ' + (isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-50')}>
            <Icon size={22} aria-hidden="true" />
            <span className="flex-1 leading-tight"><span className="block text-lg">{pri(label)}</span><span className="block text-xs font-semibold opacity-75">{sec(label)}</span></span>
            {to === '/anm' && unseen > 0 && <span className="min-w-[1.75rem] rounded-full bg-red-600 px-2 text-center text-sm text-white">{unseen}</span>}
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto px-2">
        <p className="mb-2 text-sm font-semibold text-slate-500">{pri(UI.language)} / {sec(UI.language)}</p>
        <LangToggle />
      </div>
    </aside>
  );
}

/** हिंदी | English. The chosen language becomes the big line (and the voice); the other stays underneath.
 *  ponytail: switching reloads the page, so every screen, phrase and voice changes at once with no extra state. */
function LangToggle() {
  const current = getLang();
  const choose = (l: 'hi' | 'en') => { if (l !== current) { setLang(l); window.location.reload(); } };
  return (
    <div role="group" aria-label="Language / भाषा" className="flex rounded-full bg-slate-100 p-1 text-base font-bold">
      {([['hi', 'हिंदी'], ['en', 'English']] as const).map(([l, label]) => (
        <button key={l} type="button" onClick={() => choose(l)} aria-pressed={current === l}
          className={'min-h-[56px] rounded-full px-4 ' + (current === l ? 'bg-white text-brand-700 shadow-soft' : 'text-slate-500')}>
          {label}
        </button>
      ))}
    </div>
  );
}

function Banner({ icon: Icon, tone, onClose, children }: { icon: LucideIcon; tone: 'amber' | 'green'; onClose: () => void; children: React.ReactNode }) {
  const cls = tone === 'amber' ? 'bg-amber-50 text-amber-900 ring-amber-200' : 'bg-green-50 text-green-900 ring-green-200';
  return (
    <div role="status" className={`mx-4 mt-2 flex items-center gap-3 rounded-2xl px-4 py-2 text-base font-semibold ring-1 ${cls}`}>
      <Icon size={22} className="shrink-0" aria-hidden="true" />
      <span className="flex-1">{children}</span>
      <button type="button" onClick={onClose} aria-label="Close" className="flex h-14 w-14 shrink-0 items-center justify-center"><X size={22} /></button>
    </div>
  );
}

const TABS: { to: string; icon: LucideIcon; label: Label }[] = [
  { to: '/', icon: House, label: UI.home },
  { to: '/beneficiaries', icon: Users, label: UI.navPeople },
  { to: '/record', icon: Mic, label: UI.speak },
  { to: '/anm', icon: Siren, label: UI.navAlerts },
  { to: '/month', icon: CalendarCheck, label: UI.navMonth },
];

/** Always-visible tabs, with the main action (Speak) as a raised round button in the middle. */
function BottomNav() {
  const unseen = useData().alerts.filter((a) => !a.seen).length;
  return (
    <nav aria-label="Main (mobile)" className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
      <ul className="mx-auto grid max-w-2xl grid-cols-5">
        {TABS.map(({ to, icon: Icon, label }) => (
          <li key={to} className="flex justify-center">
            {to === '/record' ? (
              <Link to={to} className="-mt-7 flex flex-col items-center text-sm font-bold text-rose-700">
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-rose-600 text-white shadow-rose ring-4 ring-white">
                  <Icon size={30} aria-hidden="true" />
                </span>
                <span>{pri(label)}</span>
                <span className="text-xs font-semibold opacity-75">{sec(label)}</span>
              </Link>
            ) : (
              <NavLink to={to} end className={({ isActive }) =>
                'relative flex min-h-[68px] w-full flex-col items-center justify-center gap-0.5 text-sm font-bold leading-tight ' +
                (isActive ? 'text-brand-700' : 'text-slate-500')}>
                {({ isActive }) => (
                  <>
                    <span className={'flex h-8 w-14 items-center justify-center rounded-full ' + (isActive ? 'bg-brand-100' : '')}>
                      <Icon size={22} aria-hidden="true" />
                    </span>
                    <span>{pri(label)}</span>
                    <span className="text-xs font-semibold opacity-75">{sec(label)}</span>
                    {to === '/anm' && unseen > 0 && (
                      <span className="absolute right-2 top-1 min-w-[1.5rem] rounded-full bg-red-600 px-1.5 text-center text-sm text-white ring-2 ring-white">{unseen}</span>
                    )}
                  </>
                )}
              </NavLink>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}
