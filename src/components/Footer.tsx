import { UI } from '../lib/phrases';

export function Footer() {
  return (
    <footer className="mt-8 border-t border-slate-300 px-4 py-4 text-center text-base text-slate-700">
      <span lang="hi">{UI.footer.hi}</span> / {UI.footer.en}
    </footer>
  );
}
