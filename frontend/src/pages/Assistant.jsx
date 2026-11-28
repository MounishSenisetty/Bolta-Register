import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { converse } from '../assistant/engine.js'
import { createVoiceIO } from '../assistant/voiceIO.js'
import { ErrorBox, Page } from '../components/ui'
import { B, useLang } from '../lang'
import { SYMPTOMS, VISIT_TYPES } from '../labels'

const STATUS = {
  idle: { hi: 'तैयार', en: 'Ready', icon: '🎙️', cls: 'bg-slate-200 text-slate-700' },
  speaking: { hi: 'बोल रही हूँ…', en: 'Speaking…', icon: '🔊', cls: 'bg-sky-100 text-sky-900' },
  listening: { hi: 'सुन रही हूँ — बोलिए', en: 'Listening — please speak', icon: '🎤', cls: 'bg-brand-600 text-white animate-pulse' },
  thinking: { hi: 'समझ रही हूँ…', en: 'Thinking…', icon: '⏳', cls: 'bg-amber-100 text-amber-900' },
}

const STEPS = {
  who: ['नाम', 'Name'], choose_person: ['सही व्यक्ति', 'Which person'], confirm_person: ['पुष्टि', 'Confirm person'],
  register: ['नया दर्ज', 'Registering'], visit: ['विज़िट', 'Visit'], saving: ['सेव हो रहा है', 'Saving'],
  verify: ['जाँच', 'Check value'], readback: ['पढ़कर सुनाना', 'Read-back'], done: ['पूरा', 'Done'],
}

function Row({ label, value }) {
  const empty = value === null || value === undefined || value === ''
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2">
      <span className="text-sm text-slate-600">{label}</span>
      <span className={'text-right font-bold ' + (empty ? 'text-slate-300' : 'text-ink')}>{empty ? '—' : value}</span>
    </div>
  )
}

