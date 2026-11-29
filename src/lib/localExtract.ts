// Basic mode: a rule-based parser that returns the same VisitDraft shape as the AI, so the core flow works
// end to end with no API key. /api/extract uses this when GEMINI_API_KEY is unset or the Gemini call fails.
// Pure TypeScript (no browser APIs), like the rest of src/lib. It only extracts; risk stays with checkDanger().
import type { AskField, Symptom, VisitDraft, VisitType } from './types';
import { emptyDraft } from './types.js'; // .js: loaded by api/extract.ts, which Vercel runs as ES modules
import { editDistance, normalize } from './match.js';

/** The subset of /api/extract's input the parser needs. `current` is merged; `askedField` is the field she just answered. */
export interface LocalExtractInput {
  utterance: string;
  current?: VisitDraft | null;
  askedField?: AskField | null;
  beneficiaries?: { name: string; husbandName: string }[];
}

// --- number words (Roman + Devanagari), cardinals and ordinals, 1..10 ---
const NUMWORD: Record<string, number> = {
  ek: 1, do: 2, teen: 3, char: 4, chaar: 4, panch: 5, paanch: 5, paach: 5, chh: 6, che: 6, chhe: 6, cheh: 6,
  saat: 7, sat: 7, aath: 8, ath: 8, nau: 9, das: 10, dus: 10,
  pehla: 1, pehle: 1, pehli: 1, pahla: 1, pahli: 1, dusra: 2, doosra: 2, dusre: 2, doosre: 2,
  teesra: 3, tisra: 3, teesre: 3, chautha: 4, chotha: 4, chauthe: 4, paanchva: 5, panchva: 5, panchwa: 5, paanchwan: 5,
  chhatha: 6, chhata: 6, chatha: 6, saatva: 7, saatvan: 7, saatwa: 7, satwan: 7, saatve: 7,
  aathva: 8, aathvan: 8, aathwa: 8, nauva: 9, nauvan: 9, navva: 9, nauwa: 9,
  एक: 1, दो: 2, तीन: 3, चार: 4, पांच: 5, 'पाँच': 5, छह: 6, छे: 6, सात: 7, आठ: 8, नौ: 9, दस: 10,
  पहला: 1, दूसरा: 2, तीसरा: 3, चौथा: 4, 'पाँचवाँ': 5, पांचवा: 5, पांचवाँ: 5, छठा: 6,
  'सातवाँ': 7, सातवां: 7, 'आठवाँ': 8, आठवां: 8, 'नौवाँ': 9, नौवां: 9,
};

