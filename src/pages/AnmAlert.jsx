import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api'
import { SpeakButton, MicLabel, cleanDictation } from '../components/Voice'
import { AlertChip, BeneficiaryLine, Disclaimer, ErrorBox, Page, Spinner, StatusChip, VisitType, fmtDate, fmtDateTime, useLoad } from '../components/ui'
import { B, useLang, useTr } from '../lang'
import { REFERRAL_STATUS } from '../labels'
import { alertReadout } from '../readout'

function ReferralCard({ r, onSaved, onError }) {
  const tr = useTr()
  const [status, setStatus] = useState(r.status)
  const [facility, setFacility] = useState(r.facility || '')
  const [fnotes, setFnotes] = useState(r.follow_up_notes || '')
  const [fdate, setFdate] = useState(r.follow_up_date || '')
  const [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true); onError(null)
    try {
      await api.updateReferral(r.id, { status, facility: facility || null, follow_up_notes: fnotes || null, follow_up_date: fdate || null })
      onSaved()
    } catch (e) { onError(e) } finally { setBusy(false) }
  }
  return (
    <div className="space-y-3 rounded-xl border-2 border-sky-200 bg-sky-50 p-3">
      <p className="text-sm font-bold"><B hi="रेफ़रल" en="Referral" /> #{r.id} · {fmtDateTime(r.created_at)}</p>
      <div><label><B hi="रेफ़रल की स्थिति" en="Referral status" /></label>
        <select value={status} onChange={(e) => setStatus(e.target.value)}>{Object.entries(REFERRAL_STATUS).map(([s, l]) => <option key={s} value={s}>{tr(l.hi, l.en)}</option>)}</select></div>
      <div><MicLabel onText={(t) => setFacility(cleanDictation(t))}><B hi="अस्पताल / केंद्र" en="Facility" /></MicLabel><input value={facility} onChange={(e) => setFacility(e.target.value)} placeholder={tr('जैसे PHC / CHC का नाम', 'e.g. PHC / CHC name')} /></div>
      <div><MicLabel onText={(t) => setFnotes((p) => (p ? p + ' ' + t : t))}><B hi="फ़ॉलो-अप नोट" en="Follow-up notes" /></MicLabel><textarea className="!min-h-[5rem]" value={fnotes} onChange={(e) => setFnotes(e.target.value)} /></div>
      <div><label><B hi="फ़ॉलो-अप की तारीख" en="Follow-up date" /></label><input type="date" value={fdate} onChange={(e) => setFdate(e.target.value)} /></div>
      <button className="btn-primary w-full" disabled={busy} onClick={save}>{busy ? '…' : <B hi="रेफ़रल अपडेट करें" en="Update referral" />}</button>
    </div>
  )
}

