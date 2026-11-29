// POST /api/extract (Vercel function, Web Request -> Response). The Gemini key never leaves the server.
// The AI only extracts; risk is decided by checkDanger() in code.
// Basic mode: with no GEMINI_API_KEY (or if Gemini fails), the built-in rule-based parser is used instead,
// and the response carries `X-Extract-Mode: basic`, so the core flow works with no key. Do not log utterances
// or health data here.
import { GoogleGenAI } from '@google/genai';
import { visitDraftJsonSchema, visitDraftSchema } from '../src/lib/schema.js'; // .js: Vercel runs these as ES modules
import { EXTRACT_PROMPT } from '../src/lib/extractPrompt.js';
import { localExtract } from '../src/lib/localExtract.js';
import type { AskField, ExtractMode } from '../src/lib/types.js';

export const config = { maxDuration: 30 };

const SCHEMA = visitDraftJsonSchema();
const ASK_FIELDS = ['beneficiary_name', 'pregnancy_month', 'bp', 'hb', 'vaccines_given'];
const json = (status: number, body: unknown, mode?: ExtractMode) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...(mode ? { 'X-Extract-Mode': mode } : {}) } });

export async function POST(request: Request): Promise<Response> {
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return json(400, { error: 'bad_request' }); }
  const utterance = typeof body.utterance === 'string' ? body.utterance.trim() : '';
  if (!utterance || utterance.length > 2000) return json(400, { error: 'bad_request' });
  const current = body.current === undefined ? undefined : visitDraftSchema.safeParse(body.current);
  if (current && !current.success) return json(400, { error: 'bad_request' });
  const askedField = typeof body.askedField === 'string' && ASK_FIELDS.includes(body.askedField) ? (body.askedField as AskField) : undefined;
  const people = Array.isArray(body.beneficiaries) ? body.beneficiaries.slice(0, 200) : [];
  const beneficiaries = people.map((b: { name?: unknown; husbandName?: unknown }) => ({ name: String(b?.name ?? ''), husbandName: String(b?.husbandName ?? '') }));

  // No key, or Gemini unavailable/unusable -> the built-in parser. Never drops the visit.
  const basic = () => json(200, localExtract({ utterance, current: current?.data, askedField, beneficiaries }), 'basic');

  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL;
  if (!apiKey || !model) return basic();

  const input = {
    utterance,
    question: typeof body.question === 'string' ? body.question.slice(0, 300) : undefined,
    askedField,
    current: current?.data,
    beneficiaries,
  };

  const ai = new GoogleGenAI({ apiKey });
  for (let attempt = 0; attempt < 2; attempt++) { // invalid JSON -> retry once
    let text: string | undefined;
    try {
      const res = await ai.models.generateContent({
        model,
        contents: JSON.stringify(input),
        config: { systemInstruction: EXTRACT_PROMPT, responseMimeType: 'application/json', responseJsonSchema: SCHEMA, temperature: 0 },
      });
      text = res.text;
    } catch (e) {
      console.error('gemini request failed:', (e as { status?: number }).status ?? (e as Error).name);
      return basic(); // fall back to the built-in parser so the demo keeps working
    }
    try {
      const parsed = visitDraftSchema.safeParse(JSON.parse(text ?? ''));
      if (parsed.success) return json(200, parsed.data, 'ai');
    } catch { /* not JSON: retry */ }
  }
  return basic(); // AI output was unusable twice: use the built-in parser rather than failing
}
