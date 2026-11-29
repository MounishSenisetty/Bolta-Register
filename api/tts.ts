// POST /api/tts { text } -> audio/wav. Optional: active only when SARVAM_API_KEY is set (otherwise 501 and the
// browser falls back to speechSynthesis). Request format from docs.sarvam.ai/api-reference-docs/text-to-speech/convert.
export async function POST(request: Request): Promise<Response> {
  const key = process.env.SARVAM_API_KEY;
  if (!key) return new Response(null, { status: 501 });
  const body = await request.json().catch(() => ({}));
  const text = typeof body?.text === 'string' ? body.text.trim() : '';
  const language = body?.lang === 'en-IN' ? 'en-IN' : 'hi-IN'; // English when the app is set to English
  if (!text || text.length > 2500) return new Response(null, { status: 400 });

  const r = await fetch('https://api.sarvam.ai/text-to-speech', {
    method: 'POST',
    headers: { 'api-subscription-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text,
      language_code: language,
      model: process.env.SARVAM_MODEL || 'bulbul:v3',
      speaker: process.env.SARVAM_SPEAKER || 'priya', // must belong to the chosen model
      pace: 0.9,
    }),
  }).catch(() => null);
  if (!r?.ok) {
    console.error('sarvam tts failed:', r?.status ?? 'network');
    return new Response(null, { status: 502 });
  }
  const data = (await r.json()) as { audios?: string[] };
  const audio = Buffer.from((data.audios ?? []).join(''), 'base64');
  return new Response(new Uint8Array(audio), { headers: { 'Content-Type': 'audio/wav', 'Cache-Control': 'no-store' } });
}
