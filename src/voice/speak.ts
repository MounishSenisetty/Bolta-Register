// Text-to-speech. Tries the optional Sarvam route (/api/tts) first, then the browser's own voice.
// Hindi text must be Devanagari (see phrases.ts). The language follows the text: any Devanagari -> Hindi voice,
// otherwise (the app set to English) -> English voice.

let sarvamOff = false; // /api/tts answered 501 (no key) or failed: use speechSynthesis for the rest of the session
let audio: HTMLAudioElement | null = null;
let noVoiceNotified = false;

/** Fired once on window when the device has no Hindi voice; the layout shows a notice. */
export const NO_HINDI_VOICE_EVENT = 'br:no-hindi-voice';

export function stopSpeaking() {
  audio?.pause();
  audio = null;
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
}

const isHindi = (text: string) => /[\u0900-\u097F]/.test(text);

async function voiceFor(lang: 'hi' | 'en'): Promise<SpeechSynthesisVoice | undefined> {
  const norm = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().replace('_', '-');
  const find = () => {
    const vs = speechSynthesis.getVoices();
    return lang === 'hi' ? vs.find((v) => norm(v).startsWith('hi')) : vs.find((v) => norm(v) === 'en-in') ?? vs.find((v) => norm(v).startsWith('en'));
  };
  if (speechSynthesis.getVoices().length) return find();
  // Voices load asynchronously on first use.
  await new Promise<void>((res) => {
    speechSynthesis.addEventListener('voiceschanged', () => res(), { once: true });
    setTimeout(res, 1500);
  });
  return find();
}

async function trySarvam(text: string, lang: 'hi' | 'en'): Promise<boolean> {
  if (sarvamOff) return false;
  try {
    const r = await fetch('/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, lang: lang === 'hi' ? 'hi-IN' : 'en-IN' }) });
    if (!r.ok) { sarvamOff = true; return false; }
    const url = URL.createObjectURL(await r.blob());
    const a = new Audio(url);
    audio = a;
    await new Promise<void>((res) => { a.onended = a.onerror = a.onpause = () => res(); a.play().catch(() => res()); });
    URL.revokeObjectURL(url);
    return true;
  } catch {
    return false; // offline: fall back for this phrase only
  }
}

export async function speak(text: string): Promise<void> {
  stopSpeaking();
  if (!text || typeof window === 'undefined') return;
  const lang = isHindi(text) ? 'hi' : 'en';
  if (await trySarvam(text, lang)) return;
  if (typeof speechSynthesis === 'undefined') return;
  const voice = await voiceFor(lang);
  if (!voice) {
    // An English voice reading Devanagari is gibberish: keep the text on screen only.
    if (lang === 'hi' && !noVoiceNotified) { noVoiceNotified = true; window.dispatchEvent(new Event(NO_HINDI_VOICE_EVENT)); }
    return;
  }
  const u = new SpeechSynthesisUtterance(text);
  u.voice = voice;
  u.lang = voice.lang;
  u.rate = 0.9;
  await new Promise<void>((res) => { u.onend = u.onerror = () => res(); speechSynthesis.speak(u); });
}
