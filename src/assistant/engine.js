// The conversation engine for the hands-free voice assistant.
//
// It is plain async code with all input/output injected through `io`, so the same engine runs in the browser
// (real microphone + speaker) and in a Node script that feeds scripted answers to the REAL backend.
//
// io = { lang, api, say(text), hear() -> string|null, update(patch), stopped() -> bool, navigate(path) }
//
// Division of labour (safety):
//   * THIS file decides what to ask next, from fixed prompts and from the backend's own `missing` analysis.
//   * Gemini (through the backend) only understands what the worker said.
//   * Clinical danger signs come from the deterministic risk engine on the server; nothing is saved without a spoken "yes".
import { visitReadout } from '../readout.js'
import { makePrompts } from './prompts.js'

export const STOP = Symbol('stop')
export const GIVEUP = Symbol('giveup')

/* ------------------------------------------------------------------ understanding replies (no AI for obvious words) */
const clean = (s) => (s || '').toLowerCase().replace(/[.,!?।॥'"“”‘’-]/g, ' ').replace(/\s+/g, ' ').trim()
const hasAny = (t, list) => list.some((w) => (' ' + t + ' ').includes(' ' + w + ' '))
const YES = ['हाँ', 'हां', 'जी', 'जी हाँ', 'जी हां', 'ठीक', 'ठीक है', 'सही', 'सही है', 'बिल्कुल', 'हाँ जी', 'हां जी', 'कर दो', 'कर दीजिए',
  'yes', 'yeah', 'yep', 'haan', 'han', 'ha', 'correct', 'right', 'ok', 'okay', 'sure', 'kar do']
const NO = ['नहीं', 'नही', 'नहीं जी', 'गलत', 'ग़लत', 'no', 'nahi', 'nahin', 'nope', 'na', 'wrong']
const SKIP = ['पता नहीं', 'नहीं पता', 'मालूम नहीं', 'छोड़ो', 'छोड़ दो', 'छोड़ दीजिए', 'स्किप', 'skip', 'pata nahi', 'nahi pata', 'dont know',
  'don t know', 'no idea', 'not measured', 'नहीं लिया', 'नहीं किया', 'नहीं जाँचा', 'नहीं जांचा', 'nahi liya', 'nahi kiya']
const STOPW = ['बंद करो', 'बंद कीजिए', 'बंद', 'रुको', 'रुकिए', 'stop', 'exit', 'quit', 'cancel']
const REPEAT = ['दोबारा', 'फिर से', 'फिर से बोलो', 'दोहराओ', 'दोहराइए', 'repeat', 'again', 'say again', 'क्या कहा', 'what']

function localIntent(text, kind) {
  const t = clean(text)
  const words = t ? t.split(' ').length : 0
  if (words <= 3 && hasAny(t, STOPW)) return 'stop'
  if (words <= 3 && hasAny(t, REPEAT)) return 'repeat'
  if (hasAny(t, SKIP)) return 'skip'
  if (kind === 'yesno') {
    if (hasAny(t, NO)) return 'no'
    if (hasAny(t, YES)) return 'yes'
    return null // let Gemini decide
  }
  if (kind === 'open') {
    if (words <= 2) { if (hasAny(t, NO)) return 'no'; if (hasAny(t, YES)) return 'yes' }
    return 'answer'
  }
  if (words <= 2 && hasAny(t, NO)) return 'skip' // "no" to "what was the Hb?" means it was not done
  return 'answer'
}

const ORDINALS = [
  ['पहली', 'पहला', 'पहले', 'first', 'one', '1', 'एक'],
  ['दूसरी', 'दूसरा', 'दूसरे', 'second', 'two', '2', 'दो'],
  ['तीसरी', 'तीसरा', 'third', 'three', '3', 'तीन'],
  ['चौथी', 'चौथा', 'fourth', 'four', '4', 'चार'],
]
const ordinal = (t) => { for (let i = 0; i < ORDINALS.length; i += 1) if (hasAny(t, ORDINALS[i])) return i; return null }

/* ------------------------------------------------------------------ helpers */
const check = (io) => { if (io.stopped()) throw STOP }
const eq = (a, b) => !!a && !!b && clean(a) === clean(b)
const overlap = (a, b) => { const x = new Set(clean(a).split(' ')); return clean(b).split(' ').some((w) => w.length > 2 && x.has(w)) }
const merge = (a, b) => { const out = { ...a }; Object.entries(b || {}).forEach(([k, v]) => { if (v !== null && v !== undefined && v !== '') out[k] = v }); return out }

/** Say a question and listen for the answer. Handles silence, "repeat", "stop" and unclear replies. */
async function ask(io, P, prompt, kind = 'value') {
  let repeats = 0
  let misses = 0
  for (;;) {
    check(io)
    await io.say(prompt)
    check(io)
    const text = await io.hear()
    check(io)
    if (!text) {
      if (++misses > 2) return { intent: 'none', text: null }
      await io.say(P.didntHear)
      continue
    }
    let intent = localIntent(text, kind)
    if (!intent) {
      try { intent = (await io.api.intent(text, kind === 'yesno' ? 'yes_no' : 'value', prompt)).intent } catch { intent = 'unclear' }
    }
    // A yes/no question needs a yes or no (or an explicit "don't know"); anything else is asked again.
    if (kind === 'yesno' && !['yes', 'no', 'skip', 'stop', 'repeat'].includes(intent)) intent = 'unclear'
    if (intent === 'stop') throw STOP
    if (intent === 'repeat') { if (++repeats > 3) return { intent: 'none', text: null }; continue }
    if (intent === 'unclear') {
      if (++misses > 2) return { intent: 'none', text }
      await io.say(P.unclear)
      continue
    }
    return { intent, text }
  }
}

const askYesNo = async (io, P, prompt) => (await ask(io, P, prompt, 'yesno')).intent

const qa = (parts, q, a) => [...parts, { q, a }]
const textOf = (parts, qLabel, aLabel) => parts.map((p) => (p.q ? `${qLabel}: ${p.q}\n${aLabel}: ${p.a}` : p.text)).join('\n')

/* ------------------------------------------------------------------ 1. who is the visit for */
async function chooseAmong(io, P, list) {
  let prompt = P.chooseOne(list)
  for (let tries = 0; tries < 2; tries += 1) {
    const r = await ask(io, P, prompt, 'value')
    if (!r.text) break
    const idx = ordinal(clean(r.text))
    if (idx !== null && list[idx]) return list[idx]
    let ext = null
    try { ext = await io.api.extractBeneficiary(r.text) } catch { /* fall through to re-ask */ }
    const pick = list.filter((b) => (ext && ext.village && eq(b.village, ext.village)) || (ext && ext.husband_guardian_name && overlap(b.husband_guardian_name, ext.husband_guardian_name)))
    if (pick.length === 1) return pick[0]
    prompt = P.chooseAgain
  }
  throw GIVEUP
}

async function identifyPerson(io, P) {
  for (let round = 0; round < 3; round += 1) {
    io.update({ step: 'who' })
    const r = await ask(io, P, P.who, 'value')
    if (!r.text || r.intent === 'skip') throw GIVEUP
    let ext = null
    try { ext = await io.api.extractBeneficiary(r.text) } catch { /* use the raw words */ }
    const name = (ext && ext.name) || r.text.replace(/[.।]+$/, '').trim()
    io.update({ heardName: name })
    const matches = await io.api.beneficiaries({ q: name })
    if (matches.length === 0) {
      io.update({ step: 'register' })
      const yn = await askYesNo(io, P, P.notFound(name))
      if (yn === 'yes') return registerByVoice(io, P, { ...(ext || {}), name }, r.text)
      if (yn === 'none') throw GIVEUP
      await io.say(P.askNameAgain)
      continue
    }
    if (matches.length === 1) {
      io.update({ step: 'confirm_person', person: matches[0] })
      const yn = await askYesNo(io, P, P.confirmPerson(matches[0]))
      if (yn === 'yes') return matches[0]
      if (yn === 'none') throw GIVEUP
      continue
    }
    io.update({ step: 'choose_person', candidates: matches })
    return chooseAmong(io, P, matches)
  }
  throw GIVEUP
}

/* ------------------------------------------------------------------ 2. register a new person by voice */
async function registerByVoice(io, P, first, firstText) {
  let parts = [{ text: firstText }]
  let data = { name: first.name || null, kind: 'woman', age: null, husband_guardian_name: null, village: null,
    pregnancy_status: null, contact_number: null, household_id: null, ...first }
  if (data.kind === 'child') { await io.say(P.childUnsupported); throw GIVEUP }
  data.kind = 'woman'
  io.update({ step: 'register', reg: { ...data } })

  const refresh = async () => {
    try {
      const ext = await io.api.extractBeneficiary(textOf(parts, 'Question', 'Answer'))
      data = merge(data, { ...ext, kind: 'woman', pregnancy_status: data.pregnancy_status || ext.pregnancy_status })
      io.update({ reg: { ...data } })
    } catch (e) { io.update({ notice: e.message }) }
  }

  const fields = [
    ['age', P.askAge, 'value'],
    ['husband_guardian_name', P.askHusband, 'value'],
    ['village', P.askVillage, 'value'],
    ['pregnancy_status', P.askPregnant, 'yesno'],
  ]
  for (const [field, prompt, kind] of fields) {
    if (data[field] !== null && data[field] !== undefined && data[field] !== '') continue
    const r = await ask(io, P, prompt, kind)
    if (r.intent === 'none' || r.intent === 'skip') continue
    if (field === 'pregnancy_status') {
      data.pregnancy_status = r.intent === 'yes' ? 'pregnant' : r.intent === 'no' ? 'not_pregnant' : 'unknown'
      io.update({ reg: { ...data } })
    } else {
      parts = qa(parts, prompt, r.text)
      await refresh()
    }
  }
  while (!data.name) {
    const r = await ask(io, P, P.askName, 'value')
    if (r.intent === 'none' || r.intent === 'skip') throw GIVEUP
    parts = qa(parts, P.askName, r.text)
    await refresh()
  }

  const yn = await askYesNo(io, P, P.regSummary(data))
  if (yn !== 'yes') throw GIVEUP
  const body = {
    name: data.name, kind: 'woman', age: data.age ?? null, husband_guardian_name: data.husband_guardian_name || null,
    village: data.village || null, pregnancy_status: data.pregnancy_status || 'unknown',
    contact_number: data.contact_number || null, household_id: data.household_id || null,
  }
  let person
  try {
    person = await io.api.registerBeneficiary(body, false)
  } catch (e) {
    if (e.code !== 'possible_duplicate') throw e
    const dup = e.extra.duplicates[0]
    const same = await askYesNo(io, P, P.dupFound(dup))
    if (same === 'yes') return dup
    if (same === 'none') throw GIVEUP
    person = await io.api.registerBeneficiary(body, true)
  }
  await io.say(P.registered(person.name))
  return person
}

/* ------------------------------------------------------------------ 3. the visit */
function nextQuestion(P, draft, asked) {
  const e = draft.extraction
  const m = draft.missing
  const todo = (k) => !asked.has(k)
  if (m.mandatory.includes('visit_type') && todo('visit_type')) return { key: 'visit_type', prompt: P.qVisitType, kind: 'value' }
  if (m.mandatory.includes('pregnancy_month') && todo('pregnancy_month')) return { key: 'pregnancy_month', prompt: P.qMonth, kind: 'value' }
  if (m.mandatory.includes('blood_pressure') && todo('bp')) return { key: 'bp', prompt: P.qBp, kind: 'value' }
  if (m.recommended.includes('hemoglobin') && todo('hb')) return { key: 'hb', prompt: P.qHb, kind: 'value' }
  if (e.visit_type === 'ANC' && e.ifa_supplementation === null && todo('ifa')) return { key: 'ifa', prompt: P.qIfa, kind: 'yesno' }
  if (m.mandatory.includes('vaccine_name') && todo('vaccine')) return { key: 'vaccine', prompt: P.qVaccine, kind: 'value' }
  if (e.symptoms.length === 0 && e.negated_symptoms.length === 0 && todo('symptoms')) return { key: 'symptoms', prompt: P.qSymptoms, kind: 'open' }
  return null
}

async function recordVisit(io, P, person) {
  io.update({ step: 'visit', person, draft: null })
  let parts = []
  const refresh = async () => {
    const d = await io.api.visitDraft(textOf(parts, 'Clarification Q', 'Clarification A'), person.id)
    io.update({ draft: d })
    return d
  }
  const opening = await ask(io, P, P.visitOpen(person.name), 'value')
  if (opening.intent === 'none') throw GIVEUP
  parts = [{ text: opening.text }]
  let draft = await refresh()

  const asked = new Set()
  for (let i = 0; i < 9; i += 1) {
    const q = nextQuestion(P, draft, asked)
    if (!q) break
    asked.add(q.key)
    const r = await ask(io, P, q.prompt, q.kind)
    if (r.intent === 'none' || r.intent === 'skip') continue
    parts = qa(parts, q.prompt, r.text)
    if (q.key === 'symptoms' && r.intent === 'yes') {
      const w = await ask(io, P, P.qSymptomsWhich, 'value')
      if (w.text && w.intent !== 'skip') parts = qa(parts, P.qSymptomsWhich, w.text)
    }
    draft = await refresh()
  }

  // Save as a pending visit (not yet confirmed) through the normal pipeline.
  io.update({ step: 'saving' })
  let visit = await io.api.extract(textOf(parts, 'Clarification Q', 'Clarification A'), person.id, 'voice')

  // Implausible values must be confirmed or corrected before saving.
  const bad = Object.entries(visit.flags || {}).filter(([, f]) => f.status === 'needs_verification')
  if (bad.length) {
    io.update({ step: 'verify', visit })
    const keys = bad.map(([k]) => k)
    const reason = lang(io) === 'hi' ? (bad[0][1].reason_hi || bad[0][1].reason) : bad[0][1].reason
    const yn = await askYesNo(io, P, P.verify(reason))
    if (yn === 'yes') visit = await io.api.patchVisit(visit.id, { fields: {}, confirm_as_reported: keys })
    else { await io.say(P.openScreen); io.navigate('/visits/' + visit.id); throw GIVEUP }
  }

  io.update({ step: 'readback', visit })
  const yn = await askYesNo(io, P, visitReadout(visit, lang(io)) + ' ' + P.confirmSave)
  if (yn !== 'yes') { await io.say(P.notSaved); io.navigate('/visits/' + visit.id); throw GIVEUP }
  visit = await io.api.confirm(visit.id)
  await io.say(P.saved(visit.risk_level === 'high'))
  io.update({ step: 'done', visit })
  return visit
}

const lang = (io) => io.lang

/* ------------------------------------------------------------------ entry point */
export async function converse(io) {
  const P = makePrompts(io.lang)
  try {
    const person = io.preselected || (await identifyPerson(io, P))
    return await recordVisit(io, P, person)
  } catch (e) {
    if (e === STOP) { io.update({ step: 'stopped' }); try { await io.say(P.stopped) } catch { /* stopping anyway */ } return null }
    if (e === GIVEUP) { io.update({ step: 'gaveup' }); return null }
    throw e
  }
}
