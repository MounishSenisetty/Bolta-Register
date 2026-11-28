# Voice Assistant (hands-free conversation)

Route: `/assistant` — Dashboard → **🎙️ बोलकर विज़िट दर्ज करें / Record a visit by voice**, or **New Visit → 🎙️ Fill by conversation**.

The worker presses **one** button and then just talks. The assistant speaks a question, listens, understands, fills the form live,
and moves on — it can also **register a person who is not in the register**, all inside the same conversation. The worker never has to look at the form.

## A typical conversation (Hindi)
```
🤖 नमस्ते। किसकी विज़िट दर्ज करनी है? कृपया उनका नाम बताइए।
🧑 अनीता वर्मा
🤖 Anita Verma नाम से कोई दर्ज नहीं मिली। क्या मैं इन्हें नया दर्ज कर लूँ?
🧑 हाँ
🤖 उनकी उम्र कितनी है?  🧑 सत्ताईस साल      (husband? village? pregnant? … each asked once)
🤖 मैं ये दर्ज करने जा रही हूँ। नाम Anita Verma, उम्र 27, पति Suresh Verma, गाँव Rampur, गर्भवती। क्या यह सही है?   🧑 हाँ सही है
🤖 अब Anita Verma की विज़िट के बारे में बताइए …
🧑 सातवां महीना है, बीपी एक सौ पचास बाय सौ है, पैरों में सूजन है
🤖 हीमोग्लोबिन जाँचा गया? …   🧑 नौ        🤖 आयरन की गोली? 🧑 हाँ
🤖 (reads the whole record + danger warning) … क्या मैं इसे पुष्टि करके सेव कर दूँ?   🧑 हाँ
🤖 विज़िट सेव हो गई। ध्यान दें, खतरे का संकेत दर्ज हुआ है। ए.एन.एम. को अलर्ट दिखेगा।
```
(That is the transcript of an actual scripted run — see *Testing*.) Same-name people are disambiguated aloud ("first or second, or say the village").
Say **छोड़ो / skip** if you don't know, **दोबारा / repeat** to hear a question again, **बंद करो / stop** to end. There is also a small text box to type an answer.

## How it works
| Piece | File | Role |
|---|---|---|
| Hands-free listening | `frontend/src/assistant/voiceIO.js` | Microphone stays open; a voice-activity detector ends each turn after ~1.4 s of silence; the clip goes to `/voice/transcribe` (Deepgram). Half-duplex: the mic is not recorded while the assistant speaks |
| Speaking | same | `/voice/speak` (Hindi: Gemini TTS verified by read-back; English: Deepgram). Fixed questions are **cached server-side** (`X-TTS-Cache`) and pre-generated at start, so they play instantly after the first time |
| Conversation logic | `frontend/src/assistant/engine.js` | Plain async code, deterministic: decides what to ask next from the backend's own `missing` analysis; handles repeat/skip/stop/unclear |
| Fixed questions | `frontend/src/assistant/prompts.js` | Human-written Hindi/English wording (no AI writes the questions) |
| Understanding | `POST /assistant/visit-draft`, `POST /beneficiaries/extract`, `POST /assistant/intent` | Gemini extracts values / classifies replies. Obvious yes/no/skip/stop words are recognised locally without Gemini |
| Saving | normal endpoints | Registration via `POST /beneficiaries`; visit via `POST /visits/extract` then `POST /visits/{id}/confirm` |

## Safety rules (unchanged, still enforced)
* **Nothing is saved without a spoken "yes"** after the assistant reads the details back (registration and visit).
* Gemini only *understands* speech. Danger signs come from the deterministic risk engine; clinical wording is fixed text.
* Missing ≠ normal: skipped fields stay "not recorded". A "no" to the symptom question only marks **the symptoms that were listed in that question** as absent.
* Implausible values (e.g. BP 510) are read out and need a spoken "yes, that is correct"; if the worker says no, the visit is **not** saved and the review screen opens.
* Alerts stay *provisional* until the visit is confirmed; a visit the worker declines to save never produces a confirmed alert.
* A possible duplicate person is read out and the worker decides ("same person" / "different person").
* If a voice service fails the question stays on screen and the error is shown; nothing is faked.

## Decision to be aware of: question count
The original spec limited AI *clarification* follow-ups to two per visit. A guided conversation necessarily asks for each required field
(month, BP, hemoglobin, IFA, symptoms…), so the assistant asks **each missing field once** (the worker may skip any). The two-question limit is still
enforced in the typed flow (`POST /visits/{id}/clarify`). If you want the same cap here, it is a one-line change in `nextQuestion()` (`engine.js`).

## Limits / requirements
* **Gemini quota:** a conversation makes roughly 1–2 Gemini text calls per turn plus Hindi speech generation the first time each question is spoken.
  The **free tier (15 requests/min, ~10 TTS/day)** is not enough; use a paid Gemini plan. At human pace the per-minute limit is usually fine.
* Needs HTTPS or `localhost` for the microphone, and a browser with `MediaRecorder` (Chrome/Edge/Firefox/Android Chrome; iOS Safari is untested).
* Registers **women** by voice only; children are registered with the form (the assistant says so). Visits for a child can be recorded by naming the child.
* Latency per turn: ≈1–2 s transcription + ≈1–3 s understanding + speech; the first Hindi question after a cold start takes longer (≈6–10 s) until cached.
* Noisy rooms / several speakers can trip the silence detector; the text box is the fallback.

## Testing
`node frontend/scripts/simulate-assistant.mjs` runs the **real engine against the real backend** (Gemini + PostgreSQL) with scripted worker answers
instead of a microphone/speaker (the answers are test input; every other part is real). Scenarios: (A) unregistered woman registered and visited in one conversation,
(B) two people with the same name + implausible BP + the worker declines to save, (C) "stop". Pace is slowed (`SIM_DELAY_MS`, default 8 s) to respect the free-tier rate limit.
**Not yet tested:** the actual microphone/speaker path in a browser (silence detection, echo, autoplay).
