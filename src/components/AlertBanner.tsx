import { P, REASON, UI } from '../lib/phrases';

export function AlertBanner({ reasons }: { reasons: string[] }) {
  return (
    <div role="alert" className="-mx-4 bg-red-700 px-4 py-5 text-white">
      <p className="text-3xl font-extrabold">🚨 {UI.highRisk.hi} / {UI.highRisk.en}</p>
      <p className="mt-2 text-xl font-bold" lang="hi">{P.highRisk.speak}</p>
      <p className="text-base opacity-90">{P.highRisk.show}</p>
      <ul className="mt-3 space-y-1 text-lg">
        {reasons.map((r) => <li key={r}>• <span lang="hi">{REASON[r]?.hi ?? r}</span> / {REASON[r]?.en ?? r}</li>)}
      </ul>
    </div>
  );
}
