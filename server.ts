// Production server for the Docker image (`npm start`). Vite is a build tool, not a runtime server, so this
// tiny Node server serves the built client from dist/ and runs the api/*.ts functions (the same Web
// Request -> Response handlers Vercel runs). It is bundled by `vite build --ssr` into dist-server/server.js.
//
// It reads no API keys: api/extract.ts falls back to the built-in parser (basic mode) when GEMINI_API_KEY is
// unset, so the container starts and the core flow works with one command and no .env file.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, normalize } from 'node:path';
import { POST as extract } from './api/extract';
import { POST as tts } from './api/tts';

const PORT = Number(process.env.PORT) || 3000;
const DIST = join(process.cwd(), 'dist');
type ApiName = 'extract' | 'tts';
const API: Record<ApiName, (r: Request) => Promise<Response>> = { extract, tts };
const isApi = (n: string): n is ApiName => n === 'extract' || n === 'tts';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain',
};
const ext = (p: string) => p.slice(p.lastIndexOf('.'));

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');

  // API routes: run the Vercel function (Web Request -> Response).
  const m = url.pathname.match(/^\/api\/([\w-]+)$/);
  if (m) {
    if (!isApi(m[1])) { res.statusCode = 404; return res.end(); }
    if (req.method !== 'POST') { res.statusCode = 405; return res.end(); }
    const handler = API[m[1]];
    try {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      const body = chunks.length ? Buffer.concat(chunks) : undefined;
      const out = await handler(new Request(url.href, { method: 'POST', headers: req.headers as Record<string, string>, body }));
      res.statusCode = out.status;
      out.headers.forEach((v, k) => res.setHeader(k, v));
      return res.end(Buffer.from(await out.arrayBuffer()));
    } catch {
      res.statusCode = 500;
      return res.end();
    }
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') { res.statusCode = 405; return res.end(); }

  // Static files from dist/, with SPA fallback to index.html (the app uses client-side routing).
  const rel = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, '');
  const asset = rel === '/' || rel === '' ? null : join(DIST, rel);
  try {
    if (asset && asset.startsWith(DIST)) {
      const file = await readFile(asset);
      res.setHeader('Content-Type', MIME[ext(asset)] ?? 'application/octet-stream');
      if (rel.startsWith('/assets/')) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      return res.end(req.method === 'HEAD' ? undefined : file);
    }
  } catch { /* not a real file: fall through to the SPA shell */ }

  const html = await readFile(join(DIST, 'index.html'));
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.end(req.method === 'HEAD' ? undefined : html);
});

server.listen(PORT, '0.0.0.0', () => console.log(`Bolta Register on http://localhost:${PORT}`));
