import { useEffect, useRef, useState } from 'react';
import { initialFlow, manualFields, reduce, type Effect, type FlowEvent, type FlowState } from '../lib/flow';
import { P, UI } from '../lib/phrases';
import { todayISO } from '../lib/dates';
import { addPending, getBeneficiaries, newId, saveVisit } from '../lib/store';
import { ExtractError, extractVisit, lite } from '../api';
import { speak } from '../voice/speak';
import { AnswerBox } from '../components/AnswerBox';
import { AlertBanner } from '../components/AlertBanner';
import { BigButton } from '../components/BigButton';
import { ReviewCard } from '../components/ReviewCard';

const DEMO_SENTENCE = 'Sunita Devi ke ghar gayi, saatvan mahina, BP 150 by 100, pairon mein sujan hai, IFA le rahi hai';
const WAITING = ['MATCH_NAME', 'ASK_MISSING', 'CONFIRM_VALUE', 'CONFIRM', 'EXTRACTING'];

export default function Record() {
  const [s, setS] = useState<FlowState>(initialFlow);
  const ref = useRef(s);
  const voiceGen = useRef(0);

  // ponytail: effects run straight from dispatch; useReducer would need a separate effect queue for the same thing.
  const dispatch = (e: FlowEvent) => {
    const [next, fx] = reduce(ref.current, e);
    ref.current = next;
    setS(next);
    run(fx);
  };

  const run = (fx: Effect[]) => {
    const phrases = fx.flatMap((f) => (f.type === 'say' ? [f.phrase.speak] : []));
    if (phrases.length) {
      const gen = ++voiceGen.current; // a newer prompt cancels the rest of an older one
      phrases.reduce((p, t) => p.then(() => (gen === voiceGen.current ? speak(t) : undefined)), Promise.resolve());
    }
    for (const f of fx) {
      if (f.type === 'save') {
        saveVisit(f.record);
        if (f.record.confirmed && f.record.dangerReasons.length) navigator.vibrate?.(400);
      }
      if (f.type === 'queue') addPending({ utterance: f.utterance, createdAt: new Date().toISOString(), visitId: f.visitId });
      if (f.type === 'extract') {
        extractVisit({ utterance: f.utterance, question: f.question, current: f.current, beneficiaries: lite(getBeneficiaries()) })
          .then((draft) => dispatch({ type: 'EXTRACTED', draft, beneficiaries: getBeneficiaries() }))
          .catch((err) => dispatch({ type: 'EXTRACT_FAILED', retry: err instanceof ExtractError && err.retry }));
      }
    }
  };

  // Start on open; safety rule on leaving: an unconfirmed danger sign still reaches the ANM.
  useEffect(() => {
    dispatch({ type: 'START', visitId: newId(), today: todayISO() });
    return () => dispatch({ type: 'TIMEOUT' });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Safety rule: 60 s without confirming.
  useEffect(() => {
    if (!WAITING.includes(s.step)) return;
    const t = setTimeout(() => dispatch({ type: 'TIMEOUT' }), 60_000);
    return () => clearTimeout(t);
  }, [s.step, s.prompt]); // eslint-disable-line react-hooks/exhaustive-deps

  const answer = (text: string) => dispatch({ type: 'ANSWER', text });
  const person = s.pool.find((b) => b.id === s.beneficiaryId);
  const boxKey = `${s.step}-${s.questions}-${s.askField}-${s.utterances.length}`;

  return (
    <div className="space-y-4">
      {s.step === 'ALERT' && <AlertBanner reasons={s.dangerReasons} />}

      {s.notice && (
        <div role="alert" className="card border-2 border-amber-500 bg-amber-50">
          <p className="text-xl font-bold" lang="hi">🔁 {s.notice.speak}</p>
          <p className="text-base text-slate-700">{s.notice.show}</p>
        </div>
      )}

      {s.prompt && (
        <div className={'card ' + (s.step === 'SAVED' || s.step === 'ALERT' ? 'border-2 border-green-600 bg-green-50' : 'bg-brand-50')} aria-live="polite">
          {(s.step === 'SAVED' || s.step === 'ALERT') && <p className="text-5xl" aria-hidden="true">✅</p>}
          <p className="text-2xl font-extrabold" lang="hi">{s.prompt.speak}</p>
          <p className="mt-1 text-base text-slate-700">{s.prompt.show}</p>
          <button type="button" className="mt-2 text-base font-semibold text-brand-700 underline" onClick={() => speak(s.prompt!.speak)}>🔊 फिर सुनें / Play again</button>
        </div>
      )}

      {s.step === 'CAPTURE' && <AnswerBox key={boxKey} onSubmit={answer} demoText={DEMO_SENTENCE} />}

      {s.step === 'EXTRACTING' && (
        <div className="card flex items-center gap-3 text-xl font-bold" role="status">
          <span className="h-8 w-8 animate-spin rounded-full border-4 border-brand-100 border-t-brand-700" />
          {UI.thinking.hi} / {UI.thinking.en}
        </div>
      )}

      {s.step === 'MATCH_NAME' && (
        <>
          {s.candidates.length ? (
            <div className="space-y-3">
              {s.pool.filter((b) => s.candidates.includes(b.id)).map((b) => (
                <BigButton key={b.id} variant="secondary" icon="👩" onClick={() => dispatch({ type: 'PICK', id: b.id })}
                  label={{ hi: `${b.nameHi} (${b.husbandNameHi} वाली)`, en: `${b.name}, husband ${b.husbandName}` }} />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <BigButton label={UI.yes} onClick={() => answer('हाँ')} />
              <BigButton label={UI.no} variant="ghost" onClick={() => answer('नहीं')} />
            </div>
          )}
          <AnswerBox key={boxKey} onSubmit={answer} />
        </>
      )}

      {s.step === 'ASK_MISSING' && (
        <>
          <AnswerBox key={boxKey} onSubmit={answer} />
          {s.askField === 'beneficiary_name' && (
            <div className="space-y-2">
              <p className="font-bold">{UI.pickPerson.hi} / {UI.pickPerson.en}</p>
              {getBeneficiaries().map((b) => (
                <BigButton key={b.id} variant="secondary" onClick={() => dispatch({ type: 'PICK', id: b.id })}
                  label={{ hi: b.nameHi, en: `${b.name}${b.husbandName ? ', ' + b.husbandName : ''}` }} />
              ))}
            </div>
          )}
        </>
      )}

      {s.step === 'CONFIRM_VALUE' && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <BigButton label={UI.yes} onClick={() => answer('हाँ')} />
            <BigButton label={UI.no} variant="ghost" onClick={() => answer('नहीं')} />
          </div>
          <AnswerBox key={boxKey} onSubmit={answer} />
        </>
      )}

      {s.step === 'CONFIRM' && (
        <>
          <ReviewCard draft={s.draft} nameHi={person?.nameHi} today={s.today} manual={manualFields(s)}
            onSet={(patch) => dispatch({ type: 'SET_FIELDS', patch })} />
          <div className="grid grid-cols-2 gap-3">
            <BigButton label={UI.correct} icon="👍" onClick={() => answer('सही')} />
            <BigButton label={UI.change} icon="✏️" variant="ghost" onClick={() => answer('बदलो')} />
          </div>
          <AnswerBox key={boxKey} onSubmit={answer} />
        </>
      )}

      {(s.step === 'SAVED' || s.step === 'ALERT' || s.step === 'IDLE') && (
        <div className="space-y-3">
          <BigButton big icon="🎤" label={s.step === 'IDLE' ? UI.speak : UI.nextVisit} onClick={() => dispatch({ type: 'START', visitId: newId(), today: todayISO() })} />
          {s.step === 'ALERT' && <BigButton icon="🚨" variant="danger" to="/anm" label={UI.alerts} />}
          <BigButton icon="🏠" variant="ghost" to="/" label={UI.home} />
        </div>
      )}

      {s.step === 'IDLE' && s.prompt === P.queued && <p className="text-base text-slate-700">⏳ {UI.pending.hi} / {UI.pending.en}</p>}
    </div>
  );
}
