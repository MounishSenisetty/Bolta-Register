import { useState } from 'react'
import { api } from '../api'
import { ErrorBox, Page, Spinner, fmtDate, useLoad } from '../components/ui'
import { B } from '../lang'

const TABS = [
  ['today', 'आज', 'Today'],
  ['pending', 'बाकी', 'Pending'],
  ['overdue', 'देर से', 'Overdue'],
  ['completed', 'पूरे', 'Done'],
]

export default function Tasks() {
  const [view, setView] = useState('today')
  const [err, setErr] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const { loading, data, error, reload } = useLoad(() => api.tasks(view), [view])

  const complete = async (id) => {
    setBusyId(id); setErr(null)
    try { await api.completeTask(id); reload() } catch (e) { setErr(e) } finally { setBusyId(null) }
  }

  return (
    <Page title={<B hi="कार्य और फ़ॉलो-अप" en="Tasks & follow-ups" stack />}>
      <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-200 p-1" role="tablist">
        {TABS.map(([k, hi, en]) => (
          <button key={k} role="tab" aria-selected={view === k} onClick={() => setView(k)}
            className={'min-h-[52px] rounded-lg px-1 text-xs font-bold ' + (view === k ? 'bg-white text-brand-700 shadow' : 'text-slate-700')}>
            <B hi={hi} en={en} stack />
          </button>
        ))}
      </div>
      {loading && <Spinner />}
      <ErrorBox error={error || err} onRetry={reload} />
      {data && data.length === 0 && <div className="card text-slate-600"><B hi="यहाँ कुछ नहीं है।" en="Nothing here." /></div>}
      <ul className="grid gap-2 md:grid-cols-2">
        {(data || []).map((t) => (
          <li key={t.id} className={'card flex items-center justify-between gap-3 ' + (t.overdue ? 'border-l-8 border-l-red-700' : '')}>
            <div>
              <div className="font-semibold">{t.title}</div>
              <div className={'text-sm ' + (t.overdue ? 'font-bold text-red-700' : 'text-slate-600')}>
                {t.status === 'completed'
                  ? <><B hi="पूरा हुआ" en="Completed" /> {fmtDate(t.completed_at)}</>
                  : <>{t.overdue ? <B hi="देर से — " en="Overdue · " /> : <B hi="तारीख " en="Due " />} {fmtDate(t.due_date)}</>}
              </div>
            </div>
            {t.status === 'pending' && (
              <button className="btn-primary !min-h-[52px] shrink-0" disabled={busyId === t.id} onClick={() => complete(t.id)}>
                {busyId === t.id ? '…' : <>✔ <B hi="हो गया" en="Done" /></>}
              </button>
            )}
          </li>
        ))}
      </ul>
    </Page>
  )
}