export default function AnmAlert() {
  const tr = useTr()
  const { lang } = useLang()
  const { id } = useParams()
  const { loading, data, error, reload } = useLoad(() => api.alert(id), [id])
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  const [facility, setFacility] = useState('')
  const [notes, setNotes] = useState('')
  const [note, setNote] = useState('')
  const [msg, setMsg] = useState(null)

  if (loading) return <Spinner />
  if (error) return <ErrorBox error={error} onRetry={reload} />
  const { alert: a, visit: v } = data
  const e = v.extraction
  const ev = a.evidence || {}

  const act = async (fn, ok) => {
    setBusy(true); setErr(null); setMsg(null)
    try { await fn(); setMsg(ok); reload() } catch (x) { setErr(x) } finally { setBusy(false) }
  }

  return (
    <Page narrow title={<B hi="अलर्ट की समीक्षा" en="Alert review" stack />} subtitle={'#' + a.id + ' · ' + tr('विज़िट', 'visit') + ' #' + v.id}
      action={<SpeakButton compact hi={alertReadout(a, 'hi')} en={alertReadout(a, 'en')} />}>
      <section className="rounded-2xl border-4 border-red-700 bg-red-50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold text-red-800"><B hi={ev.label_hi || a.label} en={a.label} /></h2>
          <AlertChip status={a.status} />
        </div>
        <p className="mt-1 text-sm"><B hi="नियम" en="Rule" />: <B hi={ev.rule_hi || ev.rule} en={ev.rule} /></p>
        <p className="text-sm"><B hi="आधार" en="Evidence" />: <b>{Object.entries(ev.values || {}).map(([k, x]) => k.replace(/_/g, ' ') + ' = ' + (Array.isArray(x) ? x.join(', ') : x)).join('; ')}</b></p>
        {a.status === 'provisional' && <p className="mt-2 rounded-lg bg-amber-100 p-2 text-sm font-semibold text-amber-900"><B hi="अनंतिम: यह ऐसे मान पर आधारित है जिसे आशा ने अभी पुष्ट नहीं किया या जो संदिग्ध है।" en="Provisional: based on a value the ASHA has not yet confirmed or that is unverified/uncertain." /></p>}
        <p className="mt-2 rounded-lg bg-white p-2 text-sm font-semibold"><B hi={'आगे क्या करें: ' + (ev.guidance_hi || a.guidance)} en={'Escalation guidance: ' + a.guidance} /></p>
        {a.note && <p className="mt-2 text-sm"><B hi="नोट" en="Note" />: {a.note}</p>}
        <div className="mt-2"><Disclaimer /></div>
      </section>

      <section className="card space-y-1">
        <h2 className="font-bold"><B hi="लाभार्थी और विज़िट" en="Beneficiary & visit" /></h2>
        <BeneficiaryLine b={v.beneficiary} />
        <div className="flex flex-wrap gap-2 pt-1"><StatusChip status={v.confirmation_status} />{v.verified_at && <span className="chip bg-brand-100 text-brand-900">✔ <B hi={'सत्यापित: ' + v.verified_by} en={'Verified by ' + v.verified_by} /></span>}</div>
        <p className="text-sm text-slate-600"><VisitType type={v.visit_type} /> · {fmtDateTime(v.visit_datetime)}</p>
        <p className="whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-sm">{v.raw_text}</p>
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1 pt-2 text-sm">
          <dt className="text-slate-600"><B hi="गर्भावस्था का महीना" en="Pregnancy month" /></dt><dd className="font-semibold">{e.pregnancy_month ?? tr('दर्ज नहीं', 'not recorded')}</dd>
          <dt className="text-slate-600"><B hi="बीपी" en="BP" /></dt><dd className="font-semibold">{e.blood_pressure_systolic ?? '—'}/{e.blood_pressure_diastolic ?? '—'}</dd>
          <dt className="text-slate-600"><B hi="हीमोग्लोबिन" en="Hemoglobin" /></dt><dd className="font-semibold">{e.hemoglobin ?? tr('दर्ज नहीं', 'not recorded')}</dd>
          <dt className="text-slate-600"><B hi="लक्षण" en="Symptoms" /></dt><dd className="font-semibold">{(e.symptoms || []).join(', ').replace(/_/g, ' ') || tr('कोई नहीं बताया', 'none reported')}</dd>
          <dt className="text-slate-600"><B hi="आयरन की गोली" en="IFA" /></dt><dd className="font-semibold">{e.ifa_supplementation == null ? tr('बताया नहीं', 'not stated') : e.ifa_supplementation ? tr('हाँ', 'yes') : tr('नहीं', 'no')}</dd>
          <dt className="text-slate-600"><B hi="फ़ॉलो-अप" en="Follow-up" /></dt><dd className="font-semibold">{fmtDate(v.follow_up_date)}</dd>
        </dl>
        <Link className="inline-block pt-2 font-semibold text-brand-700 underline" to={'/visits/' + v.id}><B hi="पूरा रिकॉर्ड और बदलावों का इतिहास देखें →" en="Open full visit record & audit trail →" /></Link>
      </section>

      <section className="card space-y-3">
        <h2 className="font-bold"><B hi="रेफ़रल" en="Referral" /></h2>
        <p className="text-xs text-slate-600"><B hi="यहाँ सिर्फ़ रेफ़रल की स्थिति दर्ज होती है। यह ऐप कोई SMS, WhatsApp या सूचना नहीं भेजता।" en="This records the referral status only. No SMS, WhatsApp or other notification is sent by this app." /></p>
        {a.referrals.map((r) => <ReferralCard key={r.id + ':' + r.updated_at} r={r} onSaved={() => { setMsg(tr('रेफ़रल अपडेट हुआ।', 'Referral updated.')); reload() }} onError={setErr} />)}
        {a.referrals.length === 0 && (
          <>
            <div><MicLabel onText={(t) => setFacility(cleanDictation(t))}><B hi="अस्पताल / केंद्र (ज़रूरी नहीं)" en="Facility (optional)" /></MicLabel><input value={facility} onChange={(x) => setFacility(x.target.value)} /></div>
            <div><MicLabel onText={(t) => setNotes((p) => (p ? p + ' ' + t : t))}><B hi="नोट (ज़रूरी नहीं)" en="Notes (optional)" /></MicLabel><textarea className="!min-h-[5rem]" value={notes} onChange={(x) => setNotes(x.target.value)} /></div>
            <button className="btn-danger w-full" disabled={busy}
              onClick={() => act(() => api.createReferral({ alert_id: a.id, visit_id: v.id, facility: facility || null, notes: notes || null }), tr('रेफ़रल ‘शुरू’ दर्ज हुआ।', 'Referral marked as initiated.'))}>
              <B hi="रेफ़रल शुरू हुआ — दर्ज करें" en="Mark referral initiated" />
            </button>
          </>
        )}
      </section>

      <section className="card space-y-3">
        <h2 className="font-bold"><B hi="समीक्षा" en="Review actions" /></h2>
        <div><MicLabel onText={(t) => setNote((p) => (p ? p + ' ' + t : t))}><B hi="नोट (ज़रूरी नहीं)" en="Note (optional)" /></MicLabel><textarea className="!min-h-[5rem]" value={note} onChange={(x) => setNote(x.target.value)} /></div>
        <div className="grid grid-cols-2 gap-2">
          <button className="btn-secondary" disabled={busy || a.status === 'reviewed'} onClick={() => act(() => api.updateAlert(a.id, { status: 'reviewed', note: note || null }), tr('समीक्षित दर्ज हुआ।', 'Marked as reviewed.'))}><B hi="समीक्षित करें" en="Mark reviewed" /></button>
          <button className="btn-primary" disabled={busy || a.status === 'resolved'} onClick={() => act(() => api.updateAlert(a.id, { status: 'resolved', note: note || null }), tr('निपटाया गया दर्ज हुआ।', 'Marked as resolved.'))}><B hi="निपटाएँ" en="Resolve" /></button>
        </div>
        <button className="btn-ghost w-full" disabled={busy || !v.finalized_at || !!v.verified_at}
          onClick={() => act(() => api.verify(v.id, 'ANM'), tr('रिकॉर्ड सत्यापित हुआ।', 'Visit record verified.'))}>
          {v.verified_at ? <>✔ <B hi="रिकॉर्ड सत्यापित" en="Visit verified" /></> : v.finalized_at ? <B hi="इस रिकॉर्ड को सत्यापित करें" en="Verify this visit record" /> : <B hi="सत्यापन नहीं हो सकता: आशा ने विज़िट की पुष्टि नहीं की" en="Cannot verify: ASHA has not confirmed this visit yet" />}
        </button>
      </section>

      <ErrorBox error={err} />
      {msg && <div className="rounded-xl border-2 border-brand-500 bg-brand-50 p-3 font-semibold text-brand-900" role="status">{msg}</div>}
      <span className="hidden">{lang}</span>
    </Page>
  )
}
