import { useEffect, useRef, useState } from 'react'
import { api } from '../api'
import { B, useLang, useTr } from '../lang'
import { ERROR_HI } from '../labels'

// ---- does the server have Deepgram configured? (cached for the session)
let capsPromise = null
const loadCaps = () => {
  if (!capsPromise) {
    capsPromise = api.health().then(
      (h) => ({ ok: true, deepgram: !!h.deepgram_configured, gemini: !!h.gemini_configured }),
      () => { capsPromise = null; return { ok: false, deepgram: false, gemini: false } },
    )
  }
  return capsPromise
}
function useCaps() {
  const [caps, setCaps] = useState(null)
  useEffect(() => { let live = true; loadCaps().then((c) => live && setCaps(c)); return () => { live = false } }, [])
  return caps
}

const MIME_CANDIDATES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']
const MAX_SECONDS = 120

const micSupport = () => {
  if (typeof window === 'undefined' || !window.MediaRecorder) return { hi: 'यह ब्राउज़र रिकॉर्डिंग नहीं कर सकता। कृपया टाइप करें।', en: 'This browser cannot record audio. Please type instead.' }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.isSecureContext) {
    return { hi: 'माइक के लिए सुरक्षित पेज (HTTPS या localhost) चाहिए। कृपया टाइप करें।', en: 'The microphone needs a secure page (HTTPS or localhost). Please type instead.' }
  }
  return null
}

const mmss = (s) => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0')

/** Shows the Hindi text for a known API error code (when Hindi is selected), plus the English message. */
function ErrLine({ error }) {
  const { lang } = useLang()
  const hi = lang === 'hi' ? ERROR_HI[error.code] : null
  return (
    <span>
      {hi && <b className="block">{hi}</b>}
      <span className={hi ? 'text-xs opacity-80' : ''}>{error.message}</span>
    </span>
  )
}

/**
 * Records speech, sends it to the backend (which calls Deepgram), and hands the TRANSCRIPT back.
 * The transcript is never submitted automatically: the caller shows it for review/editing first.
 */
export const cleanDictation = (t) => (t || '').replace(/[\s.]+$/, '').trim()

export function VoiceInput({ onTranscript, disabled, compact = false, hi = 'बोलने के लिए दबाएँ', en = 'Tap to speak' }) {
  const tr = useTr()
  const caps = useCaps()
  const [phase, setPhase] = useState('idle') // idle | recording | transcribing
  const [secs, setSecs] = useState(0)
  const [error, setError] = useState(null)
  const [low, setLow] = useState(false)
  const rec = useRef(null)
  const chunks = useRef([])
  const stream = useRef(null)
  const timer = useRef(null)

  useEffect(() => () => {
    clearInterval(timer.current)
    try { rec.current && rec.current.state !== 'inactive' && rec.current.stop() } catch { /* already stopped */ }
    stream.current && stream.current.getTracks().forEach((t) => t.stop())
  }, [])

  if (!caps) return null
  if (!caps.deepgram && compact) return null
  if (!caps.deepgram) {
    return <p className="rounded-xl bg-slate-100 p-3 text-sm text-slate-600"><B hi="आवाज़ से बोलने की सुविधा सर्वर पर सेट नहीं है। कृपया टाइप करें।" en="Voice input is not set up on the server. Please type instead." /></p>
  }
  const unsupported = micSupport()
  if (unsupported && compact) return null
  if (unsupported) return <p className="rounded-xl bg-slate-100 p-3 text-sm text-slate-600"><B hi={unsupported.hi} en={unsupported.en} /></p>

  const release = () => { clearInterval(timer.current); stream.current && stream.current.getTracks().forEach((t) => t.stop()); stream.current = null }

  const start = async () => {
    setError(null); setLow(false)
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
    } catch (e) {
      setError(e && e.name === 'NotAllowedError'
        ? { code: 'mic_denied', message: tr('माइक की अनुमति नहीं मिली। ब्राउज़र सेटिंग में माइक की अनुमति दें और फिर कोशिश करें।', 'Microphone permission was denied. Allow microphone access in the browser settings and try again.') }
        : { code: 'mic_missing', message: tr('माइक नहीं मिला। देखें कि माइक जुड़ा है और किसी और ऐप में नहीं चल रहा।', 'Could not access the microphone. Check that one is connected and not used by another app.') })
      return
    }
    const mimeType = MIME_CANDIDATES.find((t) => MediaRecorder.isTypeSupported(t))
    const r = new MediaRecorder(stream.current, mimeType ? { mimeType } : undefined)
    chunks.current = []
    r.ondataavailable = (ev) => { if (ev.data && ev.data.size) chunks.current.push(ev.data) }
    r.onstop = async () => {
      release()
      const blob = new Blob(chunks.current, { type: r.mimeType || mimeType || 'audio/webm' })
      setPhase('transcribing')
      try {
        const out = await api.transcribe(blob)
        setLow(typeof out.confidence === 'number' && out.confidence < 0.85)
        onTranscript(out.transcript, out)
      } catch (e) {
        setError(e)
      } finally { setPhase('idle') }
    }
    rec.current = r
    r.start()
    setSecs(0); setPhase('recording')
    timer.current = setInterval(() => setSecs((s) => {
      if (s + 1 >= MAX_SECONDS) { stop() }
      return s + 1
    }), 1000)
  }

  const stop = () => {
    clearInterval(timer.current)
    if (rec.current && rec.current.state !== 'inactive') rec.current.stop()
  }

  if (compact) {
    return (
      <span className="inline-flex flex-col items-end">
        {phase === 'recording' ? (
          <button type="button" onClick={stop} className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-red-700 px-3 text-sm font-bold text-white" aria-label="Stop recording">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-white" />{mmss(secs)} ⏹
          </button>
        ) : (
          <button type="button" onClick={start} disabled={disabled || phase === 'transcribing'} aria-label={tr('बोलकर भरें', 'Fill by voice')}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-brand-50 px-3 text-lg text-brand-700 hover:bg-brand-100 disabled:opacity-50">
            {phase === 'transcribing' ? '…' : '🎤'}
          </button>
        )}
        {error && <span className="mt-1 max-w-[16rem] text-right text-xs text-red-800" role="alert"><ErrLine error={error} /></span>}
      </span>
    )
  }

  return (
    <div className="space-y-2">
      {phase === 'recording' ? (
        <button type="button" onClick={stop} className="btn-danger w-full text-lg" aria-label="Stop recording">
          <span className="h-3 w-3 animate-pulse rounded-full bg-white" />
          <B hi={'रिकॉर्डिंग ' + mmss(secs) + ' — रोकने के लिए दबाएँ'} en="Recording — tap to stop" />
        </button>
      ) : (
        <button type="button" onClick={start} disabled={disabled || phase === 'transcribing'} className="btn-secondary w-full text-lg">
          {phase === 'transcribing' ? <B hi="आवाज़ को लिखा जा रहा है…" en="Converting speech to text…" /> : <>🎤 <B hi={hi} en={en} /></>}
        </button>
      )}
      {phase === 'recording' && (
        <p className="text-xs text-slate-600"><B hi="फ़ोन के पास साफ़ बोलें: नाम, महीना, बीपी, लक्षण। पूरा होने पर फिर दबाएँ।" en="Speak clearly near the phone: name, month, BP, symptoms. Tap again to finish." /></p>
      )}
      {low && (
        <p className="rounded-lg bg-amber-50 p-2 text-sm font-semibold text-amber-900">
          ⚠ <B hi="आवाज़ साफ़ नहीं थी। लिखा हुआ ध्यान से जाँचें, ख़ासकर नाम और अंक।" en="The recording was not very clear. Check the text carefully, especially names and numbers." />
        </p>
      )}
      {error && <p className="rounded-lg bg-red-50 p-2 text-sm text-red-800" role="alert"><ErrLine error={error} /></p>}
    </div>
  )
}

