import { UI, pri, sec } from '../lib/phrases';

export function Footer() {
  return (
    <footer className="px-4 pb-4 pt-6 text-center text-base text-slate-500">
      <span>{pri(UI.footer)}</span> / {sec(UI.footer)}
    </footer>
  );
}