const tokenize = (s: string) => s.toLowerCase().replace(/[.,!?।;:'"()]/g, ' ').split(/\s+/).filter(Boolean);

/** A single token as a number: a leading digit ("7", "7th", "7वाँ") or a number word ("saat", "सातवाँ"). */
function tokenNum(t: string): number | null {
  const d = t.match(/^(\d{1,3})/);
  if (d) return Number(d[1]);
  return NUMWORD[t] ?? null;
}

const firstNumber = (tokens: string[]): number | null => {
  for (const t of tokens) { const n = tokenNum(t); if (n !== null) return n; }
  return null;
};

// --- blood pressure: "150 by 100", "150/100", "150 upar 100", "150 बाई 100" ---
const BP = /(\d{2,3})\s*(?:by|\/|\\|upar|oopar|बाई|बटा|over|पर|x|-)\s*(\d{2,3})/i;

// --- haemoglobin: "Hb 9", "Hb 9.5", "hemoglobin 9" ---
const HB = /(?:\bhb\b|h\.?b\.?|h[ae]moglobin|हीमोग्लोबिन|एचबी)\D{0,6}(\d{1,2}(?:\.\d)?)/i;

const MONTH_CTX = /^(?:mahin|mahina|mahine|month|garbh|गर्भ|महीन|महीना|महीने)/;

// --- symptom synonyms (from extractPrompt.ts). Feet-swelling alone is not a danger sign; face/hands is. ---
const SWELLING = /(sujan|soojan|सूजन|सुजन)/i;
const FACE_HANDS = /(chehr|chehar|चेहर|haath|हाथ|munh|मुँह|मुंह)/i;
const FEET = /(pair|paer|पैर|paon|paanv|paanw|pao|पाँव|पांव)/i;
const SYMPTOMS: [Symptom, RegExp][] = [
  ['bleeding', /bleeding|blood loss|रक्तस्राव|(?:khoon|khun|खून)\s*(?:aa|आ|nikal|निकल|beh|बह|ris|रिस)/i],
  ['severe_headache', /(?:sir|sar|सिर|सर)\s*(?:me[in]*\s*)?(?:dard|दर्द)|sirdard|सिरदर्द|headache/i],
  ['blurred_vision', /dhundhla|dhundla|धुंधला|धुँधला|blurred|blur\b|andhera|अंधेरा|aankhon ke aage/i],
  ['fits', /jhatke|jhatka|झटके|झटका|daura|दौरा|convuls|\bfits\b|mirgi|मिर्गी/i],
  ['not_feeding', /(?:doodh|दूध)\s*(?:nahi|नहीं|nai)|feed\s*nahi|not\s*feed|nahi\s*pee|नहीं\s*पी|नहीं पी रहा/i],
  ['fast_breathing', /(?:tez|tej|तेज|तेज़)\s*(?:saans|sans|साँस|सांस)|(?:saans|sans|साँस|सांस)\s*(?:tez|tej|तेज|तेज़)|fast\s*breath/i],
  ['fever', /bukhar|बुखार|fever|taap|ताप/i],
  ['dizziness', /chakkar|चक्कर|dizz|gharni|घबरा/i],
  ['abdominal_pain', /(?:pet|पेट)\s*(?:me[in]*\s*)?(?:dard|दर्द)|abdominal|stomach\s*pain/i],
];

// --- vaccines + medicines ---
const TEEKA = /teeka|teeke|tika|tike|tikaa|vaccin|टीका|टीके|टीक/i;
const VACCINE_PATTERNS: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/penta\s*-?\s*([123])|पेंटा\s*([123])/gi, (m) => `Penta ${m[1] ?? m[2]}`],
  [/\bbcg\b|बीसीजी/gi, () => 'BCG'],
  [/\bopv\b|ओपीवी/gi, () => 'OPV'],
  [/\bipv\b/gi, () => 'IPV'],
  [/\bmr\b|measles|खसरा|एमआर/gi, () => 'MR'],
  [/\brota\b|rotavirus|रोटा/gi, () => 'Rota'],
  [/\bpcv\b/gi, () => 'PCV'],
  [/hep(?:atitis)?\s*-?\s*b|हेप\s*बी/gi, () => 'Hep B'],
  [/\btt\b|टीटी/gi, () => 'TT'],
];
const MEDICINES: [RegExp, string][] = [
  [/\bifa\b|iron\s*folic|आयरन\s*फोलिक|आई\s*एफ\s*ए/i, 'IFA'],
  [/calcium|कैल्शियम|कैलशियम/i, 'calcium'],
  [/folic\s*acid|फोलिक/i, 'folic acid'],
];

const uniq = <T,>(xs: T[]): T[] => [...new Set(xs)];

// "X ke bachche / X ka baccha / X ki beti" (Roman or Devanagari) -> this is a child of X.
const CHILD = /^(.+?)\s+(?:ke|ka|ki|के|का|की)\s+(?:bach+[aei]|bac+h[aei]|bachch[aei]|baby|beti|beta|बच्चे|बच्चा|बच्ची|बेबी|बेटी|बेटा)(?:\s|$)/;

const fuzzyEq = (a: string, b: string) => a === b || editDistance(a, b) <= (Math.min(a.length, b.length) >= 5 ? 2 : 1);
const containsAll = (hay: string[], needle: string[]) => needle.length > 0 && needle.every((w) => hay.some((h) => fuzzyEq(w, h)));

