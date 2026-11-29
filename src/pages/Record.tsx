import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check, CircleCheck, CloudOff, Cpu, Hand, Mic, NotebookPen, NotebookTabs, PenLine, RotateCcw, Siren, ThumbsUp, User, Volume2 } from 'lucide-react';
import { initialFlow, manualFields, reduce, type Effect, type FlowEvent, type FlowState } from '../lib/flow';
import { P, UI, type Phrase, pri, sec, sayText, subText } from '../lib/phrases';
import { todayISO } from '../lib/dates';
import { addPending, getBeneficiaries, newId, saveVisit } from '../lib/store';
import { ExtractError, extractVisit, lite } from '../api';
import { speak } from '../voice/speak';
import { AnswerBox } from '../components/AnswerBox';
import { AlertBanner } from '../components/AlertBanner';
import { BigButton } from '../components/BigButton';
import { ReviewCard } from '../components/ReviewCard';
import { Footer } from '../components/Footer';

const DEMO_SENTENCE = 'Sunita Devi ke ghar gayi, saatvan mahina, BP 150 by 100, pairon mein sujan hai, IFA le rahi hai';
const WAITING = ['MATCH_NAME', 'ASK_MISSING', 'CONFIRM_VALUE', 'CONFIRM', 'EXTRACTING'];

/** One line of the conversation. The reducer owns the flow; this log only remembers what was said, for the screen. */
type MsgBody =
  | { who: 'app' | 'notice' | 'done'; phrase: Phrase }
  | { who: 'me'; text: string }
  | { who: 'alert'; reasons: string[] };
type Msg = MsgBody & { id: number };

