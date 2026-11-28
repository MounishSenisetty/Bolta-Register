import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { VoiceInput } from '../components/Voice'
import { ErrorBox, Page, useLoad } from '../components/ui'
import { B, useTr } from '../lang'

export default function NewVisit() {
  const tr = useTr()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const [text, setText] = useState('')
  const [benId, setBenId] = useState(params.get('beneficiary') || '')
  const [voiceUsed, setVoiceUsed] = useState(false)
  const [heard, setHeard] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const bens = useLoad(() => api.beneficiaries({}))

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true); setError(null)
    try {
      const v = await api.extract(text.trim(), benId ? Number(benId) : null, voiceUsed ? 'voice' : 'text')
      nav('/visits/' + v.id)
    } catch (err) {
      setError(err)
    } finally { setBusy(false) }
  }

  return (
    <Page
      title={<B hi="नई विज़िट" en="New visit" stack />}
      subtitle={<B hi="अपने शब्दों में बोलें या लिखें — हिंदी, हिंग्लिश या अंग्रेज़ी।" en="Speak or type in your own words — Hindi, Hinglish or English." />}
    >
      <Link to={'/assistant' + (benId ? '?beneficiary=' + benId : '')} className="btn-secondary w-full md:max-w-3xl">🎙️ <B hi="बातचीत से भरें — मैं सवाल पूछूँगी" en="Fill by conversation — I will ask the questions" /></Link>
      <form onSubmit={submit} className="space-y-4 md:max-w-3xl">
        <div className="card space-y-3">
          <div>
            <label htmlFor="ben"><B hi="लाभार्थी चुनें (ज़रूरी नहीं)" en="Beneficiary (optional)" /></label>
            <select id="ben" value={benId} onChange={(e) => setBenId(e.target.value)}>
              <option value="">{tr('विवरण से पहचानें', 'Detect from description')}</option>
              {(bens.data || []).map((b) => (
                <option key={b.id} value={b.id}>{b.name} · {b.village || '—'} · {b.beneficiary_code}</option>
              ))}
            </select>
          </div>
          <VoiceInput
            disabled={busy}
            onTranscript={(t) => { setText((prev) => (prev.trim() ? prev.trim() + ' ' + t : t)); setVoiceUsed(true); setHeard(true) }}
          />
          {heard && (
            <div className="rounded-xl border-2 border-sky-300 bg-sky-50 p-3 text-sm text-sky-900" role="status">
              <b><B hi="जो सुना गया उसे जाँचें।" en="Check what was heard." /></b>{' '}
              <B hi="आवाज़ पहचानने में नाम और अंक गलत हो सकते हैं। नीचे का लिखा ठीक करें, फिर जानकारी निकालें दबाएँ।"
                en="Speech recognition can mishear names and numbers. Edit the text below if needed, then press Extract." />
            </div>
          )}
          <div>
            <label htmlFor="text"><B hi="विज़िट में क्या हुआ?" en="What happened in the visit?" /></label>
            <textarea
              id="text"
              required
              minLength={3}
              maxLength={4000}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={tr('जैसे: सुनीता देवी के घर गई, सातवां महीना है, बीपी 150 बाय 100, पैरों में सूजन है, आयरन की गोली ले रही है।', 'e.g. Sunita Devi ke ghar gayi, saatvan mahina hai, BP 150 by 100, pairon mein sujan hai aur IFA le rahi hai.')}
            />
            <p className="mt-1 text-xs text-slate-500">
              <B hi="सिर्फ़ वही बताएँ जो देखा या नापा। जो नहीं बताएँगी उसे “दर्ज नहीं” माना जाएगा — सामान्य नहीं।"
                en='Only mention what you saw or measured. Anything you don’t say stays "not recorded" — it is never assumed normal.' />
            </p>
          </div>
        </div>
        <ErrorBox error={error} />
        <button className="btn-primary w-full text-lg" disabled={busy || text.trim().length < 3}>
          {busy ? <B hi="विवरण पढ़ा जा रहा है…" en="Reading your description…" /> : <B hi="जानकारी निकालें" en="Extract details" />}
        </button>
        {busy && <p className="text-center text-sm text-slate-600"><B hi="इसमें कुछ सेकंड लग सकते हैं।" en="This can take a few seconds." /></p>}
      </form>
    </Page>
  )
}
