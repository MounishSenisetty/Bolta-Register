import { useEffect, useState } from 'react'
import { B, currentLang, useLang } from '../lang'
import { ALERT_STATUS, CONF_STATUS, ERROR_HI, VISIT_TYPES } from '../labels'

const locale = () => (currentLang() === 'hi' ? 'hi-IN' : 'en-IN')
export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString(locale(), { day: '2-digit', month: 'short', year: 'numeric' }) : '—')
export const fmtDateTime = (d) =>
  d ? new Date(d).toLocaleString(locale(), { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—'

/** Visit type as bilingual text (Hindi first). */
export function VisitType({ type, fallback }) {
  const t = VISIT_TYPES[type]
  if (!t) return <B hi={fallback ? fallback.hi : 'प्रकार दर्ज नहीं'} en={fallback ? fallback.en : 'Type not recorded'} />
  return <B hi={t.hi} en={t.en} />
}

export function Spinner({ label }) {
  return (
    <div className="flex items-center justify-center gap-3 py-10 text-slate-600" role="status">
      <span className="h-6 w-6 animate-spin rounded-full border-4 border-brand-100 border-t-brand-600" />
      <span>{label || <B hi="लोड हो रहा है…" en="Loading…" />}</span>
    </div>
  )
}

export function ErrorBox({ error, onRetry }) {
  const { lang } = useLang()
  if (!error) return null
  const hi = lang === 'hi' ? ERROR_HI[error.code] : null
  return (
    <div className="rounded-xl border-2 border-red-300 bg-red-50 p-4 text-red-900" role="alert">
      <p className="font-bold">
        {error.code === 'network' ? <B hi="कनेक्शन की समस्या" en="Connection problem" /> : <B hi="ध्यान दें" en="Needs attention" />}
      </p>
      {hi && <p className="mt-1 font-semibold">{hi}</p>}
      <p className={'text-sm ' + (hi ? 'mt-1 opacity-80' : 'mt-1')}>{error.message}</p>
      {onRetry && <button className="btn-ghost mt-3" onClick={onRetry}><B hi="फिर कोशिश करें" en="Try again" /></button>}
    </div>
  )
}

export function useLoad(fn, deps = []) {
  const [state, setState] = useState({ loading: true, data: null, error: null })
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let live = true
    setState((s) => ({ ...s, loading: true, error: null }))
    fn().then(
      (data) => live && setState({ loading: false, data, error: null }),
      (error) => live && setState({ loading: false, data: null, error }),
    )
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick])
  return { ...state, reload: () => setTick((t) => t + 1) }
}

export function Page({ title, subtitle, children, action, narrow }) {
  return (
    <div className={'space-y-4 ' + (narrow ? 'mx-auto max-w-3xl' : '')}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold leading-snug text-ink">{title}</h1>
          {subtitle && <p className="text-sm text-slate-600">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </div>
  )
}

export function Stat({ value, label, tone = 'default' }) {
  const tones = {
    default: 'border-slate-200 bg-white text-ink',
    danger: 'border-red-300 bg-red-50 text-red-800',
    warn: 'border-amber-300 bg-amber-50 text-amber-900',
    ok: 'border-brand-100 bg-brand-50 text-brand-900',
  }
  return (
    <div className={'rounded-2xl border-2 p-4 ' + tones[tone]}>
      <div className="text-3xl font-extrabold leading-none">{value ?? '—'}</div>
      <div className="mt-2 text-sm font-semibold">{label}</div>
    </div>
  )
}

export function AlertChip({ status }) {
  const cls = {
    confirmed: 'bg-red-700 text-white',
    provisional: 'bg-amber-400 text-amber-950',
    reviewed: 'bg-sky-100 text-sky-900',
    resolved: 'bg-slate-200 text-slate-700',
  }[status] || 'bg-slate-200 text-slate-700'
  const l = ALERT_STATUS[status] || { hi: status, en: status }
  return <span className={'chip ' + cls}><B hi={l.hi} en={l.en} /></span>
}

export function StatusChip({ status }) {
  const cls = {
    draft: 'bg-slate-200 text-slate-800',
    incomplete: 'bg-amber-100 text-amber-900',
    pending_confirmation: 'bg-sky-100 text-sky-900',
    confirmed: 'bg-brand-100 text-brand-900',
  }[status] || 'bg-slate-200'
  const l = CONF_STATUS[status] || { hi: status, en: status }
  return <span className={'chip ' + cls}><B hi={l.hi} en={l.en} /></span>
}

export function RiskChip({ level }) {
  if (level === 'high') return <span className="chip bg-red-700 text-white">⚠ <B hi="खतरे का संकेत" en="HIGH RISK" /></span>
  if (level === 'none_detected') return <span className="chip bg-slate-100 text-slate-700"><B hi="कोई खतरे का संकेत नहीं बताया" en="No danger sign reported" /></span>
  return <span className="chip bg-slate-100 text-slate-600"><B hi="जाँच नहीं हुई" en="Not assessed" /></span>
}

export function BeneficiaryLine({ b }) {
  if (!b) return <span className="text-slate-500"><B hi="लाभार्थी चुना नहीं गया" en="Beneficiary not selected" /></span>
  return (
    <span>
      <b>{b.name}</b>{' '}
      <span className="text-sm text-slate-600">
        · {b.beneficiary_code}
        {b.village ? ' · ' + b.village : ''}
        {b.husband_guardian_name ? ' · ' + (currentLang() === 'hi' ? 'पति/अभिभावक ' : 'w/o ') + b.husband_guardian_name : ''}
      </span>
    </span>
  )
}

export function Disclaimer() {
  return (
    <p className="text-xs text-slate-500">
      <B hi="यह केवल सहायक सुविधा है, बीमारी की पहचान नहीं। नियम जाँच के लिए तय हैं और डॉक्टरी पुष्टि ज़रूरी है। यह ऐप कोई SMS/WhatsApp नहीं भेजता।"
        en="Decision-support only — not a diagnosis. Rules are prototype settings pending clinical validation. This app sends no SMS/WhatsApp." />
    </p>
  )
}
