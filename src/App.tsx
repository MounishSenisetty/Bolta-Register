import { useEffect, useState } from 'react';
import { Link, Route, Routes } from 'react-router-dom';
import { P, UI } from './lib/phrases';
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
    <div className="mx-auto flex min-h-screen max-w-2xl flex-col">
      <header className="bg-brand-700 px-4 py-3 text-white shadow">
        <Link to="/" className="flex min-h-[56px] items-center gap-3">
          <span className="text-3xl" aria-hidden="true">📒</span>
          <span className="leading-tight">
            <span className="block text-2xl font-extrabold" lang="hi">{UI.appName.hi}</span>
            <span className="block text-base text-brand-100">{UI.appName.en}</span>
          </span>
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
    </div>
  );
}
