// Speech-to-text fallback (Wispr Flow is primary: it types straight into the focused textarea).
// One module so it can later be swapped for the Wispr Flow API.
import { getLanguage } from '../lib/phrases';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const Recognition = (): any =>
  typeof window === 'undefined' ? undefined : (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition; // eslint-disable-line @typescript-eslint/no-explicit-any

export function isMicSupported(): boolean {
  return !!Recognition();
}

/** Listens in Hindi (hi-IN) with live interim text. Returns stop(). `onEnd` fires when the browser stops listening. */
export function startListening(onText: (text: string, isFinal: boolean) => void, onEnd?: () => void): () => void {
  const Ctor = Recognition();
  if (!Ctor) { onEnd?.(); return () => {}; }
  const r = new Ctor();
  r.lang = getLanguage() === 'en' ? 'en-IN' : 'hi-IN'; // hi-IN still understands mixed-in English words
  r.interimResults = true;
  r.continuous = false; // ponytail: one phrase per tap; continuous mode repeats words on Android Chrome
  r.onresult = (e: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => {
    let text = '';
    let final = true;
    for (let i = 0; i < e.results.length; i++) {
      text += e.results[i][0].transcript;
      if (!e.results[i].isFinal) final = false;
    }
    onText(text.trim(), final);
  };
  r.onend = () => onEnd?.();
  r.onerror = () => onEnd?.();
  r.start();
  return () => r.stop();
}
