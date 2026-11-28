import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { AlertChip, ErrorBox, Page, Spinner, Stat, fmtDateTime, useLoad } from '../components/ui'
import { B, useLang } from '../lang'
import { REFERRAL_STATUS } from '../labels'

const FILTERS = [
  ['active', 'सक्रिय', 'Active'],
  ['provisional', 'अनंतिम', 'Provisional'],
  ['confirmed', 'पुष्ट', 'Confirmed'],
  ['reviewed', 'समीक्षित', 'Reviewed'],
  ['resolved', 'निपटाए', 'Resolved'],
]

export default function AnmDashboard() {
  const { lang } = useLang()
  const [filter, setFilter] = useState('active')
  const stats = useLoad(() => api.anm())
  const list = useLoad(() => api.alerts(filter === 'active' ? { active_only: true } : { status: filter }), [filter])

  return (
    <Page title={<B hi="एएनएम डैशबोर्ड" en="ANM dashboard" stack />}
      subtitle={<B hi="नियम-आधारित खतरे के अलर्ट" en="High-risk alerts from the deterministic rule engine" />}>
      {stats.loading ? <Spinner /> : stats.error ? <ErrorBox error={stats.error} onRetry={stats.reload} /> : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
          <Stat value={stats.data.confirmed_alerts} label={<B hi="पुष्ट अलर्ट" en="Confirmed alerts" stack />} tone={stats.data.confirmed_alerts ? 'danger' : 'default'} />
          <Stat value={stats.data.provisional_alerts} label={<B hi="अनंतिम अलर्ट" en="Provisional alerts" stack />} tone={stats.data.provisional_alerts ? 'warn' : 'default'} />
          <Stat value={stats.data.high_risk_beneficiaries} label={<B hi="उच्च जोखिम लाभार्थी" en="High-risk beneficiaries" stack />} />
          <Stat value={stats.data.open_referrals} label={<B hi="खुले रेफ़रल" en="Open referrals" stack />} />
          <Stat value={stats.data.unverified_visits} label={<B hi="सत्यापन बाकी" en="Visits to verify" stack />} />
          <Stat value={stats.data.resolved_alerts} label={<B hi="निपटाए गए" en="Resolved" stack />} tone="ok" />
        </div>
      )}

      <div className="flex gap-2 overflow-x-auto pb-1" role="tablist">
        {FILTERS.map(([k, hi, en]) => (
          <button key={k} role="tab" aria-selected={filter === k} onClick={() => setFilter(k)}
            className={'min-h-[48px] shrink-0 rounded-full px-4 text-sm font-bold ' + (filter === k ? 'bg-brand-600 text-white' : 'border border-slate-300 bg-white text-slate-700')}>
            <B hi={hi} en={en} />
          </button>
        ))}
      </div>

      {list.loading && <Spinner />}
      <ErrorBox error={list.error} onRetry={list.reload} />
      {list.data && list.data.length === 0 && <div className="card text-slate-600"><B hi="इस सूची में कोई अलर्ट नहीं।" en="No alerts in this view." /></div>}
      <ul className="grid gap-2 lg:grid-cols-2">
        {(list.data || []).map((a) => {
          const ref = a.referrals[a.referrals.length - 1]
          return (
            <li key={a.id}>
              <Link to={'/anm/alerts/' + a.id} className={'card block border-l-8 ' + (a.status === 'confirmed' ? 'border-l-red-700' : a.status === 'provisional' ? 'border-l-amber-400' : 'border-l-slate-300')}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-lg font-bold">{a.beneficiary?.name || <B hi="लाभार्थी अभी तय नहीं" en="Beneficiary not yet assigned" />}</div>
                    <div className="font-semibold text-red-800"><B hi={a.evidence.label_hi || a.label} en={a.label} /></div>
                    <div className="text-sm text-slate-600">{a.beneficiary?.village || ''} · #{a.visit_id} · {fmtDateTime(a.created_at)}</div>
                  </div>
                  <AlertChip status={a.status} />
                </div>
                <div className="mt-2 text-sm">
                  <B hi="आधार" en="Evidence" />: <b>{Object.entries(a.evidence.values || {}).map(([k, v]) => k.replace(/_/g, ' ') + ' ' + (Array.isArray(v) ? v.join(', ') : v)).join(' · ')}</b>
                </div>
                {ref && <div className="mt-1 text-sm"><B hi="रेफ़रल" en="Referral" />: <b>{lang === 'hi' ? REFERRAL_STATUS[ref.status].hi : REFERRAL_STATUS[ref.status].en}</b></div>}
              </Link>
            </li>
          )
        })}
      </ul>
    </Page>
  )
}