/**
 * Reads text aloud in the selected language: Hindi -> Gemini TTS (server verifies the audio against the text),
 * English -> Deepgram. Pass both versions; only the selected language is spoken.
 */
export function SpeakButton({ hi, en, compact = false }) {
  const { lang } = useLang()
  const caps = useCaps()
  const [state, setState] = useState('idle') // idle | loading | playing
  const [error, setError] = useState(null)
  const audio = useRef(null)
  const url = useRef(null)

  const cleanup = () => {
    if (audio.current) { audio.current.pause(); audio.current = null }
    if (url.current) { URL.revokeObjectURL(url.current); url.current = null }
  }
  useEffect(() => cleanup, [])

  if (!caps) return null
  const speakLang = lang === 'hi' && hi ? 'hi' : 'en'
  const text = speakLang === 'hi' ? hi : en
  // Hindi speech needs Gemini; English needs Deepgram. Hide the control if its engine is not configured.
  if (speakLang === 'hi' ? !caps.gemini || !caps.deepgram : !caps.deepgram) return null

  const toggle = async () => {
    if (state === 'playing') { cleanup(); setState('idle'); return }
    setError(null); setState('loading')
    try {
      const blob = await api.speak(text, speakLang)
      cleanup()
      url.current = URL.createObjectURL(blob)
      const a = new Audio(url.current)
      audio.current = a
      a.onended = () => { cleanup(); setState('idle') }
      a.onerror = () => { cleanup(); setState('idle'); setError({ code: 'play', message: 'Could not play the audio.' }) }
      await a.play()
      setState('playing')
    } catch (e) {
      cleanup(); setState('idle'); setError(e)
    }
  }

  return (
    <span className="inline-flex flex-col items-start">
      <button type="button" onClick={toggle} disabled={state === 'loading'}
        className={'inline-flex items-center gap-2 rounded-xl bg-slate-100 px-4 font-semibold text-slate-800 hover:bg-slate-200 disabled:opacity-60 ' + (compact ? 'min-h-[44px] text-sm' : 'min-h-[48px]')}>
        {state === 'loading' ? <B hi="आवाज़ बन रही है…" en="Preparing audio…" /> : state === 'playing' ? <>⏹ <B hi="रोकें" en="Stop" /></> : <>🔊 <B hi="सुनें" en="Listen" /></>}
      </button>
      {error && <span className="mt-1 text-xs text-red-800" role="alert"><ErrLine error={error} /></span>}
    </span>
  )
}

/** A form label with a small 🎤 beside it: speak to fill that one field. onText gets the transcript. */
export function MicLabel({ htmlFor, children, onText }) {
  return (
    <div className="mb-1 flex items-center justify-between gap-2">
      <label htmlFor={htmlFor} className="!mb-0">{children}</label>
      <VoiceInput compact onTranscript={(t) => onText(t)} />
    </div>
  )
}