/**
 * The person's name as said (canonicalised against the list where one name is clearly meant), or null.
 * Duplicate same-name people are not resolved here: the client re-runs matchName with the full utterance.
 */
function parseName(utterance: string, people: { name: string; husbandName: string }[]): string | null {
  const lower = utterance.toLowerCase().trim();
  const child = CHILD.exec(lower);
  if (child) {
    const parentWords = normalize(child[1]);
    const parent = people.find((p) => containsAll(parentWords, normalize(p.name)));
    const parentName = parent ? parent.name.trim().split(/\s+/)[0] : child[1].trim();
    return `${parentName} ka baccha`;
  }
  const said = normalize(utterance);
  // A beneficiary whose own name she said.
  const byName = people.find((p) => containsAll(said, normalize(p.name)));
  if (byName) return byName.name;
  // Only the husband's full name ("Ram Prasad wali") -> that beneficiary.
  const byHusband = people.find((p) => containsAll(said, normalize(p.husbandName)));
  if (byHusband) return byHusband.name;
  // Not in the list: a name before "ke ghar / ke yahan", else null (the flow will ask).
  const ghar = lower.match(/^(.*?)\s+(?:ke\s+ghar|ke\s+yaha|ke\s+yahan|ke\s+ghr|के\s+घर|का\s+घर|की\s+घर)/);
  const raw = ghar ? normalize(ghar[1]) : [];
  return raw.length ? raw.map((w) => w[0].toUpperCase() + w.slice(1)).join(' ') : null;
}

function parseVisitType(lower: string, isChild: boolean): VisitType | null {
  if (TEEKA.test(lower)) return 'immunization';
  if (/navjat|navajat|newborn|नवजात|shishu|शिशु/i.test(lower)) return 'newborn';
  if (/prasav|प्रसव|delivery|jacha|jachcha|जचा|pnc|पीएनसी|dai\b/i.test(lower)) return 'PNC';
  if (/mahin|महीन|garbh|गर्भ|pregnan|\banc\b|एएनसी|गर्भवती/i.test(lower)) return 'ANC';
  if (isChild) return 'immunization';
  return null;
}

function parseMonth(tokens: string[]): number | null {
  for (let i = 0; i < tokens.length; i++) {
    if (!MONTH_CTX.test(tokens[i])) continue;
    for (const j of [i - 1, i + 1, i - 2, i + 2]) {
      if (j < 0 || j >= tokens.length) continue;
      const n = tokenNum(tokens[j]);
      if (n !== null && n >= 1 && n <= 12) return n;
    }
  }
  return null;
}

function parseVaccines(utterance: string): string[] {
  const out: string[] = [];
  for (const [re, make] of VACCINE_PATTERNS) {
    for (const m of utterance.matchAll(re)) out.push(make(m));
  }
  return uniq(out);
}

/** The fields the parser found in this one utterance (undefined = not mentioned, so `current` is kept). */
interface Found {
  beneficiary_name?: string | null;
  visit_type?: VisitType;
  pregnancy_month?: number;
  bp_systolic?: number;
  bp_diastolic?: number;
  hb?: number;
  weight_kg?: number;
  symptoms: Symptom[];
  medicines: string[];
  vaccines: string[];
  teeka: boolean;
}