export default function Record() {
  const [s, setS] = useState<FlowState>(initialFlow);
  const [log, setLog] = useState<Msg[]>([]);
  const [basicMode, setBasicMode] = useState(false); // /api/extract used the built-in parser (no AI key)
  const ref = useRef(s);
  const voiceGen = useRef(0);
  const msgId = useRef(0);

  const push = (m: MsgBody) => setLog((l) => [...l, { ...m, id: ++msgId.current }]);

  // ponytail: effects run straight from dispatch; useReducer would need a separate effect queue for the same thing.
  const dispatch = (e: FlowEvent) => {
    if (e.type === 'START') setLog([]);
    const [next, fx] = reduce(ref.current, e);
    ref.current = next;
    setS(next);
    run(fx);
  };

  const run = (fx: Effect[]) => {
    const phrases = fx.flatMap((f) => (f.type === 'say' ? [sayText(f.phrase)] : []));
    if (phrases.length) {
      const gen = ++voiceGen.current; // a newer prompt cancels the rest of an older one
      phrases.reduce((p, t) => p.then(() => (gen === voiceGen.current ? speak(t) : undefined)), Promise.resolve());
    }
    const st = ref.current;
    for (const f of fx) {
      if (f.type === 'say') {
        if (f.phrase === P.unclear) push({ who: 'notice', phrase: f.phrase });
        else if (f.phrase === P.highRisk) push({ who: 'alert', reasons: st.dangerReasons });
        else push({ who: (st.step === 'SAVED' || st.step === 'ALERT') && f.phrase === st.prompt ? 'done' : 'app', phrase: f.phrase });
      }
      if (f.type === 'save') {
        saveVisit(f.record);
        if (f.record.confirmed && f.record.dangerReasons.length) navigator.vibrate?.(400);
      }
      if (f.type === 'queue') addPending({ utterance: f.utterance, createdAt: new Date().toISOString(), visitId: f.visitId });
      if (f.type === 'extract') {
        extractVisit({ utterance: f.utterance, question: f.question, askedField: f.askedField, current: f.current, beneficiaries: lite(getBeneficiaries()) })
          .then(({ draft, mode }) => { if (mode === 'basic') setBasicMode(true); dispatch({ type: 'EXTRACTED', draft, beneficiaries: getBeneficiaries() }); })
          .catch((err) => dispatch({ type: 'EXTRACT_FAILED', retry: err instanceof ExtractError && err.retry }));
      }
    }
  };

  // Start on open; safety rule on leaving: an unconfirmed danger sign still reaches the ANM.
  useEffect(() => {
    dispatch({ type: 'START', visitId: newId(), today: todayISO() });
    return () => dispatch({ type: 'TIMEOUT' });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep the newest message and its buttons in view, like a chat. Scroll to the very bottom of the page: anything
  // higher would leave the newest message under the pinned composer.
  useEffect(() => { window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' }); }, [log.length, s.step]);

  // Safety rule: 60 s without confirming.
  useEffect(() => {
    if (!WAITING.includes(s.step)) return;
    const t = setTimeout(() => dispatch({ type: 'TIMEOUT' }), 60_000);
    return () => clearTimeout(t);
  }, [s.step, s.prompt]); // eslint-disable-line react-hooks/exhaustive-deps

  const answer = (text: string) => {
    if (text.trim()) push({ who: 'me', text: text.trim() });
    dispatch({ type: 'ANSWER', text });
  };
  const pick = (id: string, said: string) => { push({ who: 'me', text: said }); dispatch({ type: 'PICK', id }); };
  const restart = () => dispatch({ type: 'START', visitId: newId(), today: todayISO() });

  const person = s.pool.find((b) => b.id === s.beneficiaryId);
  const boxKey = `${s.step}-${s.questions}-${s.askField}-${s.utterances.length}`;
  const finished = s.step === 'SAVED' || s.step === 'ALERT' || s.step === 'IDLE';
  const hasButtons = s.step === 'MATCH_NAME' || s.step === 'CONFIRM_VALUE' || s.step === 'CONFIRM';

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-10 flex items-center gap-2 bg-canvas/95 px-2 py-1 backdrop-blur lg:px-8 lg:py-3">
        <Link to="/" aria-label={`${pri(UI.back)} / ${sec(UI.back)}`} className="flex h-14 w-14 items-center justify-center rounded-full active:bg-slate-200">
          <ArrowLeft size={26} aria-hidden="true" />
        </Link>
        <span className="leading-tight">
          <span className="block text-xl font-extrabold">{pri(UI.recordTitle)}</span>
          <span className="block text-sm font-semibold text-slate-500">{sec(UI.recordTitle)}</span>
        </span>
        {basicMode && (
          <span className="ml-auto flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1.5 text-sm font-bold text-amber-900 ring-1 ring-amber-200"
            title={`${pri(UI.basicMode)} · ${sec(UI.basicMode)}`}>
            <Cpu size={16} aria-hidden="true" />
            <span>{pri(UI.basicMode)}</span>
            <span className="hidden font-semibold opacity-80 sm:inline">· {sec(UI.basicMode)}</span>
          </span>
        )}
      </header>

      {/* Laptop: chat column + live register panel. Phone: just the chat. */}
      <div className="mx-auto flex w-full max-w-6xl flex-1 gap-8 lg:px-8">
      <div className="flex min-w-0 flex-1 flex-col">
      <div className="mx-auto w-full max-w-3xl flex-1 space-y-3 px-3 pb-4 pt-2" aria-live="polite">
        {log.map((m) => <Bubble key={m.id} m={m} />)}

        {s.step === 'EXTRACTING' && (
          <Row>
            <div className="rounded-3xl rounded-tl-lg bg-white px-5 py-4 shadow-soft" role="status" aria-label={sec(UI.thinking)}>
              <span className="flex gap-1.5">{[0, 150, 300].map((d) => <span key={d} className="h-2.5 w-2.5 animate-bounce rounded-full bg-brand-400" style={{ animationDelay: `${d}ms` }} />)}</span>
            </div>
          </Row>
        )}

        {/* Tap answers for the current question, attached under its bubble. */}
        {s.step === 'MATCH_NAME' && (
          <Indent>
            {s.candidates.length ? s.pool.filter((b) => s.candidates.includes(b.id)).map((b) => (
              <BigButton key={b.id} variant="secondary" icon={<User size={20} />} onClick={() => pick(b.id, pri({ hi: `${b.husbandNameHi} वाली`, en: `${b.husbandName}'s wife` }))}
                label={{ hi: `${b.husbandNameHi} वाली`, en: `${b.husbandName}'s wife (${b.name})` }} />
            )) : <YesNo onAnswer={answer} />}
          </Indent>
        )}
        {s.step === 'CONFIRM_VALUE' && <Indent><YesNo onAnswer={answer} /></Indent>}
        {s.step === 'ASK_MISSING' && s.askField === 'beneficiary_name' && (
          <Indent>
            <p className="px-1 text-base font-bold text-slate-600">{pri(UI.pickPerson)} / {sec(UI.pickPerson)}</p>
            {getBeneficiaries().map((b) => (
              <BigButton key={b.id} variant="secondary" icon={<User size={20} />} onClick={() => pick(b.id, pri({ hi: b.nameHi, en: b.name }))}
                label={{ hi: b.nameHi, en: `${b.name}${b.husbandName ? ', ' + b.husbandName : ''}` }} />
            ))}
          </Indent>
        )}
        {s.step === 'CONFIRM' && (
          <Indent>
            <div className="xl:hidden">{/* on wide screens the live panel shows it */}
              <ReviewCard draft={s.draft} nameHi={person?.nameHi} isChild={person?.kind === 'child'} today={s.today} manual={manualFields(s)}
                onSet={(patch) => dispatch({ type: 'SET_FIELDS', patch })} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <BigButton label={UI.correct} icon={<ThumbsUp size={20} />} onClick={() => answer('सही है')} />
              <BigButton label={UI.change} icon={<PenLine size={20} />} variant="ghost" onClick={() => answer('बदलो')} />
            </div>
          </Indent>
        )}

        <Footer />
      </div>

      {/* Composer (or the next action once the visit is saved), always at the thumb. */}
      <div className="sticky bottom-0 z-10 border-t border-slate-200 bg-white/95 px-3 pt-3 backdrop-blur pb-[max(env(safe-area-inset-bottom),12px)] lg:rounded-t-3xl lg:border-x">
        <div className="mx-auto w-full max-w-3xl">
        {finished ? (
          <div className="space-y-2">
            <BigButton icon={<Mic size={22} />} label={s.step === 'IDLE' ? UI.speak : UI.nextVisit} onClick={restart} />
            {s.step === 'ALERT' && <BigButton icon={<Siren size={20} />} variant="danger" to="/anm" label={UI.alerts} />}
          </div>
        ) : (
          <AnswerBox key={boxKey} onSubmit={answer} compact={hasButtons} disabled={s.step === 'EXTRACTING'}
            demoText={s.step === 'CAPTURE' ? DEMO_SENTENCE : undefined} />
        )}
        </div>
      </div>
      </div>

      {/* "Register khud bharta hai": on wide screens, watch the entry fill in while she talks. */}
      <aside className="sticky top-24 hidden w-[400px] shrink-0 self-start pb-6 pt-2 xl:block">
        <div className="mb-3 flex items-center gap-3 px-1">
          <span className="icon-badge h-11 w-11 bg-brand-100 text-brand-700"><NotebookTabs size={22} aria-hidden="true" /></span>
          <span className="leading-tight">
            <span className="block text-xl font-extrabold">{pri(UI.registerEntry)}</span>
            <span className="block text-sm font-semibold text-slate-500">{sec(UI.registerEntry)}</span>
          </span>
        </div>
        {s.utterances.length || s.step === 'CONFIRM' || finished ? (
          <ReviewCard draft={s.draft} nameHi={person?.nameHi} isChild={person?.kind === 'child'} today={s.today} manual={s.step === 'CONFIRM' ? manualFields(s) : []}
            onSet={(patch) => dispatch({ type: 'SET_FIELDS', patch })} />
        ) : (
          <p className="card border-2 border-dashed border-slate-200 text-center text-lg font-semibold text-slate-500 shadow-none">
            <span>{pri(UI.fillsLive)}</span><span className="block text-base font-medium">{sec(UI.fillsLive)}</span>
          </p>
        )}
      </aside>
      </div>
    </div>
  );
}

const Row = ({ children }: { children: React.ReactNode }) => (
  <div className="flex items-end gap-2">
    <span className="icon-badge mb-1 h-9 w-9 rounded-full bg-brand-600 text-white" aria-hidden="true"><NotebookPen size={16} /></span>
    {children}
  </div>
);

const Indent = ({ children }: { children: React.ReactNode }) => <div className="ml-11 space-y-2">{children}</div>;

function Bubble({ m }: { m: Msg }) {
  if (m.who === 'me') {
    return (
      <div className="flex justify-end">
        <p className="max-w-[85%] rounded-3xl rounded-tr-lg bg-brand-600 px-4 py-3 text-lg font-semibold text-white shadow-soft">{m.text}</p>
      </div>
    );
  }
  if (m.who === 'alert') return <AlertBanner reasons={m.reasons} />;
  if (m.who === 'notice') {
    return (
      <div className="flex justify-center">
        <p className="flex items-center gap-2 rounded-full bg-amber-50 px-4 py-2 text-base font-bold text-amber-900 ring-1 ring-amber-200">
          <RotateCcw size={18} aria-hidden="true" />{sayText(m.phrase)}
        </p>
      </div>
    );
  }
  const done = m.who === 'done';
  const queued = m.phrase === P.queued;
  return (
    <Row>
      {/* The whole bubble is the replay button: a big, easy target. */}
      <button type="button" onClick={() => speak(sayText(m.phrase))} aria-label={`${UI.playAgain.en}: ${m.phrase.en}`}
        className={'max-w-[85%] rounded-3xl rounded-tl-lg px-4 py-3 text-left shadow-soft active:scale-[0.99] ' +
          (done ? 'bg-green-50 ring-2 ring-green-500' : queued ? 'bg-amber-50 ring-1 ring-amber-200' : 'bg-white')}>
        {done && <CircleCheck size={40} className="mb-1 text-green-600" aria-hidden="true" />}
        {queued && <CloudOff size={28} className="mb-1 text-amber-700" aria-hidden="true" />}
        <span className="block text-xl font-bold leading-snug">{sayText(m.phrase)}</span>
        <span className="mt-1 flex items-end justify-between gap-3">
          <span className="text-sm text-slate-500">{subText(m.phrase)}</span>
          <Volume2 size={18} className="shrink-0 text-brand-500" aria-hidden="true" />
        </span>
      </button>
    </Row>
  );
}

function YesNo({ onAnswer }: { onAnswer: (t: string) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <BigButton label={UI.yes} icon={<Check size={20} strokeWidth={3} />} onClick={() => onAnswer('हाँ')} />
      <BigButton label={UI.no} icon={<Hand size={20} />} variant="ghost" onClick={() => onAnswer('नहीं')} />
    </div>
  );
}
