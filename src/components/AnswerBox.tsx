import { useEffect, useRef, useState } from 'react';
import { UI } from '../lib/phrases';
import { isMicSupported, startListening } from '../voice/input';
import { stopSpeaking } from '../voice/speak';
import { BigButton } from './BigButton';

/**
 * Big autofocused textarea (Wispr Flow types here) + "हो गया" button, with the browser mic as fallback.
 * Remount it (change `key`) to clear it for the next question.
 */
export function AnswerBox({ onSubmit, demoText }: { onSubmit: (text: string) => void; demoText?: string }) {
  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);
  const stopRef = useRef<(() => void) | null>(null);
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { ref.current?.focus(); return () => stopRef.current?.(); }, []);

  const toggleMic = () => {
    if (listening) { stopRef.current?.(); return; }
    stopSpeaking(); // do not record our own voice
    const before = text ? text + ' ' : '';
    setListening(true);
    stopRef.current = startListening((t) => setText(before + t), () => { setListening(false); stopRef.current = null; });
  };

  const done = () => {
    stopRef.current?.();
    // Read the box itself, not `text`: Android keyboards (incl. Wispr Flow) keep typed words "composing" until the
    // tap on this button blurs the box, so React state can still be stale (often empty) at this moment.
    onSubmit(ref.current?.value ?? text);
    setText('');
  };

  return (
    <div className="space-y-3">
      <textarea
        ref={ref}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={`${UI.answerHere.hi} / ${UI.answerHere.en}`}
        aria-label={UI.answerHere.en}
        lang="hi"
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <BigButton label={UI.done} icon="✅" onClick={done} />
        {isMicSupported() && (
          <BigButton label={listening ? UI.stopMic : UI.mic} icon={listening ? '⏹️' : '🎤'} variant={listening ? 'danger' : 'secondary'} onClick={toggleMic} />
        )}
      </div>
      {demoText && import.meta.env.NEXT_PUBLIC_DEMO === '1' && (
        <button type="button" className="text-base font-semibold text-brand-700 underline" onClick={() => setText(demoText)}>
          {UI.demoSentence.hi} / {UI.demoSentence.en}
        </button>
      )}
    </div>
  );
}
