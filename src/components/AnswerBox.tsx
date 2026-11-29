import { useEffect, useRef, useState } from 'react';
import { Check, FlaskConical, Mic, Square } from 'lucide-react';
import { UI, pri, sec } from '../lib/phrases';
import { isMicSupported, startListening } from '../voice/input';
import { stopSpeaking } from '../voice/speak';
import { BigButton } from './BigButton';

/**
 * The chat composer: autofocused textarea (Wispr Flow types here) + big "हो गया" button, with the browser mic
 * as fallback. Remount it (change `key`) to clear it for the next question.
 * `compact`: the step also has tap buttons, so stay one line and do not grab focus (the keyboard would cover them).
 */
export function AnswerBox({ onSubmit, demoText, compact, disabled }: {
  onSubmit: (text: string) => void; demoText?: string; compact?: boolean; disabled?: boolean;
}) {
  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);
  const stopRef = useRef<(() => void) | null>(null);
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { if (!compact) ref.current?.focus({ preventScroll: true }); return () => stopRef.current?.(); }, [compact]);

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
    <div className="space-y-2">
      {demoText && import.meta.env.NEXT_PUBLIC_DEMO === '1' && (
        <button type="button" className="chip min-h-[56px] w-full justify-center bg-amber-50 text-base text-amber-900 ring-1 ring-amber-200" onClick={() => setText(demoText)}>
          <FlaskConical size={18} aria-hidden="true" /> {pri(UI.demoSentence)} / {sec(UI.demoSentence)}
        </button>
      )}
      <textarea
        ref={ref}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={compact ? pri(UI.answerHere) : `${pri(UI.answerHere)} / ${sec(UI.answerHere)}`}
        aria-label={sec(UI.answerHere)}
       
        disabled={disabled}
        className={'resize-none ' + (compact ? '!min-h-[3.5rem] py-3' : '!min-h-[6.5rem]')}
        rows={compact ? 1 : 3}
      />
      <div className={'grid gap-2 ' + (isMicSupported() ? 'grid-cols-2' : 'grid-cols-1')}>
        {isMicSupported() && (
          <BigButton label={listening ? UI.listening : UI.mic} icon={listening ? <Square size={18} fill="currentColor" /> : <Mic size={20} />}
            variant={listening ? 'danger' : 'secondary'} onClick={toggleMic} disabled={disabled}
            className={'px-3 ' + (listening ? 'animate-pulse' : '')} />
        )}
        <BigButton label={UI.done} icon={<Check size={22} strokeWidth={3} />} onClick={done} disabled={disabled} className="px-3" />
      </div>
    </div>
  );
}
