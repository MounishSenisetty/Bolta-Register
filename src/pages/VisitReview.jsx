import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api'
import { SpeakButton, VoiceInput, cleanDictation } from '../components/Voice'
import { AlertChip, Disclaimer, ErrorBox, Page, Spinner, StatusChip, fmtDate, fmtDateTime } from '../components/ui'
import { B, useLang, useTr } from '../lang'
import { FIELDS, SYMPTOMS, VISIT_TYPES } from '../labels'
import { visitReadout } from '../readout'

/* ---------- form <-> record helpers ---------- */
const toForm = (v) => {
  const e = v.extraction
  const sym = {}
  ;(e.symptoms || []).forEach((s) => { sym[s] = 'present' })
  ;(e.negated_symptoms || []).forEach((s) => { sym[s] = 'absent' })
  return {
    visit_type: e.visit_type || '',
    pregnancy_month: e.pregnancy_month ?? '',
    blood_pressure_systolic: e.blood_pressure_systolic ?? '',
    blood_pressure_diastolic: e.blood_pressure_diastolic ?? '',
    hemoglobin: e.hemoglobin ?? '',
    weight_kg: e.weight_kg ?? '',
    sym,
    other_symptoms: (e.other_symptoms || []).join(', '),
    ifa: e.ifa_supplementation === true ? 'true' : e.ifa_supplementation === false ? 'false' : '',
    vaccine_name: e.vaccine_name || '',
    child_name: e.child_name || '',
    follow_up_date: v.follow_up_date || '',
  }
}
const num = (x) => (x === '' ? null : Number(x))
const changesOf = (f, v) => {
  const e = v.extraction
  const out = {}
  const put = (k, val) => { if (JSON.stringify(val) !== JSON.stringify(e[k] ?? null)) out[k] = val }
  put('visit_type', f.visit_type || null)
  put('pregnancy_month', num(f.pregnancy_month))
  put('blood_pressure_systolic', num(f.blood_pressure_systolic))
  put('blood_pressure_diastolic', num(f.blood_pressure_diastolic))
  put('hemoglobin', num(f.hemoglobin))
  put('weight_kg', num(f.weight_kg))
  const present = Object.keys(SYMPTOMS).filter((s) => f.sym[s] === 'present')
  const absent = Object.keys(SYMPTOMS).filter((s) => f.sym[s] === 'absent')
  const eq = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...(b || [])].sort())
  if (!eq(present, e.symptoms)) out.symptoms = present
  if (!eq(absent, e.negated_symptoms)) out.negated_symptoms = absent
  const other = f.other_symptoms.split(',').map((s) => s.trim()).filter(Boolean)
  if (!eq(other, e.other_symptoms)) out.other_symptoms = other
  put('ifa_supplementation', f.ifa === '' ? null : f.ifa === 'true')
  put('vaccine_name', f.vaccine_name.trim() || null)
  put('child_name', f.child_name.trim() || null)
  return out
}

/* ---------- small pieces ---------- */
function Summary({ label, value, warn }) {
  const empty = value === null || value === undefined || value === ''
  return (
    <div className={'flex items-center justify-between gap-3 rounded-xl px-3 py-3 ' + (warn ? 'bg-amber-50 ring-2 ring-amber-300' : 'bg-slate-50')}>
      <span className="text-slate-600">{label}</span>
      <span className={'text-right text-lg font-bold ' + (empty ? 'text-slate-400' : 'text-ink')}>
        {warn && '⚠ '}
        {empty ? <span className="text-sm font-semibold"><B hi="दर्ज नहीं" en="Not recorded" /></span> : value}
      </span>
    </div>
  )
}

function Field({ label, missing, children }) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <label className="!mb-0">{label}</label>
        {missing && <span className="chip bg-slate-200 text-slate-800"><B hi="दर्ज नहीं" en="Not recorded" /></span>}
      </div>
      {children}
    </div>
  )
}

function Orig({ visit, k, current }) {
  const o = visit.original_values[k]
  if (o === undefined || o === null || JSON.stringify(o) === JSON.stringify(current)) return null
  return <p className="mt-1 text-xs text-slate-500"><B hi="शुरू में बताया गया" en="Originally reported" />: <b>{String(o)}</b></p>
}

