import { useEffect, useState } from 'react';
import { Link, NavLink, Route, Routes } from 'react-router-dom';
import { P, UI, type Label } from './lib/phrases';
import { useData } from './components/useData';
import { NO_HINDI_VOICE_EVENT, speak } from './voice/speak';
import { processPending } from './lib/store';
import { ExtractError, extractVisit } from './api';
import { Footer } from './components/Footer';
import Home from './pages/Home';
import Record from './pages/Record';
import Beneficiaries from './pages/Beneficiaries';
import Anm from './pages/Anm';
import Month from './pages/Month';

export default function App() {
  const [noVoice, setNoVoice] = useState(false);
  const [sentNotice, setSentNotice] = useState(false);
  useEffect(() => {
    const on = () => setNoVoice(true);
    window.addEventListener(NO_HINDI_VOICE_EVENT, on);
    return () => window.removeEventListener(NO_HINDI_VOICE_EVENT, on);
  }, []);

  // Offline queue: send pending visits on app load and whenever the network comes back.
  useEffect(() => {
    const flush = async () => {
      const sent = await processPending(extractVisit, (e) => e instanceof ExtractError && e.retry);
      if (sent) { setSentNotice(true); speak(P.pendingDone.speak); }
    };
    flush();
    window.addEventListener('online', flush);
    return () => window.removeEventListener('online', flush);
  }, []);

  return (
    <div className="mx-auto flex min-h-screen max-w-2xl flex-col pb-24">
      <header className="bg-brand-700 px-4 py-1 text-white shadow">
        <Link to="/" className="flex min-h-[56px] items-center gap-3">
          <span className="text-2xl" aria-hidden="true">📒</span>
          <span className="text-xl font-extrabold" lang="hi">{UI.appName.hi}</span>
          <span className="text-base text-brand-100">{UI.appName.en}</span>
        </Link>
      </header>
      {noVoice && (
        <div role="status" className="bg-amber-100 px-4 py-3 text-lg font-semibold text-amber-900">
          🔇 {P.noHindiVoice.show}
          <button type="button" className="ml-3 underline" onClick={() => setNoVoice(false)}>OK</button>
        </div>
      )}
      {sentNotice && (
        <div role="status" className="bg-green-100 px-4 py-3 text-lg font-semibold text-green-900">
          📤 <span lang="hi">{P.pendingDone.speak}</span> <span className="text-base font-normal">{P.pendingDone.show}</span>
          <button type="button" className="ml-3 underline" onClick={() => setSentNotice(false)}>OK</button>
        </div>
      )}
      <main className="flex-1 px-4 py-4">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/record" element={<Record />} />
          <Route path="/beneficiaries" element={<Beneficiaries />} />
          <Route path="/anm" element={<Anm />} />
          <Route path="/month" element={<Month />} />
          <Route path="*" element={<Home />} />
        </Routes>
      </main>
      <Footer />
      <BottomNav />
    </div>
  );
}

const TABS: { to: string; icon: string; label: Label }[] = [
  { to: '/', icon: '🏠', label: UI.home },
  { to: '/record', icon: '🎤', label: UI.speak },
  { to: '/beneficiaries', icon: '👩', label: UI.navPeople },
  { to: '/anm', icon: '🚨', label: UI.navAlerts },
];

/** Always-visible tabs, so no screen is a dead end. */
function BottomNav() {
  const unseen = useData().alerts.filter((a) => !a.seen).length;
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 border-t-2 border-slate-300 bg-white pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto grid max-w-2xl grid-cols-4">
        {TABS.map((t) => (
          <li key={t.to}>
            <NavLink to={t.to} end className={({ isActive }) =>
              'relative flex min-h-[64px] flex-col items-center justify-center text-sm font-bold leading-tight ' +
              (isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-700')}>
              <span className="text-2xl" aria-hidden="true">{t.icon}</span>
              <span lang="hi">{t.label.hi}</span>
              <span className="text-xs font-medium">{t.label.en}</span>
              {t.to === '/anm' && unseen > 0 && (
                <span className="absolute right-3 top-1 min-w-[1.5rem] rounded-full bg-red-700 px-1.5 text-center text-sm text-white">{unseen}</span>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
