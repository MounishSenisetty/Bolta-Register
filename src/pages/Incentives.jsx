import { useState } from 'react'
import { api } from '../api'
import { MicLabel, cleanDictation } from '../components/Voice'
import { ErrorBox, Page, Spinner, Stat, fmtDate, useLoad } from '../components/ui'
import { B, useTr } from '../lang'
import { INCENTIVE_STATUS } from '../labels'

const thisMonth = () => new Date().toISOString().slice(0, 7)

export default function Incentives() {
  const tr = useTr()
  const [month, setMonth] = useState(thisMonth())
  const [err, setErr] = useState(null)
  const [form, setForm] = useState({ activity: '', activity_date: new Date().toISOString().slice(0, 10), notes: '' })
  const sum = useLoad(() => api.incentiveSummary(month), [month])
  const list = useLoad(() => api.incentives(month), [month])

  const refresh = () => { sum.reload(); list.reload() }
  const add = async (e) => {
    e.preventDefault(); setErr(null)
    try { await api.createIncentive({ ...form, notes: form.notes || null }); setForm({ ...form, activity: '', notes: '' }); refresh() } catch (x) { setErr(x) }
  }
  const setStatus = async (id, status) => {
    setErr(null)
    try { await api.updateIncentive(id, { status }); refresh() } catch (x) { setErr(x) }
  }

  return (
    <Page narrow title={<B hi="प्रोत्साहन" en="Incentives" stack />}
      subtitle={<B hi="गतिविधियों का हिसाब। राशि सिर्फ़ सेटिंग से आती है — ऐप में कोई राशि तय नहीं है।" en="Activity tracking. Amounts are configuration only — none are built in." />}>
      <div><label htmlFor="m"><B hi="महीना" en="Month" /></label><input id="m" type="month" value={month} onChange={(e) => setMonth(e.target.value)} /></div>
      {sum.loading ? <Spinner /> : sum.data && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Stat value={sum.data.total_records} label={<B hi="दर्ज गतिविधियाँ" en="Activities recorded" stack />} />
            <Stat value={sum.data.amounts_configured ? '₹' + sum.data.total_configured_amount : '—'} label={<B hi="सेट की गई राशि" en="Configured amount" stack />} />
          </div>
          <div className="card text-sm">
            {Object.keys(sum.data.by_status).length === 0 && <B hi="इस महीने कोई रिकॉर्ड नहीं।" en="No records this month." />}
            {Object.entries(sum.data.by_status).map(([s, c]) => (
              <div key={s} className="flex justify-between py-1"><span><B hi={INCENTIVE_STATUS[s].hi} en={INCENTIVE_STATUS[s].en} /></span><b>{c}</b></div>
            ))}
          </div>
          {!sum.data.amounts_configured && <p className="text-xs text-slate-600"><B hi="कोई राशि सेट नहीं की गई है, इसलिए कुल राशि नहीं दिख रही।" en="No amounts are configured, so no total is shown." /></p>}
        </>
      )}
      <ErrorBox error={sum.error || list.error || err} />

      <form onSubmit={add} className="card space-y-3">
        <h2 className="font-bold"><B hi="गतिविधि जोड़ें" en="Record an activity" /></h2>
        <div><MicLabel htmlFor="a" onText={(t) => setForm((f) => ({ ...f, activity: cleanDictation(t) }))}><B hi="गतिविधि" en="Activity" /></MicLabel><input id="a" required value={form.activity} onChange={(e) => setForm({ ...form, activity: e.target.value })} placeholder={tr('जैसे: ANC घर की विज़िट', 'e.g. ANC home visit')} /></div>
        <div><label htmlFor="d"><B hi="तारीख" en="Date" /></label><input id="d" type="date" required value={form.activity_date} onChange={(e) => setForm({ ...form, activity_date: e.target.value })} /></div>
        <button className="btn-primary w-full"><B hi="जोड़ें" en="Add" /></button>
      </form>

      <ul className="grid gap-2 md:grid-cols-2">
        {(list.data || []).map((i) => (
          <li key={i.id} className="card">
            <div className="flex justify-between gap-2">
              <div><b>{i.activity}</b><div className="text-sm text-slate-600">{i.beneficiary_name || tr('कोई लाभार्थी नहीं', 'No beneficiary')} · {fmtDate(i.activity_date)}{i.visit_id ? ' · #' + i.visit_id : ''}</div></div>
              {i.amount != null && <b>₹{i.amount}</b>}
            </div>
            <select className="mt-2" value={i.status} onChange={(e) => setStatus(i.id, e.target.value)} aria-label="Incentive status">
              {Object.entries(INCENTIVE_STATUS).map(([s, l]) => <option key={s} value={s}>{tr(l.hi, l.en)}</option>)}
            </select>
          </li>
        ))}
      </ul>
    </Page>
  )
}
