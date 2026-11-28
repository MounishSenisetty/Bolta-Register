// Browser -> /api/extract. The Gemini key lives only on the server.
import type { Beneficiary, ExtractRequest, VisitDraft } from './lib/types';

/** retry = the AI answer was unusable, ask her to say it again; otherwise offline/unavailable -> queue it. */
export class ExtractError extends Error {
  constructor(public retry: boolean) { super(retry ? 'unclear' : 'unavailable'); }
}

export const lite = (bs: Beneficiary[]) => bs.map(({ id, name, husbandName }) => ({ id, name, husbandName }));

export async function extractVisit(req: ExtractRequest): Promise<VisitDraft> {
  if (!navigator.onLine) throw new ExtractError(false);
  let r: Response;
  try {
    r = await fetch('/api/extract', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(req) });
  } catch {
    throw new ExtractError(false);
  }
  if (r.status === 502 || r.status === 400) throw new ExtractError(true);
  if (!r.ok) throw new ExtractError(false);
  return r.json();
}
