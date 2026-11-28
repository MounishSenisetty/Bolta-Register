// Browser audio for the voice assistant: hands-free listening (silence detection) + spoken prompts.
import { fixedPrompts } from './prompts.js'

const MIME = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']

/** Keeps the microphone open for the whole conversation and records one "turn" at a time. */
class HandsFree {
  constructor() { this.stream = null; this.ctx = null; this.analyser = null; this.abortCurrent = null }

  async open() {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
    const AC = window.AudioContext || window.webkitAudioContext
    this.ctx = new AC()
    const src = this.ctx.createMediaStreamSource(this.stream)
    this.analyser = this.ctx.createAnalyser()
    this.analyser.fftSize = 1024
    src.connect(this.analyser)
  }

  /** Resolves with an audio Blob once the speaker stops talking, or null if nothing was said. */
  listen({ silenceMs = 1400, noSpeechMs = 12000, maxMs = 30000 } = {}) {
    return new Promise((resolve) => {
      const mimeType = MIME.find((t) => window.MediaRecorder.isTypeSupported(t))
      const rec = new MediaRecorder(this.stream, mimeType ? { mimeType } : undefined)
      const chunks = []
      rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data) }
      let heardSpeech = false
      let finished = false
      let result = null
      const finish = (keep) => {
        if (finished) return
        finished = true
        clearInterval(timer)
        result = keep
        if (rec.state !== 'inactive') rec.stop(); else resolve(null)
      }
      rec.onstop = () => resolve(result ? new Blob(chunks, { type: rec.mimeType || mimeType || 'audio/webm' }) : null)
      this.abortCurrent = () => finish(false)

      const buf = new Float32Array(this.analyser.fftSize)
      const calib = []
      let threshold = 0.03
      let loudFrames = 0
      let lastVoice = Date.now()
      const t0 = Date.now()
      rec.start(250)
      const timer = setInterval(() => {
        this.analyser.getFloatTimeDomainData(buf)
        let sum = 0
        for (let i = 0; i < buf.length; i += 1) sum += buf[i] * buf[i]
        const rms = Math.sqrt(sum / buf.length)
        const t = Date.now() - t0
        if (t < 400) { calib.push(rms); return }
        if (calib.length) { calib.sort((a, b) => a - b); threshold = Math.max(0.025, calib[Math.floor(calib.length / 2)] * 3); calib.length = 0 }
        if (rms > threshold) { loudFrames += 1; lastVoice = Date.now(); if (loudFrames >= 3) heardSpeech = true } else loudFrames = 0
        if (heardSpeech && Date.now() - lastVoice > silenceMs) finish(true)
        else if (!heardSpeech && t > noSpeechMs) finish(false)
        else if (t > maxMs) finish(heardSpeech)
      }, 50)
    })
  }

  abort() { if (this.abortCurrent) this.abortCurrent() }

  close() {
    this.abort()
    if (this.stream) this.stream.getTracks().forEach((t) => t.stop())
    if (this.ctx && this.ctx.state !== 'closed') this.ctx.close().catch(() => {})
    this.stream = null
  }
}

class Speaker {
  constructor() { this.audio = null; this.url = null; this.done = null }
  play(blob) {
    return new Promise((resolve, reject) => {
      this.stop()
      this.url = URL.createObjectURL(blob)
      const a = new Audio(this.url)
      this.audio = a
      this.done = resolve
      a.onended = () => { this.stop(); resolve() }
      a.onerror = () => { this.stop(); reject(new Error('Could not play the audio.')) }
      a.play().catch((e) => { this.stop(); reject(e) })
    })
  }
  stop() {
    if (this.audio) { this.audio.pause(); this.audio = null }
    if (this.url) { URL.revokeObjectURL(this.url); this.url = null }
    if (this.done) { const d = this.done; this.done = null; d() }
  }
}

/** Builds the `io` object the conversation engine talks to. */
export function createVoiceIO({ api, lang, onState, navigate, preselected }) {
  let stopped = false
  let typedResolve = null
  const mic = new HandsFree()
  const speaker = new Speaker()
  const blobs = new Map()
  const log = []
  const push = (who, text) => { log.push({ who, text }); onState({ log: log.slice(-8) }) }

  const speakBlob = async (text) => {
    const key = lang + '|' + text
    if (!blobs.has(key)) blobs.set(key, await api.speak(text, lang))
    return blobs.get(key)
  }

  return {
    lang, api, navigate, preselected,
    stopped: () => stopped,
    update: (patch) => onState(patch),
    open: () => mic.open(),

    /** Pre-generate the fixed questions in the background so they play instantly. */
    async prefetch() {
      const list = fixedPrompts(lang)
      for (let i = 0; i < list.length && !stopped; i += 2) {
        await Promise.all(list.slice(i, i + 2).map((t) => speakBlob(t).catch(() => null)))
      }
    },

    async say(text) {
      if (stopped) return
      push('agent', text)
      onState({ status: 'speaking', question: text, notice: null })
      try {
        await speaker.play(await speakBlob(text))
      } catch (e) {
        // Honest degradation: the question stays on screen and the assistant keeps listening.
        onState({ notice: (e && e.message) || 'Could not play the voice.' })
      }
      await new Promise((r) => setTimeout(r, 250)) // let the speaker go quiet so it is not heard as speech
    },

    /** Listen for one answer (or a typed one). Resolves with text, or null if nothing was said. */
    async hear() {
      if (stopped) return null
      onState({ status: 'listening', heard: '' })
      const typed = new Promise((resolve) => { typedResolve = resolve })
      const spoken = mic.listen().then(async (blob) => {
        if (!blob || stopped) return null
        onState({ status: 'thinking' })
        try { return (await api.transcribe(blob)).transcript } catch (e) {
          if (e.code !== 'no_speech_detected') onState({ notice: e.message })
          return null
        }
      })
      const text = await Promise.race([spoken, typed])
      typedResolve = null
      mic.abort()
      if (text) { push('you', text); onState({ heard: text, status: 'thinking' }) }
      return text
    },

    submitTyped(text) { if (typedResolve && text.trim()) typedResolve(text.trim()) },

    stop() { stopped = true; speaker.stop(); mic.close(); if (typedResolve) typedResolve(null) },
  }
}
