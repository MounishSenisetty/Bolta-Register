import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { MicLabel, cleanDictation } from '../components/Voice'
import { ErrorBox, Page, Spinner, useLoad } from '../components/ui'
import { B, useTr } from '../lang'

export default function Beneficiaries() {
  const tr = useTr()
  const [q, setQ] = useState('')
  const [debounced, setDebounced] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 300)
    return () => clearTimeout(t)
  }, [q])
  const { loading, data, error, reload } = useLoad(() => api.beneficiaries({ q: debounced }), [debounced])
  const dups = useLoad(() => api.duplicates())
  const dupNames = new Set((dups.data || []).flat().map((b) => b.id))

  return (
    <Page
      title={<B hi="लाभार्थी" en="Beneficiaries" stack />}
      action={<Link to="/beneficiaries/new" className="btn-primary !min-h-[48px]">+ <B hi="नया दर्ज करें" en="Register" /></Link>}
    >
      <div>
        <MicLabel htmlFor="search" onText={(t) => setQ(cleanDictation(t))}><B hi="नाम से खोजें" en="Search by name" /></MicLabel>
        <input id="search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('जैसे: सुनीता', 'e.g. Sunita')} />
      </div>
      {loading && <Spinner />}
      <ErrorBox error={error} onRetry={reload} />
      {data && data.length === 0 && <div className="card text-slate-600"><B hi="कोई लाभार्थी नहीं मिला।" en="No beneficiaries found." /></div>}
      <ul className="grid gap-2 md:grid-cols-2">
        {(data || []).map((b) => (
          <li key={b.id}>
            <Link to={'/beneficiaries/' + b.id} className="card block">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-lg font-bold">{b.name}</div>
                  <div className="text-sm text-slate-600">
                    {b.beneficiary_code} · {b.village || tr('गाँव दर्ज नहीं', 'village n/a')}
                    {b.kind === 'child' ? ' · ' + tr('बच्चा', 'child') : b.age ? ' · ' + b.age + ' ' + tr('वर्ष', 'yrs') : ''}
                  </div>
                  {b.husband_guardian_name && (
                    <div className="text-sm text-slate-600"><B hi="पति/अभिभावक" en="Husband/guardian" />: {b.husband_guardian_name}</div>
                  )}
                </div>
                <div className="flex flex-col items-end gap-1">
                  {b.pregnancy_status === 'pregnant' && <span className="chip bg-brand-100 text-brand-900"><B hi="गर्भवती" en="Pregnant" /></span>}
                  {dupNames.has(b.id) && <span className="chip bg-amber-100 text-amber-900"><B hi="इसी नाम का और है" en="Same name exists" /></span>}
                </div>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </Page>
  )
}
