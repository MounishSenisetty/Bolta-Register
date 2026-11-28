import { B, LANGS, useLang } from '../lang'
import { Page, useLoad } from '../components/ui'
import { api } from '../api'

export default function Settings() {
  const { lang, setLang } = useLang()
  const health = useLoad(() => api.health())
  const h = health.data

  return (
    <Page narrow title={<B hi="सेटिंग्स" en="Settings" stack />}>
      <section className="card space-y-3">
        <h2 className="font-bold"><B hi="भाषा चुनें" en="Choose language" /></h2>
        <p className="text-sm text-slate-600">
          <B hi="चुनी हुई भाषा पहले दिखती है और उसी में पढ़कर सुनाया जाता है। अंग्रेज़ी नीचे साथ में दिखती है।"
            en="The selected language is shown first and is also used for reading aloud. English appears underneath." />
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {LANGS.map((l) => (
            <button key={l.code} onClick={() => setLang(l.code)} aria-pressed={lang === l.code}
              className={'min-h-[72px] rounded-2xl border-2 p-4 text-left ' + (lang === l.code ? 'border-brand-600 bg-brand-50' : 'border-slate-300 bg-white')}>
              <div className="text-xl font-bold">{l.native}</div>
              <div className="text-sm text-slate-600">{l.english}{lang === l.code ? ' ✔' : ''}</div>
            </button>
          ))}
        </div>
        <p className="text-xs text-slate-500">
          <B hi="अभी हिंदी और अंग्रेज़ी उपलब्ध हैं।" en="Hindi and English are available at the moment." />
        </p>
      </section>

      <section className="card space-y-2 text-sm">
        <h2 className="font-bold"><B hi="आवाज़ की सुविधा" en="Voice features" /></h2>
        {health.loading && <p className="text-slate-500">…</p>}
        {h && (
          <ul className="space-y-1">
            <li>🎤 <B hi="बोलकर लिखवाना (Deepgram)" en="Speech to text (Deepgram)" />: <b>{h.deepgram_configured ? '✔' : '✖'}</b></li>
            <li>🔊 <B hi="हिंदी में सुनाना (Gemini)" en="Read aloud in Hindi (Gemini)" />: <b>{h.gemini_configured && h.deepgram_configured ? '✔' : '✖'}</b></li>
            <li>🔊 <B hi="अंग्रेज़ी में सुनाना (Deepgram)" en="Read aloud in English (Deepgram)" />: <b>{h.deepgram_configured ? '✔' : '✖'}</b></li>
          </ul>
        )}
        <p className="text-xs text-slate-500">
          <B hi="हिंदी आवाज़ हर बार सर्वर पर लिखे पाठ से मिलाकर जाँची जाती है। जाँच पूरी न हो तो आवाज़ नहीं चलती।"
            en="Hindi audio is checked against the text on the server every time. If the check fails, the audio is not played." />
        </p>
      </section>
    </Page>
  )
}
