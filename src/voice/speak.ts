// Text-to-speech. Tries the optional Sarvam route (/api/tts) first, then the browser's own voice.
// Hindi text must be Devanagari (see phrases.ts). The language follows the text: any Devanagari -> Hindi voice,
// otherwise (the app set to English) -> English voice.

let sarvamOff = false; // /api/tts answered 501 (no SARVAM_API_KEY): use speechSynthesis for the rest of the session
let audio: HTMLAudioElement | null = null;
let noVoiceNotified = false;
let seq = 0; // bumped on every stop: a clip that arrives after a newer prompt started must not play
const clips = new Map<string, string>(); // lang|text -> audio URL, so replays and repeated prompts are instant
const SARVAM_WAIT_MS = 6000; // slower than this (venue Wi-Fi): use the phone's voice for this sentence

/** Fired once on window when the device has no Hindi voice; the layout shows a notice. */
export const NO_HINDI_VOICE_EVENT = 'br:no-hindi-voice';

export function stopSpeaking() {
  seq++;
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

/** Sarvam audio for this sentence (cached), or null to use the phone's voice instead. */
async function sarvamClip(text: string, lang: 'hi' | 'en'): Promise<string | null> {
  const key = `${lang}|${text}`;
  const hit = clips.get(key);
  if (hit) return hit;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), SARVAM_WAIT_MS);
  try {
    const r = await fetch('/api/tts', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctl.signal,
      body: JSON.stringify({ text, lang: lang === 'hi' ? 'hi-IN' : 'en-IN' }),
    });
    if (r.status === 501) { sarvamOff = true; return null; } // not configured on this deployment
    if (!r.ok) return null; // a failed request: phone voice for this sentence only
    const url = URL.createObjectURL(await r.blob());
    clips.set(key, url);
    return url;
  } catch {
    return null; // offline or too slow: phone voice for this sentence only
  } finally {
    clearTimeout(timer);
  }
}

/** true = handled by Sarvam (played, or cut off by a newer prompt); false = fall back to the phone's voice. */
async function trySarvam(text: string, lang: 'hi' | 'en', my: number): Promise<boolean> {
  if (sarvamOff) return false;
  const url = await sarvamClip(text, lang);
  if (my !== seq) return true; // a newer prompt started while this one downloaded: stay quiet
  if (!url) return false;
  const a = new Audio(url);
  audio = a;
  return new Promise<boolean>((res) => {
    a.onended = a.onpause = () => res(true);
    a.onerror = () => res(false);
    a.play().catch(() => res(false));
  });
}

export async function speak(text: string): Promise<void> {
  stopSpeaking();
  const my = seq;
  if (!text || typeof window === 'undefined') return;
  const lang = isHindi(text) ? 'hi' : 'en';
  if (await trySarvam(text, lang, my)) return;
  if (my !== seq || typeof speechSynthesis === 'undefined') return;
  const voice = await voiceFor(lang);
  if (my !== seq) return;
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
