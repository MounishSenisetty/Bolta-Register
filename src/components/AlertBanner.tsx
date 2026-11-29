import { Siren } from 'lucide-react';
import { P, REASON, UI } from '../lib/phrases';

export function AlertBanner({ reasons }: { reasons: string[] }) {
  return (
    <div role="alert" className="rounded-3xl bg-red-600 p-4 text-white shadow-soft">
      <p className="flex items-center gap-3 text-2xl font-extrabold">
        <span className="icon-badge h-12 w-12 animate-pulse rounded-full bg-white/20"><Siren size={26} aria-hidden="true" /></span>
        {UI.highRisk.hi} / {UI.highRisk.en}
      </p>
      <p className="mt-3 text-xl font-bold leading-snug" lang="hi">{P.highRisk.speak}</p>
      <p className="text-base text-red-100">{P.highRisk.show}</p>
      <ul className="mt-3 flex flex-wrap gap-2">
        {reasons.map((r) => (
          <li key={r} className="chip bg-white text-base text-red-700"><span lang="hi">{REASON[r]?.hi ?? r}</span> / {REASON[r]?.en ?? r}</li>
        ))}
      </ul>
    </div>
  );
}