export default function Assistant() {
  const { lang } = useLang()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const [running, setRunning] = useState(false)
  const [ended, setEnded] = useState(false)
  const [ui, setUi] = useState({ status: 'idle', question: '', heard: '', log: [], step: '', reg: null, draft: null, visit: null, notice: null })
  const [error, setError] = useState(null)
  const [typed, setTyped] = useState('')
  const ioRef = useRef(null)

  useEffect(() => () => { if (ioRef.current) ioRef.current.stop() }, [])

  const start = async () => {
    setError(null); setEnded(false)
    const io = createVoiceIO({ api, lang, navigate: nav, onState: (p) => setUi((s) => ({ ...s, ...p })) })
    ioRef.current = io
    try {
      const pre = params.get('beneficiary')
      if (pre) io.preselected = await api.beneficiary(pre).then((d) => d.beneficiary)
      await io.open() // asks for microphone permission (needs HTTPS or localhost)
    } catch (e) {
      setError({ code: 'mic', message: e && e.name === 'NotAllowedError'
        ? (lang === 'hi' ? 'माइक की अनुमति नहीं मिली। ब्राउज़र सेटिंग में अनुमति दें।' : 'Microphone permission was denied. Allow it in the browser settings.')
        : (lang === 'hi' ? 'माइक शुरू नहीं हो सका। HTTPS या localhost पर खोलें और माइक जाँचें।' : 'Could not start the microphone. Use HTTPS or localhost and check the mic.') })
      return
    }
    setRunning(true)
    io.prefetch() // pre-generate the fixed questions in the background
    try {
      await converse(io)
    } catch (e) {
      setError(e)
    } finally {
      io.stop(); setRunning(false); setEnded(true)
      setUi((s) => ({ ...s, status: 'idle' }))
    }
  }

  const stop = () => { if (ioRef.current) ioRef.current.stop() }
  const sendTyped = (e) => { e.preventDefault(); if (ioRef.current) ioRef.current.submitTyped(typed); setTyped('') }

  const st = STATUS[ui.status] || STATUS.idle
  const step = STEPS[ui.step]
  const reg = ui.reg
  const d = ui.draft && ui.draft.extraction
  const sName = (s) => (SYMPTOMS[s] ? SYMPTOMS[s][lang] : s)

  return (
    <Page narrow title={<B hi="बोलकर विज़िट दर्ज करें" en="Record a visit by voice" stack />}
      subtitle={<B hi="बस बात कीजिए — मैं पूछूँगी, सुनूँगी और फ़ॉर्म भरती जाऊँगी।" en="Just talk — I will ask, listen and fill the form as we go." />}>

      {!running && !ended && (
        <section className="card space-y-3">
          <p><B hi="बटन दबाइए और बात शुरू कीजिए। हर सवाल के बाद बस जवाब बोलिए — बटन दबाने की ज़रूरत नहीं।" en="Press the button and start. After each question just answer — no need to press anything." /></p>
          <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">
            <li><B hi="नाम नहीं मिला तो “हाँ” बोलकर नया दर्ज करवाइए।" en="If the name is not found, say “yes” to register them." /></li>
            <li><B hi="कुछ पता न हो तो “छोड़ो” बोलिए। रोकना हो तो “बंद करो”।" en="Say “skip” if you don’t know. Say “stop” to end." /></li>
          </ul>
          <button className="btn-primary w-full !min-h-[64px] text-xl" onClick={start}>🎙️ <B hi="बात शुरू करें" en="Start talking" /></button>
        </section>
      )}

      {running && (
        <>
          <section className="card space-y-3 text-center">
            <div className={'mx-auto inline-flex items-center gap-2 rounded-full px-5 py-3 text-lg font-bold ' + st.cls}>
              <span aria-hidden="true">{st.icon}</span><B hi={st.hi} en={st.en} />
            </div>
            {step && <p className="text-xs font-semibold uppercase tracking-wide text-slate-500"><B hi={step[0]} en={step[1]} /></p>}
            <p className="text-xl font-semibold leading-snug">{ui.question}</p>
            {ui.heard && <p className="rounded-xl bg-slate-50 p-2 text-sm text-slate-700"><b><B hi="आपने कहा" en="You said" />:</b> {ui.heard}</p>}
            {ui.notice && <p className="rounded-lg bg-amber-50 p-2 text-sm text-amber-900" role="status">{ui.notice}</p>}
          </section>

          {reg && (
            <section className="card space-y-2">
              <h2 className="font-bold"><B hi="नया लाभार्थी (भरता हुआ)" en="New beneficiary (filling live)" /></h2>
              <Row label={<B hi="नाम" en="Name" />} value={reg.name} />
              <Row label={<B hi="उम्र" en="Age" />} value={reg.age} />
              <Row label={<B hi="पति" en="Husband" />} value={reg.husband_guardian_name} />
              <Row label={<B hi="गाँव" en="Village" />} value={reg.village} />
              <Row label={<B hi="गर्भावस्था" en="Pregnancy" />} value={reg.pregnancy_status} />
            </section>
          )}

          {d && (
            <section className="card space-y-2">
              <h2 className="font-bold"><B hi="विज़िट (भरती हुई)" en="Visit (filling live)" /></h2>
              <Row label={<B hi="प्रकार" en="Type" />} value={d.visit_type ? VISIT_TYPES[d.visit_type][lang] : null} />
              <Row label={<B hi="महीना" en="Month" />} value={d.pregnancy_month} />
              <Row label={<B hi="बीपी" en="BP" />} value={d.blood_pressure_systolic != null ? d.blood_pressure_systolic + '/' + (d.blood_pressure_diastolic ?? '?') : null} />
              <Row label={<B hi="हीमोग्लोबिन" en="Hemoglobin" />} value={d.hemoglobin} />
              <Row label={<B hi="लक्षण" en="Symptoms" />} value={d.symptoms.length ? d.symptoms.map(sName).join(', ') : null} />
              <Row label={<B hi="आयरन गोली" en="IFA" />} value={d.ifa_supplementation === null ? null : d.ifa_supplementation ? '✔' : '✖'} />
              {ui.draft.risk.level === 'high' && <p className="rounded-xl bg-red-50 p-2 font-bold text-red-800">⚠ <B hi="खतरे का संकेत मिला" en="Danger sign detected" /></p>}
            </section>
          )}

          <form onSubmit={sendTyped} className="flex gap-2">
            <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={lang === 'hi' ? 'या यहाँ लिखकर जवाब दें' : 'Or type your answer here'} />
            <button className="btn-ghost shrink-0" disabled={!typed.trim()}>↵</button>
          </form>
          <button className="btn-danger w-full" onClick={stop}>⏹ <B hi="बंद करें" en="Stop" /></button>

          {ui.log.length > 0 && (
            <details className="card"><summary className="cursor-pointer text-sm font-semibold"><B hi="बातचीत" en="Conversation" /></summary>
              <ul className="mt-2 space-y-1 text-sm">{ui.log.map((m, i) => (
                <li key={i} className={m.who === 'you' ? 'text-right font-semibold' : 'text-slate-600'}>{m.who === 'you' ? '🧑 ' : '🤖 '}{m.text}</li>))}</ul>
            </details>
          )}
        </>
      )}

      <ErrorBox error={error} />

      {ended && (
        <section className="card space-y-3">
          {ui.step === 'done' && ui.visit ? (
            <>
              <p className="text-lg font-bold text-brand-800">✔ <B hi="विज़िट सेव हो गई।" en="Visit saved." /></p>
              <Link to={'/visits/' + ui.visit.id} className="btn-secondary w-full"><B hi="रिकॉर्ड देखें" en="View the record" /></Link>
            </>
          ) : (
            <p className="text-sm text-slate-700"><B hi="बातचीत यहीं रुकी। कुछ भी सेव नहीं हुआ है (जब तक ऊपर ‘सेव हो गई’ न दिखे)।" en="The conversation ended here. Nothing was saved unless it says “saved” above." /></p>
          )}
          <button className="btn-primary w-full" onClick={() => { setUi({ status: 'idle', question: '', heard: '', log: [], step: '', reg: null, draft: null, visit: null, notice: null }); setEnded(false) }}>
            🎙️ <B hi="फिर से शुरू करें" en="Start again" />
          </button>
          <Link to="/visits/new" className="btn-ghost w-full"><B hi="टाइप करके दर्ज करें" en="Record by typing instead" /></Link>
        </section>
      )}
    </Page>
  )
}
