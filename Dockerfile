# One command, no keys, no .env file: `docker compose up --build` builds the app and starts it on :3000.
# This is a Vite + React app (not Next.js), so the build produces static files in dist/ plus a small
# Node server (dist-server/server.js) that serves them and runs the api/* functions.
#
# Node 22 on glibc (not node:20-alpine):
#  - the app's deps declare engines node >=22 (@google/genai, vitest), and the server imports @google/genai;
#  - typescript 7 ships a native (Go) compiler whose prebuilt binaries are glibc-only, so `tsc` needs glibc.
FROM node:22
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .

# NEXT_PUBLIC_DEMO=1 shows the "demo sentence" button. No API keys are needed to build or start:
# with GEMINI_API_KEY unset, /api/extract uses the built-in parser (basic mode).
ENV NEXT_PUBLIC_DEMO=1
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

EXPOSE 3000
CMD ["npm", "start"]
