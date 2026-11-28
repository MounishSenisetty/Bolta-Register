import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api'
import { VoiceInput, MicLabel, cleanDictation } from '../components/Voice'
import { ErrorBox, Page } from '../components/ui'
import { B, useTr } from '../lang'

const empty = {
  name: '', kind: 'woman', age: '', age_months: '', husband_guardian_name: '', village: '', household_id: '',
  contact_number: '', pregnancy_status: 'unknown', expected_delivery_date: '', parent_id: '',
}

export default function BeneficiaryForm() {
  const tr = useTr()
  const nav = useNavigate()
  const [f, setF] = useState(empty)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [dups, setDups] = useState(null)
  const [extracting, setExtracting] = useState(false)
  const [heard, setHeard] = useState(null)
  const [filled, setFilled] = useState(false)
  const txt = (key) => (t) => setF((p) => ({ ...p, [key]: cleanDictation(t) }))

  // Spoken description -> Gemini -> pre-filled form. Nothing is saved until the worker presses Register.
  const fillFromVoice = async (t) => {
    setHeard(t); setExtracting(true); setError(null); setFilled(false)
    try {
      const d = await api.extractBeneficiary(t)
      setF((p) => ({
        ...p,
        name: d.name ?? p.name,
        kind: d.kind ?? p.kind,
        age: d.age != null ? String(d.age) : p.age,
        age_months: d.age_months != null ? String(d.age_months) : p.age_months,
        husband_guardian_name: d.husband_guardian_name ?? p.husband_guardian_name,
        village: d.village ?? p.village,
        household_id: d.household_id ?? p.household_id,
        contact_number: d.contact_number ?? p.contact_number,
        pregnancy_status: d.pregnancy_status ?? p.pregnancy_status,
      }))
      setFilled(true)
    } catch (e) { setError(e) } finally { setExtracting(false) }
  }
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  const submit = async (force) => {
    setBusy(true); setError(null)
    const body = {
      ...f,
      age: f.age === '' ? null : Number(f.age),
      age_months: f.age_months === '' ? null : Number(f.age_months),
      parent_id: f.parent_id === '' ? null : Number(f.parent_id),
      expected_delivery_date: f.expected_delivery_date || null,
      contact_number: f.contact_number || null,
      husband_guardian_name: f.husband_guardian_name || null,
      village: f.village || null,
      household_id: f.household_id || null,
    }
    try {
      const b = await api.registerBeneficiary(body, force)
      nav('/beneficiaries/' + b.id)
    } catch (e) {
      if (e.code === 'possible_duplicate') setDups(e.extra.duplicates)
      else setError(e)
    } finally { setBusy(false) }
  }

  return (
    <Page narrow title={<B hi="नया लाभार्थी दर्ज करें" en="Register beneficiary" stack />}>
      <form className="card space-y-4 md:max-w-2xl" onSubmit={(e) => { e.preventDefault(); submit(false) }}>
        <div className="space-y-2 rounded-2xl bg-brand-50 p-3">
          <p className="font-bold"><B hi="बोलकर पूरा फ़ॉर्म भरें" en="Fill the whole form by voice" /></p>
          <p className="text-sm text-slate-600"><B hi="जैसे: “सुनीता देवी, 26 साल, पति रमेश, गाँव रामपुर, गर्भवती हैं”" en="e.g. “Sunita Devi, 26 years, husband Ramesh, village Rampur, pregnant”" /></p>
          <VoiceInput disabled={extracting} hi="बोलकर भरें" en="Speak the details" onTranscript={fillFromVoice} />
          {extracting && <p className="text-sm font-semibold"><B hi="फ़ॉर्म भरा जा रहा है…" en="Filling the form…" /></p>}
          {heard && <p className="rounded-lg bg-white p-2 text-sm"><b><B hi="सुना गया" en="Heard" />:</b> {heard}</p>}
          {filled && <p className="text-sm font-semibold text-sky-900">✔ <B hi="जो मिला वह नीचे भर दिया है। हर चीज़ जाँचें और ठीक करें, फिर दर्ज करें दबाएँ। जो नहीं बताया वह खाली है।" en="Filled in below what was found. Check and correct everything, then press Register. Anything not said is left empty." /></p>}
        </div>
        <div>
          <MicLabel htmlFor="name" onText={txt('name')}><B hi="नाम *" en="Name *" /></MicLabel>
          <input id="name" required value={f.name} onChange={set('name')} />
        </div>
        <div>
          <label htmlFor="kind"><B hi="प्रकार" en="Type" /></label>
          <select id="kind" value={f.kind} onChange={set('kind')}>
            <option value="woman">{tr('महिला', 'Woman')}</option>
            <option value="child">{tr('बच्चा', 'Child')}</option>
          </select>
        </div>
        {f.kind === 'woman' ? (
          <div>
            <label htmlFor="age"><B hi="उम्र (वर्ष)" en="Age (years)" /></label>
            <input id="age" type="number" inputMode="numeric" min="0" max="120" value={f.age} onChange={set('age')} />
          </div>
        ) : (
          <>
            <div>
              <label htmlFor="am"><B hi="उम्र (महीने)" en="Age (months)" /></label>
              <input id="am" type="number" inputMode="numeric" min="0" value={f.age_months} onChange={set('age_months')} />
            </div>
            <div>
              <label htmlFor="pid"><B hi="माँ की लाभार्थी संख्या (ID का नंबर)" en="Mother's beneficiary ID (number)" /></label>
              <input id="pid" type="number" inputMode="numeric" value={f.parent_id} onChange={set('parent_id')} />
            </div>
          </>
        )}
        <div>
          <MicLabel htmlFor="hus" onText={txt('husband_guardian_name')}><B hi="पति / अभिभावक का नाम" en="Husband / guardian name" /></MicLabel>
          <input id="hus" value={f.husband_guardian_name} onChange={set('husband_guardian_name')} />
        </div>
        <div>
          <MicLabel htmlFor="vil" onText={txt('village')}><B hi="गाँव" en="Village" /></MicLabel>
          <input id="vil" value={f.village} onChange={set('village')} />
        </div>
        <div>
          <label htmlFor="hh"><B hi="परिवार की ID" en="Household ID" /></label>
          <input id="hh" value={f.household_id} onChange={set('household_id')} />
        </div>
        <div>
          <label htmlFor="ph"><B hi="फ़ोन नंबर (ज़रूरी नहीं)" en="Contact number (optional)" /></label>
          <input id="ph" type="tel" inputMode="tel" value={f.contact_number} onChange={set('contact_number')} />
        </div>
        {f.kind === 'woman' && (
          <>
            <div>
              <label htmlFor="ps"><B hi="गर्भावस्था की स्थिति" en="Pregnancy status" /></label>
              <select id="ps" value={f.pregnancy_status} onChange={set('pregnancy_status')}>
                <option value="unknown">{tr('पता नहीं', 'Unknown')}</option>
                <option value="pregnant">{tr('गर्भवती', 'Pregnant')}</option>
                <option value="postpartum">{tr('प्रसव के बाद', 'Postpartum')}</option>
                <option value="not_pregnant">{tr('गर्भवती नहीं', 'Not pregnant')}</option>
              </select>
            </div>
            {f.pregnancy_status === 'pregnant' && (
              <div>
                <label htmlFor="edd"><B hi="अनुमानित प्रसव तिथि" en="Expected delivery date" /></label>
                <input id="edd" type="date" value={f.expected_delivery_date} onChange={set('expected_delivery_date')} />
              </div>
            )}
          </>
        )}
        <ErrorBox error={error} />
        {dups && (
          <div className="rounded-xl border-2 border-amber-400 bg-amber-50 p-3">
            <p className="font-bold text-amber-900"><B hi="संभावित डुप्लिकेट — पहले से दर्ज हो सकता है" en="Possible duplicate" /></p>
            <ul className="my-2 space-y-1 text-sm">
              {dups.map((d) => (
                <li key={d.id}>{d.name} · {d.beneficiary_code} · {d.village || '—'} · {tr('पति/अभिभावक', 'w/o')} {d.husband_guardian_name || '—'}</li>
              ))}
            </ul>
            <button type="button" className="btn-secondary w-full" disabled={busy} onClick={() => submit(true)}>
              <B hi="यह अलग व्यक्ति है — फिर भी दर्ज करें" en="This is a different person — register anyway" />
            </button>
          </div>
        )}
        <button className="btn-primary w-full" disabled={busy}>{busy ? '…' : <B hi="दर्ज करें" en="Register" />}</button>
      </form>
    </Page>
  )
}
