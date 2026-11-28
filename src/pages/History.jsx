import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { AlertChip, BeneficiaryLine, ErrorBox, Page, RiskChip, Spinner, StatusChip, VisitType, fmtDate, fmtDateTime, useLoad } from '../components/ui'
import { B, useTr } from '../lang'
import { REFERRAL_STATUS, VISIT_TYPES } from '../labels'

export default function History() {
  const tr = useTr()
  const [f, setF] = useState({ beneficiary_id: '', visit_type: '', risk_level: '', date_from: '', date_to: '' })
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const bens = useLoad(() => api.beneficiaries({}))
  const { loading, data, error, reload } = useLoad(() => api.visits(f), [JSON.stringify(f)])

  return (
    <Page title={<B hi="डिजिटल रजिस्टर" en="Digital register" stack />} subtitle={<B hi="सभी दर्ज विज़िट" en="All recorded visits" />}>
      <details className="card" open>
        <summary className="cursor-pointer font-bold"><B hi="छाँटें" en="Filters" /></summary>
        <div className="mt-3 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="fb"><B hi="लाभार्थी" en="Beneficiary" /></label>
            <select id="fb" value={f.beneficiary_id} onChange={set('beneficiary_id')}>
              <option value="">{tr('सभी', 'All')}</option>
              {(bens.data || []).map((b) => <option key={b.id} value={b.id}>{b.name} · {b.beneficiary_code}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="ft"><B hi="विज़िट का प्रकार" en="Visit type" /></label>
            <select id="ft" value={f.visit_type} onChange={set('visit_type')}>
              <option value="">{tr('सभी', 'All')}</option>
              {Object.entries(VISIT_TYPES).map(([k, l]) => <option key={k} value={k}>{tr(l.hi, l.en)}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="fr"><B hi="जोखिम" en="Risk" /></label>
            <select id="fr" value={f.risk_level} onChange={set('risk_level')}>
              <option value="">{tr('सभी', 'All')}</option>
              <option value="high">{tr('खतरे का संकेत', 'High risk (danger sign)')}</option>
              <option value="none_detected">{tr('कोई खतरे का संकेत नहीं बताया', 'No danger sign reported')}</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><label htmlFor="fd1"><B hi="से" en="From" /></label><input id="fd1" type="date" value={f.date_from} onChange={set('date_from')} /></div>
            <div><label htmlFor="fd2"><B hi="तक" en="To" /></label><input id="fd2" type="date" value={f.date_to} onChange={set('date_to')} /></div>
          </div>
        </div>
      </details>

      {loading && <Spinner />}
      <ErrorBox error={error} onRetry={reload} />
      {data && data.length === 0 && <div className="card text-slate-600"><B hi="इन फ़िल्टर से कोई विज़िट नहीं मिली।" en="No visits match these filters." /></div>}
      <ul className="grid gap-2 md:grid-cols-2">
        {(data || []).map((v) => {
          const ref = v.alerts.flatMap((a) => a.referrals)[0]
          return (
            <li key={v.id}>
              <Link to={'/visits/' + v.id} className={'card block ' + (v.risk_level === 'high' ? 'border-l-8 border-l-red-700' : '')}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div><BeneficiaryLine b={v.beneficiary} /></div>
                  <StatusChip status={v.confirmation_status} />
                </div>
                <div className="mt-1 text-sm text-slate-600"><VisitType type={v.visit_type} /> · {fmtDateTime(v.visit_datetime)}</div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <RiskChip level={v.risk_level} />
                  {v.alerts.map((a) => <AlertChip key={a.id} status={a.status} />)}
                  {v.follow_up_date && <span className="text-xs text-slate-600"><B hi="फ़ॉलो-अप" en="Follow-up" /> {fmtDate(v.follow_up_date)}</span>}
                  {ref && <span className="chip bg-sky-100 text-sky-900"><B hi="रेफ़रल" en="Referral" />: <B hi={REFERRAL_STATUS[ref.status].hi} en={REFERRAL_STATUS[ref.status].en} /></span>}
                  {v.verified_at && <span className="chip bg-brand-100 text-brand-900">✔ <B hi="सत्यापित" en="Verified" /></span>}
                </div>
              </Link>
            </li>
          )
        })}
      </ul>
    </Page>
  )
}
