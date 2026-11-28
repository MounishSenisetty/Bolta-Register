// Drives the REAL conversation engine against the REAL backend (real Gemini, real PostgreSQL) with scripted
// worker answers instead of a microphone/speaker. Usage:  node scripts/simulate-assistant.mjs [http://localhost:8000]
// It creates real rows ("Anita Verma <random>"), so run it on a development database.
import { converse } from '../src/assistant/engine.js'

const BASE = (process.argv[2] || 'http://localhost:8000').replace(/\/$/, '')

class ApiError extends Error { constructor(s, c, m, x) { super(m); this.status = s; this.code = c; this.extra = x || {} } }
async function req(method, path, body) {
  const r = await fetch(BASE + path, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
  const j = await r.json().catch(() => null)
  if (!r.ok) { const d = (j && j.detail) || {}; throw new ApiError(r.status, d.code, d.message || 'HTTP ' + r.status, d.extra) }
  return j
}
const qs = (o) => '?' + new URLSearchParams(Object.fromEntries(Object.entries(o).filter(([, v]) => v))).toString()
const api = {
  intent: (text, expect, question) => req('POST', '/assistant/intent', { text, expect, question }),
  visitDraft: (text, id) => req('POST', '/assistant/visit-draft', { text, beneficiary_id: id || null }),
  extractBeneficiary: (text) => req('POST', '/beneficiaries/extract', { text }),
  beneficiaries: (p) => req('GET', '/beneficiaries' + qs(p)),
  registerBeneficiary: (b, force) => req('POST', '/beneficiaries' + (force ? '?force=true' : ''), b),
  extract: (text, id, m) => req('POST', '/visits/extract', { text, beneficiary_id: id, input_method: m }),
  patchVisit: (id, b) => req('PATCH', '/visits/' + id, b),
  confirm: (id) => req('POST', '/visits/' + id + '/confirm', { confirmed: true }),
}

let failures = 0
const check = (name, ok, detail = '') => { console.log((ok ? '[PASS] ' : '[FAIL] ') + name + (ok ? '' : '  -> ' + detail)); if (!ok) failures += 1 }

async function run(title, lang, answers, opts = {}) {
  console.log('\n=== ' + title + ' ===')
  const queue = [...answers]
  const nav = []
  const heard = []
  const io = {
    lang, api,
    stopped: () => false,
    update: () => {},
    navigate: (p) => nav.push(p),
    say: async (t) => { console.log('  🤖 ' + t); },
    // Pace like a person (the Gemini free tier allows only 15 requests/minute). Override with SIM_DELAY_MS.
    hear: async () => { await new Promise((r) => setTimeout(r, Number(process.env.SIM_DELAY_MS ?? 8000))); const a = queue.shift(); if (a === undefined) return null; console.log('  🧑 ' + a); heard.push(a); return a },
  }
  const out = await converse(io)
  return { out, nav, left: queue.length }
}

// Pick a plausible name that is not in the register yet, so the "not registered" path is exercised every run.
let newName = null
for (const first of ['Kamla', 'Pushpa', 'Savita', 'Radha', 'Lata', 'Mamta', 'Poonam', 'Shanti', 'Usha', 'Sarita', 'Babita', 'Rekha']) {
  for (const last of ['Yadav', 'Prasad', 'Mishra', 'Chauhan', 'Pandey', 'Tiwari', 'Rawat', 'Joshi']) {
    if (!newName && (await api.beneficiaries({ q: first + ' ' + last })).length === 0) newName = first + ' ' + last
  }
}
if (!newName) throw new Error('could not find an unused name')
const suffix = newName.split(' ')[0].toLowerCase()

// ---------- A: not registered -> register by voice -> visit -> confirm
const A = await run('A: unregistered woman, registered and visited in one conversation (Hindi)', 'hi', [
  newName,                                   // who
  'हाँ',                                      // not found -> register?
  'सत्ताईस साल',                              // age
  'सुरेश वर्मा',                               // husband
  'रामपुर',                                   // village
  'हाँ',                                      // pregnant?
  'हाँ सही है',                                // register summary
  'सातवां महीना है, बीपी एक सौ पचास बाय सौ है, पैरों में सूजन है', // visit narrative
  'नौ',                                       // hemoglobin
  'हाँ',                                      // IFA
  'हाँ',                                      // confirm save
])
check('A: conversation completed with a saved visit', A.out && A.out.confirmation_status === 'confirmed', JSON.stringify(A.out && A.out.confirmation_status))
if (A.out) {
  const e = A.out.extraction
  check('A: month 7, BP 150/100, Hb 9, IFA true', e.pregnancy_month === 7 && e.blood_pressure_systolic === 150 && e.blood_pressure_diastolic === 100 && e.hemoglobin === 9 && e.ifa_supplementation === true, JSON.stringify(e))
  check('A: swelling of feet captured (not invented symptoms)', e.symptoms.includes('swelling_feet') && !e.symptoms.includes('bleeding'), JSON.stringify(e.symptoms))
  check('A: deterministic engine raised a CONFIRMED high-BP alert', A.out.alerts.some((a) => a.rule_id === 'high_blood_pressure' && a.status === 'confirmed'), JSON.stringify(A.out.alerts))
  const person = (await req('GET', '/beneficiaries/' + A.out.beneficiary_id)).beneficiary
  check('A: new beneficiary was registered with spoken details', !!person && person.age === 27 && /rampur/i.test(person.village || '') && /suresh/i.test(person.husband_guardian_name || '') && person.pregnancy_status === 'pregnant', JSON.stringify(person))
  check('A: visit is linked to the new beneficiary', person && A.out.beneficiary_id === person.id)
}

// ---------- B: same-name disambiguation + implausible BP + worker says "do not save"
// Self-contained setup: make sure exactly two women called "Rukmini Bai" exist (Rampur, Shivpur).
{
  const have = await api.beneficiaries({ q: 'Rukmini Bai' })
  const villages = have.map((b) => (b.village || '').toLowerCase())
  if (!villages.includes('rampur')) await api.registerBeneficiary({ name: 'Rukmini Bai', village: 'Rampur', husband_guardian_name: 'Mohan Lal', age: 30, pregnancy_status: 'pregnant' }, true)
  if (!villages.includes('shivpur')) await api.registerBeneficiary({ name: 'Rukmini Bai', village: 'Shivpur', husband_guardian_name: 'Gopal Das', age: 25, pregnancy_status: 'pregnant' }, true)
}
const B = await run('B: two people share the name, implausible BP, worker declines to save (Hindi)', 'hi', [
  'Rukmini Bai',                              // who -> two matches
  'दूसरी',                                     // pick the second
  'छठा महीना है, बीपी पाँच सौ दस बाय सौ',       // narrative with BP 510/100
  'छोड़ो',                                     // hemoglobin skipped
  'नहीं',                                      // IFA no
  'नहीं',                                      // symptoms: none
  'हाँ',                                       // BP 510 "is correct"
  'नहीं',                                      // do NOT save
])
check('B: conversation ended without saving', B.out === null)
check('B: worker was sent to the review screen', B.nav.some((p) => p.startsWith('/visits/')), JSON.stringify(B.nav))
if (B.nav.length) {
  const id = B.nav[0].split('/').pop()
  const v = await req('GET', '/visits/' + id)
  check('B: visit left unconfirmed in the database', v.confirmation_status !== 'confirmed' && !v.finalized_at, v.confirmation_status)
  check('B: 510 kept as reported, confirmed-as-reported by spoken yes', v.extraction.blood_pressure_systolic === 510, JSON.stringify(v.extraction))
  check('B: second Sunita Devi (Shivpur) was chosen', v.beneficiary && /shivpur/i.test(v.beneficiary.village || ''), JSON.stringify(v.beneficiary))
  check('B: alerts stayed provisional (never confirmed without saving)', v.alerts.every((a) => a.status !== 'confirmed'), JSON.stringify(v.alerts))
}

// ---------- C: "stop" ends the conversation immediately
const C = await run('C: worker says stop', 'en', ['Rukmini Bai', 'stop'])
check('C: stop ends cleanly, nothing saved', C.out === null)

console.log('\n' + (failures ? failures + ' FAILED' : 'ALL PASSED'))
process.exit(failures ? 1 : 0)
