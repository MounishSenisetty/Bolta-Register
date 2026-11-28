# Voice (speech-to-text and text-to-speech)

Goal: an ASHA worker can **speak** a visit and the register fills itself, without typing. Voice is an *input method*;
everything after the transcript (Gemini extraction, validation, risk engine, review, confirmation) is unchanged.

```
🎤 browser MediaRecorder ──audio──► POST /voice/transcribe ──► Deepgram Nova-3 (language=multi)
        ▲                                                         │
        │            editable transcript + "check what was heard" ◄┘
        │                       │  (worker corrects names/numbers)
        │                       ▼
        │              POST /visits/extract {input_method:"voice"} ──► Gemini ──► review ──► confirm
        │
🔊 POST /voice/speak {language} ◄── fixed Hindi/English templates + risk-rule wording
        hi ─► Gemini TTS ─► audio ─► Deepgram STT read-back check vs the text ─► play (or refuse)
        en ─► Deepgram Aura-2 ─► MP3
```

## Design decisions
* **Backend proxy only.** The Deepgram key is read from `DEEPGRAM_API_KEY` (legacy `Deepgram_api` also accepted) and never reaches the browser.
* **Transcript review is mandatory.** Speech recognition can mishear names and numbers (in testing, "Sunita Devi" was heard as "Sunita Debbie"). The transcript lands in an editable box, a notice asks the worker to check it, and a low-confidence (< 0.85) warning appears. Nothing is extracted or saved automatically.
* **Multilingual STT.** `nova-3` with `language=multi` handles Hindi/English code-switching (Hinglish). Gemini then normalizes Hindi number words and medical terms.
* **No fakes, no fallbacks.** Missing key → `503 deepgram_not_configured`; Deepgram failure → `502 deepgram_error`; silence/too short → `422 no_speech_detected`; non-audio → `415`; > 10 MB → `413`. The UI shows these messages. There is no browser-speech fallback and no canned transcript.
* **Honest UI.** Mic/speaker buttons render only if the server reports Deepgram configured **and** the browser can record (HTTPS or localhost). Otherwise a one-line explanation replaces them.
* **Audit.** Visits and clarification answers record `input_method` (`text` / `voice`) in the audit trail. Audio itself is **not stored**.

## Hindi read-aloud
Deepgram has **no Hindi voice** (none of its 103 TTS models list Hindi), so Hindi speech uses **Gemini TTS** (`GEMINI_TTS_MODEL`, this project uses `gemini-3.8-flash-lite-tts`, voice `Kore`) through the backend, with the same Gemini key. English speech stays on Deepgram.

* **What is read:** only text the app wrote itself — fixed templates (`frontend/src/readout.js`) and the deterministic risk-engine wording (`label_hi`, `guidance_hi`). Gemini TTS never writes, translates or judges content.
* **Read-back verification (safety):** every Hindi clip is transcribed by Deepgram on the server and compared with the intended text (Devanagari similarity ≥ 0.6, one retry). A mismatch means the audio is **not played** (`502 tts_unverified`) and the user is told to read the screen. This exists because generative speech models can occasionally ignore or alter the text. Typical measured similarity: 0.90–0.91.
* **Cost/quota:** Gemini's *free tier* allows only ~10 TTS requests per day per model (hit during testing → `429`). Use a paid Gemini plan for real use. Each Hindi read-aloud costs 1–2 TTS calls plus 1–2 STT calls and takes ~5–10 s.
* **Windows/curl caution:** when testing with curl on Windows, send Hindi via a UTF-8 file (`--data-binary @file.json`); pasting Devanagari on the command line gets garbled and the model then speaks nonsense.
* Transcription happens **after** you stop recording (max 120 s per clip, 10 MB), not live.
* Accuracy for rural dialects, noise, and Hindi numerals is unproven here; test with real ASHA speech and consider Deepgram keyterm prompting later.
* Phones using the app over plain `http://<ip>` cannot use the microphone (browser security rule). Use HTTPS (the Vercel deployment) or `localhost`.

## Privacy
Recordings are forwarded to Deepgram for processing, and text to be read aloud in Hindi is sent to Google (Gemini). They are not stored by Bolta Register, but they leave your server.
Review Deepgram's data-handling terms and get appropriate consent before real patient conversations.

## Configuration
| Variable | Default | Meaning |
|---|---|---|
| `DEEPGRAM_API_KEY` | – | Required for voice; required at startup when `APP_ENV=production` |
| `DEEPGRAM_STT_MODEL` | `nova-3` | Speech-to-text model |
| `DEEPGRAM_STT_LANGUAGE` | `multi` | `multi` (code-switching), or e.g. `hi`, `en` |
| `DEEPGRAM_TTS_MODEL` | `aura-2-thalia-en` | English read-aloud voice |
| `GEMINI_TTS_MODEL` | `gemini-3.8-flash-tts` in code; `.env` sets `gemini-3.8-flash-lite-tts` | Hindi read-aloud model |
| `GEMINI_TTS_VOICE` | `Kore` | Hindi voice |

## Tested (executed)
`docker compose exec backend python tests/smoke_api.py` → Part C: TTS returns audio; that audio is transcribed back by STT
(transcript contained "blood pressure" and "swelling"); the transcript is extracted by Gemini with `input_method=voice`;
audit records it; non-audio / too-short / corrupt uploads are rejected. **Not yet tested:** live microphone recording in a
browser with real Hindi speech.
