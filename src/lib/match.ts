import type { Beneficiary } from './types';

export type MatchResult = { kind: 'one'; id: string } | { kind: 'many'; ids: string[] } | { kind: 'none' };

const STRIP = new Set([
  'devi', 'ji', 'kumari', 'ke', 'ghar', 'ki', 'gayi', 'gai', 'wali', 'wale', 'wala', 'vali', 'vale',
  'देवी', 'जी', 'कुमारी', 'के', 'घर', 'की', 'गई', 'गईं', 'वाली', 'वाले', 'वाला',
]);
// "X ke bachche / X ka baby / X ki beti" (Roman or Devanagari) -> the child of X
const CHILD = /^(.+?)\s+(?:ke|ka|ki|के|का|की)\s+(?:bach+[aei]|bac+h[aei]|bachch[aei]|baby|beti|beta|बच्चे|बच्चा|बच्ची|बेबी|बेटी|बेटा)(?:\s|$)/;

export const normalize = (s: string) =>
  s.toLowerCase().replace(/[.,!?।;:'"()-]/g, ' ').split(/\s+/).filter((w) => w && !STRIP.has(w));

export function editDistance(a: string, b: string): number {
  const d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return d[b.length];
}

// ponytail: distance 2 only for words of 5+ letters (Sunita = Suneeta); short words allow 1, else "Ram" = "Lal".
const close = (a: string, b: string) => a === b || editDistance(a, b) <= (Math.min(a.length, b.length) >= 5 ? 2 : 1);

/** Every said word matches some word of the Roman or Devanagari name. */
const fits = (said: string[], names: string[], fuzzy: boolean) => {
  const words = names.flatMap(normalize);
  return said.length > 0 && said.every((w) => words.some((n) => (fuzzy ? close(w, n) : w === n)));
};

/** Exact matches win; spelling-tolerant matches only when nothing matches exactly. */
function find(said: string[], pool: Beneficiary[]): Beneficiary[] {
  const exact = pool.filter((b) => fits(said, [b.name, b.nameHi], false));
  return exact.length ? exact : pool.filter((b) => fits(said, [b.name, b.nameHi], true));
}

/**
 * Of several same-name candidates, the one whose husband's full name (Roman or Devanagari) she already said,
 * e.g. "Mohan Lal wali Sunita". Exact words first, then small spelling differences. null if none or several.
 */
export function husbandSaid(utterance: string, candidates: Beneficiary[]): string | null {
  const words = normalize(utterance);
  const said = (c: Beneficiary, fuzzy: boolean) => [c.husbandName, c.husbandNameHi].some((n) => {
    const h = normalize(n);
    return h.length > 0 && h.every((w) => words.some((x) => (fuzzy ? close(w, x) : w === x)));
  });
  for (const fuzzy of [false, true]) {
    const hits = candidates.filter((c) => said(c, fuzzy));
    if (hits.length) return hits.length === 1 ? hits[0].id : null;
  }
  return null;
}

/** `utterance` (optional): her full words, used to pick between same-name people without asking. */
export function matchName(said: string, list: Beneficiary[], utterance?: string): MatchResult {
  const child = CHILD.exec(said.toLowerCase().trim());
  const adults = list.filter((b) => b.kind !== 'child');
  let found: Beneficiary[];
  if (child) {
    const parents = new Set(find(normalize(child[1]), adults).map((p) => p.id));
    found = list.filter((b) => b.kind === 'child' && b.parentId && parents.has(b.parentId));
  } else {
    found = find(normalize(said), adults);
  }
  if (found.length === 1) return { kind: 'one', id: found[0].id };
  const picked = found.length > 1 && utterance ? husbandSaid(utterance, found) : null;
  if (picked) return { kind: 'one', id: picked };
  return found.length ? { kind: 'many', ids: found.map((b) => b.id) } : { kind: 'none' };
}

/** "Ram Prasad wali" -> the candidate whose husband's name fits best; null if unclear. */
export function matchHusband(reply: string, candidates: Beneficiary[]): string | null {
  const said = normalize(reply);
  const scored = candidates.map((c) => {
    const words = [c.husbandName, c.husbandNameHi].flatMap(normalize);
    // The phone mic sometimes joins names: "रामप्रसाद" = "राम प्रसाद" counts as both words.
    const joined = [c.husbandName, c.husbandNameHi].map((n) => normalize(n).join(''));
    const score = said.reduce((n, w) => n + (joined.includes(w) && words.length > 1 ? words.length / 2 : words.some((x) => close(w, x)) ? 1 : 0), 0);
    return { id: c.id, score };
  }).sort((a, b) => b.score - a.score);
  if (!scored.length || scored[0].score === 0) return null;
  return scored.length > 1 && scored[1].score === scored[0].score ? null : scored[0].id;
}