export default function VisitReview() {
  const tr = useTr()
  const { lang } = useLang()
  const { id } = useParams()
  const [visit, setVisit] = useState(null)
  const [form, setForm] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)
  const [editing, setEditing] = useState(false)
  const [answer, setAnswer] = useState('')
  const [answerVoice, setAnswerVoice] = useState(false)
  const [search, setSearch] = useState('')
  const [results, setResults] = useState([])
  const [audit, setAudit] = useState(null)

  const accept = useCallback((v) => { setVisit(v); setForm(toForm(v)) }, [])

  useEffect(() => {
    setLoading(true)
    api.visit(id).then(accept, setError).finally(() => setLoading(false))
  }, [id, accept])

  useEffect(() => {
    if (search.trim().length < 2) { setResults([]); return undefined }
    const t = setTimeout(() => api.beneficiaries({ q: search.trim() }).then(setResults, () => setResults([])), 300)
    return () => clearTimeout(t)
  }, [search])

  if (loading) return <Spinner />
  if (!visit) return <ErrorBox error={error} />

  const e = visit.extraction
  const finalized = !!visit.finalized_at
  const set = (k) => (ev) => setForm({ ...form, [k]: ev.target.value })
  const missingSet = new Set([...(visit.missing.mandatory || []), ...(visit.missing.recommended || [])])
  const changes = changesOf(form, visit)
  const dirty = Object.keys(changes).length > 0 || (form.follow_up_date || '') !== (visit.follow_up_date || '')

  const run = async (fn, okMsg) => {
    setBusy(true); setError(null); setNotice(null)
    try { const v = await fn(); if (v) accept(v); if (okMsg) setNotice(okMsg); return v } catch (x) { setError(x); return null } finally { setBusy(false) }
  }
  const savePatch = (extra = {}) => {
    const body = { fields: changes, ...extra }
    if ((form.follow_up_date || '') !== (visit.follow_up_date || '') && form.follow_up_date) body.follow_up_date = form.follow_up_date
    return api.patchVisit(visit.id, body)
  }
  const onSave = async () => {
    const v = await run(() => savePatch(), tr('बदलाव सेव हुए।', 'Changes saved.'))
    if (v) setEditing(false)
  }
  const onConfirmAsReported = (keys) => run(() => savePatch({ confirm_as_reported: keys }))
  const onChooseBeneficiary = (bid) => run(() => api.patchVisit(visit.id, { beneficiary_id: bid }))
  const onClarify = async () => {
    const v = await run(() => api.clarify(visit.id, answer.trim(), answerVoice ? 'voice' : 'text'), tr('जवाब जोड़ा गया।', 'Answer added.'))
    if (v) { setAnswer(''); setAnswerVoice(false) }
  }
  const onConfirm = () => run(async () => {
    if (dirty) await savePatch()
    return api.confirm(visit.id)
  }, tr('विज़िट रजिस्टर में सेव हो गई।', 'Visit saved to the register.'))
  const loadAudit = () => api.audit(visit.id).then(setAudit, setError)

  /* ---------- derived ---------- */
  const risk = visit.risk || {}
  const high = risk.level === 'high'
  const candidates = visit.candidates || []
  const needsBeneficiary = !visit.beneficiary_id
  const mand = (visit.missing.mandatory || []).filter((m) => m !== 'beneficiary')
  const fieldName = (m) => (FIELDS[m] ? (lang === 'hi' ? FIELDS[m].hi : FIELDS[m].en) : m.replace(/_/g, ' '))
  const sName = (s) => (SYMPTOMS[s] ? (lang === 'hi' ? SYMPTOMS[s].hi : SYMPTOMS[s].en) : s)
  const flagged = (k) => visit.flags[k] && visit.flags[k].status !== 'confirmed_as_reported'
  const bpWarn = flagged('blood_pressure_systolic') || flagged('blood_pressure_diastolic')
  const symWarn = (e.symptoms || []).some((s) => flagged('symptom:' + s))
  const showQuestions = !finalized && visit.questions.length > 0 && visit.clarifications_remaining > 0

  // things needing the worker's attention (BP shown once)
  const attention = []
  const seenBp = { done: false }
  Object.entries(visit.flags).forEach(([k, fl]) => {
    if (fl.status === 'confirmed_as_reported') return
    if (k.startsWith('blood_pressure')) {
      if (seenBp.done) return
      seenBp.done = true
      attention.push({ id: 'bp', title: <B hi="ब्लड प्रेशर" en="Blood pressure" />, fl, keys: ['blood_pressure_systolic', 'blood_pressure_diastolic'].filter((x) => visit.flags[x] && visit.flags[x].status !== 'confirmed_as_reported') })
    } else if (k.startsWith('symptom:')) {
      attention.push({ id: k, title: sName(k.slice(8)), fl, keys: [k] })
    } else {
      attention.push({ id: k, title: fieldName(k), fl, keys: [k] })
    }
  })

  return (
    <Page narrow
      title={finalized ? <B hi="विज़िट रिकॉर्ड" en="Visit record" stack /> : <B hi="जाँचें और पुष्टि करें" en="Check & confirm" stack />}
      subtitle={'#' + visit.id + ' · ' + fmtDateTime(visit.visit_datetime)}
      action={<SpeakButton compact hi={visitReadout(visit, 'hi')} en={visitReadout(visit, 'en')} />}>

      {finalized && (
        <div className="rounded-2xl bg-brand-50 p-4 text-brand-900">
          <div className="flex flex-wrap items-center gap-2">
            <b className="text-lg">✔ <B hi="रजिस्टर में सेव हो गया" en="Saved to register" /></b>
            <StatusChip status={visit.confirmation_status} />
            {visit.verified_at && <span className="chip bg-white text-brand-900">✔ <B hi={'सत्यापित: ' + visit.verified_by} en={'Verified by ' + visit.verified_by} /></span>}
          </div>
          {visit.follow_up_date && <p className="mt-1 text-sm"><B hi="अगला फ़ॉलो-अप" en="Follow-up" />: <b>{fmtDate(visit.follow_up_date)}</b></p>}
          {visit.confirmation_status === 'incomplete' && <p className="mt-1 text-sm"><B hi="कुछ ज़रूरी जानकारी बाकी है, इसलिए ‘अधूरा’ है।" en="Marked incomplete: some required information is missing." /></p>}
        </div>
      )}

      {/* 1. Who */}
      <section className={'card ' + (needsBeneficiary ? 'ring-2 ring-red-400' : '')}>
        {visit.beneficiary ? (
          <div className="flex items-center justify-between gap-3">
            <Link to={'/beneficiaries/' + visit.beneficiary.id} className="min-w-0">
              <div className="truncate text-xl font-bold">{visit.beneficiary.name}</div>
              <div className="truncate text-sm text-slate-600">{visit.beneficiary.village || '—'} · {visit.beneficiary.beneficiary_code}</div>
            </Link>
          </div>
        ) : (
          <p className="text-lg font-bold text-red-800"><B hi="यह विज़िट किसकी है? चुनें" en="Who is this visit for? Choose" /></p>
        )}
        {candidates.length > 1 && needsBeneficiary && <p className="mt-1 text-sm font-semibold text-amber-900"><B hi="इस नाम के कई लोग हैं। सही व्यक्ति चुनें:" en="Several people have this name. Pick the right one:" /></p>}
        {visit.match_note && needsBeneficiary && <p className="mt-1 text-sm text-slate-700">{visit.match_note}</p>}
        {!finalized && (needsBeneficiary || candidates.length > 1) && (
          <ul className="mt-3 space-y-2">
            {candidates.map((c) => (
              <li key={c.id}>
                <button type="button" disabled={busy} onClick={() => onChooseBeneficiary(c.id)}
                  className={'btn-ghost w-full !justify-start !py-3 text-left ' + (visit.beneficiary_id === c.id ? '!bg-brand-100 ring-2 ring-brand-600' : '')}>
                  <span><b className="text-lg">{c.name}</b><br /><span className="text-xs font-normal">{c.village || '—'} · {tr('पति/अभिभावक', 'w/o')} {c.husband_guardian_name || '—'} · {c.beneficiary_code}</span></span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {!finalized && (
          <details className="mt-2">
            <summary className="cursor-pointer text-sm font-semibold text-brand-700">{visit.beneficiary ? <B hi="किसी और को चुनें" en="Choose someone else" /> : <B hi="दूसरा नाम खोजें" en="Search another name" />}</summary>
            <div className="mt-2 flex items-center gap-2">
              <input value={search} onChange={(ev) => setSearch(ev.target.value)} placeholder={tr('नाम लिखें या बोलें', 'Type or speak a name')} />
              <VoiceInput compact onTranscript={(t) => setSearch(cleanDictation(t))} />
            </div>
            <ul className="mt-2 space-y-2">
              {results.map((c) => (
                <li key={c.id}>
                  <button type="button" disabled={busy} onClick={() => onChooseBeneficiary(c.id)} className="btn-ghost w-full !justify-start text-left">
                    <span><b>{c.name}</b><br /><span className="text-xs font-normal">{c.village || '—'} · {c.beneficiary_code}</span></span>
                  </button>
                </li>
              ))}
            </ul>
            <Link to="/beneficiaries/new" className="mt-2 inline-block text-sm font-semibold text-brand-700 underline"><B hi="नया लाभार्थी दर्ज करें" en="Register a new beneficiary" /></Link>
          </details>
        )}
      </section>

      {/* 2. Danger */}
      {high && (
        <section className="rounded-2xl border-4 border-red-700 bg-red-50 p-4" aria-live="polite">
          <h2 className="text-xl font-extrabold text-red-800">⚠ <B hi="खतरे का संकेत" en="Danger sign" /></h2>
          <ul className="mt-2 space-y-3">
            {risk.findings.map((f) => {
              const stored = (visit.alerts || []).find((a) => a.rule_id === f.rule_id)
              const status = stored ? stored.status : f.basis_confirmed ? 'confirmed' : 'provisional'
              return (
                <li key={f.rule_id} className="rounded-xl bg-white p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <b className="text-lg text-red-800"><B hi={f.label_hi} en={f.label} /></b>
                    <AlertChip status={finalized ? status : 'provisional'} />
                  </div>
                  <p className="mt-2 font-semibold"><B hi={f.guidance_hi} en={f.guidance} /></p>
                  <div className="mt-2"><SpeakButton compact hi={'चेतावनी। ' + f.label_hi + '। ' + f.guidance_hi} en={'Warning. ' + f.label + '. ' + f.guidance} /></div>
                  <details className="mt-2 text-sm text-slate-600">
                    <summary className="cursor-pointer font-semibold"><B hi="कारण देखें" en="Why?" /></summary>
                    <p className="mt-1"><B hi="नियम" en="Rule" />: <B hi={f.rule_hi} en={f.rule} /></p>
                    <p><B hi="आधार" en="Evidence" />: <b>{Object.entries(f.evidence).map(([k, v]) => k.replace(/_/g, ' ') + ' = ' + (Array.isArray(v) ? v.join(', ') : v)).join('; ')}</b></p>
                    {f.unresolved && <p className="font-semibold text-amber-900"><B hi="अपुष्ट मान पर आधारित — जाँच तक ‘अनंतिम’।" en="Based on an unverified value — stays provisional." /></p>}
                  </details>
                </li>
              )
            })}
          </ul>
          <div className="mt-2"><Disclaimer /></div>
        </section>
      )}

      {/* 3. What was understood */}
      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold"><B hi="जो समझा गया" en="What was understood" /></h2>
          {!finalized && !editing && <button type="button" className="btn-ghost !min-h-[44px]" onClick={() => setEditing(true)}>✏️ <B hi="बदलें" en="Edit" /></button>}
        </div>

        {!editing && (
          <div className="space-y-2">
            <Summary label={<B hi="विज़िट का प्रकार" en="Visit type" />}
              value={e.visit_type ? <B hi={VISIT_TYPES[e.visit_type].hi} en={VISIT_TYPES[e.visit_type].en} /> : null} />
            {(e.visit_type === 'ANC' || e.pregnancy_month != null) && (
              <Summary label={<B hi="गर्भावस्था का महीना" en="Pregnancy month" />} value={e.pregnancy_month} warn={flagged('pregnancy_month')} />
            )}
            <Summary label={<B hi="ब्लड प्रेशर" en="Blood pressure" />}
              value={e.blood_pressure_systolic != null || e.blood_pressure_diastolic != null ? (e.blood_pressure_systolic ?? '?') + ' / ' + (e.blood_pressure_diastolic ?? '?') : null} warn={bpWarn} />
            <Summary label={<B hi="हीमोग्लोबिन" en="Hemoglobin" />} value={e.hemoglobin} warn={flagged('hemoglobin')} />
            <Summary label={<B hi="लक्षण" en="Symptoms" />}
              value={(e.symptoms || []).length ? (e.symptoms).map(sName).join(', ') : null} warn={symWarn} />
            <Summary label={<B hi="आयरन की गोली" en="IFA tablets" />}
              value={e.ifa_supplementation === true ? tr('हाँ', 'Yes') : e.ifa_supplementation === false ? tr('नहीं', 'No') : null} />
            {(e.visit_type === 'IMMUNIZATION' || e.vaccine_name) && <Summary label={<B hi="टीका" en="Vaccine" />} value={e.vaccine_name} />}
            {(e.negated_symptoms || []).length > 0 && (
              <p className="px-1 text-sm text-slate-600"><B hi="जाँचा और नहीं पाया" en="Checked and not present" />: {e.negated_symptoms.map(sName).join(', ')}</p>
            )}
          </div>
        )}

        {/* Edit form (only when asked) */}
        {editing && (
          <div className="card space-y-4">
            <Field label={<B hi="विज़िट का प्रकार" en="Visit type" />} missing={missingSet.has('visit_type')}>
              <select value={form.visit_type} onChange={set('visit_type')}>
                <option value="">{tr('दर्ज नहीं', 'Not recorded')}</option>
                {Object.entries(VISIT_TYPES).map(([k, l]) => <option key={k} value={k}>{tr(l.hi, l.en)}</option>)}
              </select>
            </Field>
            <Field label={<B hi="गर्भावस्था का महीना" en="Pregnancy month" />} missing={form.pregnancy_month === ''}>
              <input type="number" inputMode="numeric" value={form.pregnancy_month} onChange={set('pregnancy_month')} />
              <Orig visit={visit} k="pregnancy_month" current={num(form.pregnancy_month)} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={<B hi="बीपी: ऊपर का" en="BP upper" />} missing={form.blood_pressure_systolic === ''}>
                <input type="number" inputMode="numeric" value={form.blood_pressure_systolic} onChange={set('blood_pressure_systolic')} />
                <Orig visit={visit} k="blood_pressure_systolic" current={num(form.blood_pressure_systolic)} />
              </Field>
              <Field label={<B hi="बीपी: नीचे का" en="BP lower" />} missing={form.blood_pressure_diastolic === ''}>
                <input type="number" inputMode="numeric" value={form.blood_pressure_diastolic} onChange={set('blood_pressure_diastolic')} />
                <Orig visit={visit} k="blood_pressure_diastolic" current={num(form.blood_pressure_diastolic)} />
              </Field>
            </div>
            <Field label={<B hi="हीमोग्लोबिन (g/dL)" en="Hemoglobin (g/dL)" />} missing={form.hemoglobin === ''}>
              <input type="number" step="0.1" inputMode="decimal" value={form.hemoglobin} onChange={set('hemoglobin')} />
              <Orig visit={visit} k="hemoglobin" current={num(form.hemoglobin)} />
            </Field>
            <Field label={<B hi="वज़न (किलो)" en="Weight (kg)" />} missing={form.weight_kg === ''}>
              <input type="number" step="0.1" inputMode="decimal" value={form.weight_kg} onChange={set('weight_kg')} />
            </Field>
            <Field label={<B hi="आयरन (IFA) की गोली" en="IFA tablets" />}>
              <select value={form.ifa} onChange={set('ifa')}>
                <option value="">{tr('बताया नहीं गया', 'Not stated')}</option>
                <option value="true">{tr('हाँ — ले रही हैं', 'Yes — taking')}</option>
                <option value="false">{tr('नहीं — नहीं ले रहीं', 'No — not taking')}</option>
              </select>
            </Field>
            {(form.visit_type === 'IMMUNIZATION' || form.vaccine_name || missingSet.has('vaccine_name')) && (
              <>
                <Field label={<B hi="कौन सा टीका लगा" en="Vaccine given" />} missing={!form.vaccine_name}>
                  <input value={form.vaccine_name} onChange={set('vaccine_name')} placeholder={tr('जैसे BCG, OPV, MR', 'e.g. BCG, OPV, MR')} />
                </Field>
                <Field label={<B hi="बच्चे का नाम (अगर बताया)" en="Child's name (if stated)" />}>
                  <input value={form.child_name} onChange={set('child_name')} />
                </Field>
              </>
            )}
            <div>
              <p className="mb-1 text-sm font-semibold text-slate-700"><B hi="लक्षण" en="Symptoms" /></p>
              <p className="mb-2 text-xs text-slate-500"><B hi="‘नहीं बताया’ का मतलब ‘नहीं है’ नहीं होता। ‘नहीं है’ तभी चुनें जब जाँचकर देखा हो।" en="“Not mentioned” does not mean “absent”. Choose “Absent” only if it was checked." /></p>
              <ul className="space-y-2">
                {Object.entries(SYMPTOMS).map(([k, l]) => (
                  <li key={k} className={'flex items-center justify-between gap-2 rounded-xl border p-2 ' + (form.sym[k] === 'present' ? 'border-red-300 bg-red-50' : 'border-slate-200')}>
                    <span className="text-sm font-semibold"><B hi={l.hi} en={l.en} /></span>
                    <select className="!w-auto !py-2 text-sm" value={form.sym[k] || ''}
                      onChange={(ev) => setForm({ ...form, sym: { ...form.sym, [k]: ev.target.value } })} aria-label={l.en}>
                      <option value="">{tr('नहीं बताया', 'Not mentioned')}</option>
                      <option value="present">{tr('है', 'Present')}</option>
                      <option value="absent">{tr('नहीं है', 'Absent')}</option>
                    </select>
                  </li>
                ))}
              </ul>
            </div>
            <Field label={<B hi="अन्य लक्षण (अल्पविराम से अलग)" en="Other symptoms (comma separated)" />}>
              <input value={form.other_symptoms} onChange={set('other_symptoms')} />
            </Field>
            <Field label={<B hi="अगली विज़िट की तारीख" en="Follow-up date" />}>
              <input type="date" value={form.follow_up_date} onChange={set('follow_up_date')} />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <button className="btn-primary" disabled={busy || !dirty} onClick={onSave}>{busy ? '…' : <B hi="सेव करें" en="Save" />}</button>
              <button className="btn-ghost" disabled={busy} onClick={() => { setForm(toForm(visit)); setEditing(false) }}><B hi="रद्द करें" en="Cancel" /></button>
            </div>
          </div>
        )}
      </section>

      {/* 4. Needs attention (values to double-check) */}
      {!finalized && attention.length > 0 && !editing && (
        <section className="space-y-2">
          <h2 className="text-lg font-bold text-amber-900">⚠ <B hi="इन्हें जाँचें" en="Please check" /></h2>
          {attention.map((a) => {
            const bad = a.fl.status === 'needs_verification'
            return (
              <div key={a.id} className={'rounded-2xl border-2 p-3 ' + (bad ? 'border-red-400 bg-red-50' : 'border-amber-400 bg-amber-50')}>
                <p className="font-bold">{a.title}</p>
                <p className="text-sm">{lang === 'hi' && a.fl.reason_hi ? a.fl.reason_hi : a.fl.reason}</p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button type="button" className="btn-ghost !min-h-[48px]" onClick={() => setEditing(true)}>✏️ <B hi="ठीक करें" en="Correct" /></button>
                  <button type="button" className="btn-ghost !min-h-[48px]" disabled={busy} onClick={() => onConfirmAsReported(a.keys)}>✔ <B hi="यही सही है" en="It is correct" /></button>
                </div>
              </div>
            )
          })}
        </section>
      )}

      {/* 5. Questions */}
      {showQuestions && !editing && (
        <section className="card space-y-3 ring-2 ring-sky-300">
          <h2 className="text-lg font-bold"><B hi="थोड़ी जानकारी और चाहिए" en="A little more information needed" /></h2>
          <ul className="space-y-1">
            {visit.questions.map((q) => (
              <li key={q.field} className="text-base font-semibold">• {lang === 'hi' ? q.text_hi : q.text_en}{lang === 'hi' && <span className="block pl-3 text-sm font-normal text-slate-500">{q.text_en}</span>}</li>
            ))}
          </ul>
          <SpeakButton compact hi={visit.questions.map((q) => q.text_hi).join(' ')} en={visit.questions.map((q) => q.text_en).join(' ')} />
          <VoiceInput disabled={busy} hi="जवाब बोलें" en="Speak your answer"
            onTranscript={(t) => { setAnswer((prev) => (prev.trim() ? prev.trim() + ' ' + t : t)); setAnswerVoice(true) }} />
          <textarea className="!min-h-[5rem]" value={answer} onChange={(ev) => setAnswer(ev.target.value)} placeholder={tr('या यहाँ लिखें', 'Or type here')} />
          <button className="btn-primary w-full" disabled={busy || !answer.trim()} onClick={onClarify}><B hi="जवाब भेजें" en="Send answer" /></button>
          <p className="text-xs text-slate-500"><B hi="चाहें तो छोड़ सकती हैं — बाकी जानकारी ‘अधूरी’ रहेगी, अंदाज़े से नहीं भरी जाएगी।" en="You can skip this — missing items stay “incomplete”, never guessed." /></p>
        </section>
      )}

      <ErrorBox error={error} />
      {notice && <div className="rounded-xl bg-brand-50 p-3 font-semibold text-brand-900" role="status">{notice}</div>}

      {/* 6. Confirm */}
      {!finalized && !editing && (
        <div className="sticky bottom-20 z-10 space-y-2 rounded-2xl bg-slate-50/95 py-2 md:bottom-0">
          <button className="btn-primary w-full !min-h-[60px] text-xl" disabled={busy || needsBeneficiary} onClick={onConfirm}>
            {busy ? <B hi="कृपया रुकें…" en="Please wait…" /> : <>✔ <B hi="पुष्टि करके सेव करें" en="Confirm & save" /></>}
          </button>
          {needsBeneficiary && (
            <div className="space-y-2 text-center">
              <p className="text-sm font-semibold text-red-800"><B hi="पहले ऊपर लाभार्थी चुनें।" en="Choose the beneficiary above first." /></p>
              <Link to="/beneficiaries/new" className="btn-secondary w-full">➕ <B hi="नया लाभार्थी दर्ज करें (अगर नाम सूची में नहीं है)" en="Register a new person (if not in the list)" /></Link>
            </div>
          )}
          {!needsBeneficiary && mand.length > 0 && (
            <p className="text-center text-xs text-amber-900"><B hi={'बाकी जानकारी: ' + mand.map(fieldName).join(', ') + '। फिर भी सेव कर सकती हैं — ‘अधूरा’ रहेगा।'} en={'Still missing: ' + mand.map((m) => (FIELDS[m] ? FIELDS[m].en : m)).join(', ') + '. You can still save — it will be marked incomplete.'} /></p>
          )}
        </div>
      )}

      {/* 7. Everything else, tucked away */}
      <details className="card" onToggle={(ev) => ev.target.open && !audit && loadAudit()}>
        <summary className="cursor-pointer font-semibold text-slate-700"><B hi="और जानकारी" en="More details" /></summary>
        <div className="mt-3 space-y-4 text-sm">
          <div>
            <p className="font-semibold"><B hi="आपने क्या बताया" en="What you said" /></p>
            <p className="mt-1 whitespace-pre-wrap rounded-xl bg-slate-50 p-3">{visit.raw_text}</p>
          </div>
          {visit.clarifications.length > 0 && (
            <div>
              <p className="font-semibold"><B hi="पूछे गए सवाल" en="Questions asked" /></p>
              {visit.clarifications.map((c, i) => <p key={i} className="mt-1"><b>Q:</b> {c.question}<br /><b>A:</b> {c.answer}</p>)}
            </div>
          )}
          {!high && (
            <p className="rounded-xl bg-slate-50 p-3">
              <B hi="अब तक की जानकारी में कोई खतरे का संकेत नहीं मिला। इसका मतलब यह नहीं कि सब ठीक है।" en="No danger sign was found in what was reported. This does not mean everything is fine." />
              {risk.not_assessed?.length > 0 && <span className="block text-amber-900"><B hi="जाँच नहीं हुई" en="Not assessed" />: {risk.not_assessed.join(', ').replace(/_/g, ' ')}</span>}
            </p>
          )}
          {!finalized && !editing && (
            <div>
              <label htmlFor="fu"><B hi="अगली विज़िट की तारीख" en="Follow-up date" /></label>
              <input id="fu" type="date" value={form.follow_up_date} onChange={set('follow_up_date')} />
            </div>
          )}
          <div>
            <p className="font-semibold"><B hi="बदलावों का इतिहास" en="Audit trail" /></p>
            {!audit && <p className="text-slate-500">…</p>}
            {audit && audit.length === 0 && <p><B hi="कोई प्रविष्टि नहीं।" en="No entries." /></p>}
            {audit && audit.map((a) => (
              <div key={a.id} className="mt-2 border-t border-slate-100 pt-2 text-xs"><b>{a.action}</b> · {a.actor} · {fmtDateTime(a.created_at)}</div>
            ))}
          </div>
          {!high && <Disclaimer />}
        </div>
      </details>
    </Page>
  )
}
