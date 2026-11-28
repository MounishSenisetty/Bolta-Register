import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';
import type { Label } from '../lib/phrases';

/** Hindi on top, English underneath. */
export function Bi({ label, className = '' }: { label: Label; className?: string }) {
  return (
    <span className={'flex flex-col leading-tight ' + className}>
      <span lang="hi">{label.hi}</span>
      <span className="text-[0.8em] font-medium opacity-80">{label.en}</span>
    </span>
  );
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
  const cls = `${v} w-full ${big ? 'min-h-[96px] text-2xl' : ''} ${className}`;
  const inner = (
    <>
      {icon && <span aria-hidden="true" className={big ? 'text-4xl' : 'text-2xl'}>{icon}</span>}
      <Bi label={label} className="text-left" />
    </>
  );
  return to ? <Link to={to} className={cls}>{inner}</Link> : <button type="button" onClick={onClick} className={cls} disabled={disabled}>{inner}</button>;
}
