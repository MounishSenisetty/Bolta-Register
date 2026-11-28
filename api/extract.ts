// POST /api/extract (Vercel function, Web Request -> Response). The Gemini key never leaves the server.
// The AI only extracts; risk is decided by checkDanger() in code.
// Do not log utterances or health data here.
import { GoogleGenAI } from '@google/genai';
import { visitDraftJsonSchema, visitDraftSchema } from '../src/lib/schema.js'; // .js: Vercel runs these as ES modules
import { EXTRACT_PROMPT } from '../src/lib/extractPrompt.js';

export const config = { maxDuration: 30 };

const SCHEMA = visitDraftJsonSchema();
const json = (status: number, body: unknown) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export async function POST(request: Request): Promise<Response> {
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL;
  if (!apiKey || !model) return json(503, { error: 'not_configured' });

  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return json(400, { error: 'bad_request' }); }
  const utterance = typeof body.utterance === 'string' ? body.utterance.trim() : '';
  if (!utterance || utterance.length > 2000) return json(400, { error: 'bad_request' });
  const current = body.current === undefined ? undefined : visitDraftSchema.safeParse(body.current);
  if (current && !current.success) return json(400, { error: 'bad_request' });
  const people = Array.isArray(body.beneficiaries) ? body.beneficiaries.slice(0, 200) : [];

  const input = {
    utterance,
    question: typeof body.question === 'string' ? body.question.slice(0, 300) : undefined,
    current: current?.data,
    beneficiaries: people.map((b: { name?: unknown; husbandName?: unknown }) => ({ name: String(b?.name ?? ''), husbandName: String(b?.husbandName ?? '') })),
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
      return json(503, { error: 'ai_unavailable' }); // client queues it and retries when back
    }
    try {
      const parsed = visitDraftSchema.safeParse(JSON.parse(text ?? ''));
      if (parsed.success) return json(200, parsed.data);
    } catch { /* not JSON: retry */ }
  }
  return json(502, { error: 'invalid_ai_output' }); // client asks her to say it again
}
