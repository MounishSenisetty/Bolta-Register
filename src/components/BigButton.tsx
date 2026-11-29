import { pri, sec } from '../lib/phrases';
import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';
import type { Label } from '../lib/phrases';

/** Hindi on top, English underneath. */
export function Bi({ label, className = '' }: { label: Label; className?: string }) {
  return (
    <span className={'flex flex-col leading-tight ' + className}>
      <span>{pri(label)}</span>
      <span className="text-[0.78em] font-semibold opacity-75">{sec(label)}</span>
    </span>
  );
}

/** First letter of a name in a coloured circle (people are recognised by name, not photo). */
export function Avatar({ name, tone = 'brand' }: { name: string; tone?: 'brand' | 'red' }) {
  const cls = tone === 'red' ? 'bg-red-100 text-red-700' : 'bg-brand-100 text-brand-800';
  return <span aria-hidden="true" className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-xl font-extrabold ${cls}`}>{Array.from(name)[0]}</span>;
}

type Props = {
  label: Label;
  icon?: ReactNode;
  to?: string;
  onClick?: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  big?: boolean;
  className?: string;
  disabled?: boolean;
};

export function BigButton({ label, icon, to, onClick, variant = 'primary', big, className = '', disabled }: Props) {
  // Full class names, not `btn-${variant}`: Tailwind drops component classes it cannot find written out.
  const v = { primary: 'btn-primary', secondary: 'btn-secondary', danger: 'btn-danger', ghost: 'btn-ghost' }[variant];
  const solid = variant === 'primary' || variant === 'danger';
  const cls = `${v} w-full ${big ? 'min-h-[88px] justify-start gap-4 px-5 text-2xl' : ''} ${className}`;
  const inner = (
    <>
      {icon && (
        <span aria-hidden="true" className={`icon-badge ${big ? 'h-14 w-14' : 'h-9 w-9'} ${solid ? 'bg-white/20' : 'bg-brand-50 text-brand-700'} rounded-full`}>
          {icon}
        </span>
      )}
      <Bi label={label} className="text-left" />
    </>
  );
  return to ? <Link to={to} className={cls}>{inner}</Link> : <button type="button" onClick={onClick} className={cls} disabled={disabled}>{inner}</button>;
}

/** Screen title: icon badge, Hindi heading, English underneath. */
export function PageTitle({ icon, label, tone = 'brand' }: { icon: ReactNode; label: Label; tone?: 'brand' | 'red' }) {
  return (
    <h1 className="flex items-center gap-3 px-1">
      <span className={'icon-badge h-12 w-12 ' + (tone === 'red' ? 'bg-red-100 text-red-600' : 'bg-brand-100 text-brand-700')}>{icon}</span>
      <span className="leading-tight">
        <span className="block text-2xl font-extrabold">{pri(label)}</span>
        <span className="block text-base font-semibold text-slate-500">{sec(label)}</span>
      </span>
    </h1>
  );
}
