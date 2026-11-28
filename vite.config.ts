import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

// Dev only: serve api/*.ts (Vercel functions, Web Request -> Response) from the Vite server,
// so `npm run dev` works without the Vercel CLI. On Vercel the same files run as functions.
function devApi(): Plugin {
  return {
    name: 'dev-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const m = req.url?.match(/^\/api\/([\w-]+)/)
        if (!m) return next()
        try {
          const mod = await server.ssrLoadModule(`/api/${m[1]}.ts`)
          const handler = mod[req.method ?? 'GET']
          if (!handler) { res.statusCode = 405; return res.end() }
          const chunks: Buffer[] = []
          for await (const c of req) chunks.push(c as Buffer)
          const body = chunks.length ? Buffer.concat(chunks) : undefined
          const out: Response = await handler(new Request('http://localhost' + req.url, {
            method: req.method, headers: req.headers as Record<string, string>, body,
          }))
          res.statusCode = out.status
          out.headers.forEach((v, k) => res.setHeader(k, v))
          res.end(Buffer.from(await out.arrayBuffer()))
        } catch (e) {
          next(e)
        }
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  // Server-side keys (GEMINI_API_KEY, ...) for the dev api; never exposed to the client bundle.
  Object.assign(process.env, loadEnv(mode, process.cwd(), ''))
  return {
    plugins: [react(), devApi()],
    envPrefix: ['VITE_', 'NEXT_PUBLIC_'], // keeps the spec's NEXT_PUBLIC_DEMO name working in Vite
    server: { port: 3000 },
  }
})
