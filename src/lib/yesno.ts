export type YesNo =
  | { kind: 'yes' }
  | { kind: 'no' }
  | { kind: 'correction'; text: string } // "nahi, BP 140 by 90": no + new information
  | { kind: 'unknown' };

const YES = ['haan', 'ha', 'haa', 'han', 'sahi', 'theek', 'thik', 'ok', 'okay', 'yes', 'हाँ', 'हां', 'सही', 'ठीक',
  'ji', 'जी', 'हा', 'ओके', 'यस']; // the hi-IN phone mic writes "ok" / "yes" in Devanagari
const NO = ['nahi', 'nahin', 'nai', 'galat', 'no', 'badlo', 'नहीं', 'नही', 'गलत', 'ग़लत', 'बदलो'];
const FILLER = ['ji', 'jee', 'hai', 'he', 'ye', 'yeh', 'जी', 'है', 'ये', 'यह'];

export function parseYesNo(text: string): YesNo {
  const words = text.toLowerCase().replace(/[.,!?।;:'"()/-]/g, ' ').split(/\s+/).filter(Boolean);
  if (words.some((w) => NO.includes(w))) {
    const rest = words.filter((w) => !NO.includes(w) && !YES.includes(w) && !FILLER.includes(w)); // "theek nahi hai" = no
    return rest.length ? { kind: 'correction', text: text.trim() } : { kind: 'no' };
  }
  if (words.some((w) => YES.includes(w))) return { kind: 'yes' };
  return { kind: 'unknown' };
}