function parse(input: LocalExtractInput): Found {
  const u = input.utterance;
  const lower = u.toLowerCase();
  const tokens = tokenize(u);
  const people = input.beneficiaries ?? [];
  const f: Found = { symptoms: [], medicines: [], vaccines: [], teeka: TEEKA.test(lower) };

  const name = parseName(u, people);
  if (name) f.beneficiary_name = name;

  const vt = parseVisitType(lower, CHILD.test(lower.trim()));
  if (vt) f.visit_type = vt;

  const bp = u.match(BP);
  if (bp) { f.bp_systolic = Number(bp[1]); f.bp_diastolic = Number(bp[2]); }

  const hb = u.match(HB);
  if (hb) f.hb = Number(hb[1]);

  const month = parseMonth(tokens);
  if (month !== null) f.pregnancy_month = month;

  const wt = u.match(/(\d{1,3}(?:\.\d)?)\s*(?:kg|kilo|किलो|किग्रा)/i);
  if (wt) f.weight_kg = Number(wt[1]);

  if (SWELLING.test(u)) {
    if (FACE_HANDS.test(u)) f.symptoms.push('swelling_face_hands');
    if (FEET.test(u)) f.symptoms.push('swelling_feet');
  }
  for (const [code, re] of SYMPTOMS) if (re.test(u)) f.symptoms.push(code);
  f.symptoms = uniq(f.symptoms);

  f.vaccines = parseVaccines(u);
  if (f.vaccines.length && f.visit_type === undefined) f.visit_type = 'immunization'; // a named vaccine means a vaccine visit
  for (const [re, name2] of MEDICINES) if (re.test(u)) f.medicines.push(name2);
  f.medicines = uniq(f.medicines);

  // A bare answer to a specific question: fill that field from the first number / value said.
  switch (input.askedField) {
    case 'hb': if (f.hb === undefined) { const n = firstNumber(tokens); if (n !== null) f.hb = n; } break;
    case 'pregnancy_month': if (f.pregnancy_month === undefined) { const n = firstNumber(tokens); if (n !== null) f.pregnancy_month = n; } break;
    case 'beneficiary_name': if (f.beneficiary_name == null && tokens.length) { const nm = parseName(u, people) ?? normalize(u).map((w) => w[0]?.toUpperCase() + w.slice(1)).join(' '); if (nm) f.beneficiary_name = nm; } break;
    default: break;
  }
  return f;
}

// required fields per visit type (mirrors flow.ts REQUIRED; kept here so the server needs no flow import)
const REQUIRED_SCALARS: Record<VisitType, string[]> = {
  ANC: ['pregnancy_month', 'bp_systolic', 'bp_diastolic', 'hb'],
  PNC: ['bp_systolic', 'bp_diastolic'],
  newborn: [], immunization: [], other: [],
};

function computeMissing(d: VisitDraft): string[] {
  const miss: string[] = [];
  if (!d.beneficiary_name) miss.push('beneficiary_name');
  if (d.visit_type) for (const f of REQUIRED_SCALARS[d.visit_type]) {
    if ((d as unknown as Record<string, unknown>)[f] === null) miss.push(f);
  }
  if (d.visit_type === 'immunization' && d.vaccines_given.filter((v) => v !== 'unknown').length === 0) miss.push('vaccines_given');
  return miss;
}

/** Parse one utterance into a full VisitDraft, merged over `current`. Same output shape as the AI. */
export function localExtract(input: LocalExtractInput): VisitDraft {
  const base: VisitDraft = input.current ? { ...input.current } : emptyDraft();
  const f = parse(input);
  const out: VisitDraft = { ...base };

  if (f.beneficiary_name !== undefined) out.beneficiary_name = f.beneficiary_name;
  if (f.visit_type !== undefined) out.visit_type = f.visit_type;
  if (f.pregnancy_month !== undefined) out.pregnancy_month = f.pregnancy_month;
  if (f.bp_systolic !== undefined) out.bp_systolic = f.bp_systolic;
  if (f.bp_diastolic !== undefined) out.bp_diastolic = f.bp_diastolic;
  if (f.hb !== undefined) out.hb = f.hb;
  if (f.weight_kg !== undefined) out.weight_kg = f.weight_kg;

  out.symptoms = uniq([...base.symptoms, ...f.symptoms]);
  out.medicines = uniq([...base.medicines, ...f.medicines]);

  const namedVaccines = uniq([...base.vaccines_given.filter((v) => v !== 'unknown'), ...f.vaccines]);
  if (namedVaccines.length) out.vaccines_given = namedVaccines;
  else if (f.teeka || out.visit_type === 'immunization') out.vaccines_given = ['unknown'];
  else out.vaccines_given = base.vaccines_given;

  out.missing_fields = computeMissing(out);
  return out;
}
