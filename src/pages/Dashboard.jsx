import { Link } from 'react-router-dom'
import { api } from '../api'
import { SpeakButton } from '../components/Voice'
import { AlertChip, ErrorBox, Page, Spinner, Stat, fmtDate, useLoad } from '../components/ui'
import { B } from '../lang'
import { dashboardReadout } from '../readout'

export default function Dashboard() {
  const { loading, data, error, reload } = useLoad(() => api.asha())
  if (loading) return <Spinner />
  if (error) return <ErrorBox error={error} onRetry={reload} />

  return (
    <Page
      title={<B hi="नमस्ते — आज का काम" en="Hello — today's work" stack />}
      action={<SpeakButton compact hi={dashboardReadout(data, 'hi')} en={dashboardReadout(data, 'en')} />}
    >
      <div className="grid gap-2 md:grid-cols-2">
        <Link to="/assistant" className="btn-primary w-full text-lg">🎙️ <B hi="बोलकर विज़िट दर्ज करें" en="Record a visit by voice" /></Link>
        <Link to="/visits/new" className="btn-secondary w-full text-lg">➕ <B hi="लिखकर / एक बार बोलकर" en="Type or one-shot voice" /></Link>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat value={data.total_beneficiaries} label={<B hi="कुल लाभार्थी" en="Beneficiaries" stack />} />
        <Stat value={data.todays_scheduled} label={<B hi="आज की विज़िट" en="Scheduled today" stack />} />
        <Stat value={data.completed_today} label={<B hi="पूरी हुईं" en="Completed" stack />} tone="ok" />
        <Stat value={data.pending_today} label={<B hi="बाकी" en="Pending" stack />} tone={data.pending_today ? 'warn' : 'default'} />
      </div>
      {data.overdue > 0 && (
        <Link to="/tasks" className="block rounded-xl border-2 border-red-300 bg-red-50 p-3 font-semibold text-red-800">
          ⏰ {data.overdue} <B hi="कार्य देर से बाकी हैं" en={'overdue task' + (data.overdue > 1 ? 's' : '')} /> →
        </Link>
      )}

      <section className="space-y-2">
        <h2 className="text-lg font-bold"><B hi="उच्च जोखिम वाले मामले" en="High-risk cases" stack /></h2>
        {data.high_risk_alerts.length === 0 ? (
          <div className="card text-sm text-slate-600"><B hi="कोई खतरे का अलर्ट नहीं है।" en="No active danger-sign alerts." /></div>
        ) : (
          data.high_risk_alerts.map((a) => (
            <Link key={a.id} to={'/visits/' + a.visit_id} className="card block border-l-8 border-l-red-700">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold">{a.beneficiary?.name || <B hi="लाभार्थी तय नहीं" en="Unassigned beneficiary" />}</div>
                  <div className="text-sm text-red-800"><B hi={a.evidence?.label_hi || a.label} en={a.label} /></div>
                </div>
                <AlertChip status={a.status} />
              </div>
            </Link>
          ))
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold"><B hi="आने वाले फ़ॉलो-अप" en="Upcoming follow-ups" stack /></h2>
        {data.upcoming_followups.length === 0 ? (
          <div className="card text-sm text-slate-600"><B hi="अगले 7 दिनों में कुछ तय नहीं है।" en="Nothing scheduled in the next 7 days." /></div>
        ) : (
          data.upcoming_followups.map((t) => (
            <div key={t.id} className="card flex items-center justify-between gap-2">
              <span className="font-semibold">{t.title}</span>
              <span className="shrink-0 text-sm text-slate-600">{fmtDate(t.due_date)}</span>
            </div>
          ))
        )}
      </section>

      <Link to="/incentives" className="btn-secondary w-full md:w-auto md:px-8">💰 <B hi="प्रोत्साहन का हिसाब" en="Incentive tracking" /></Link>
    </Page>
  )
}
