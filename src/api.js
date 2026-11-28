// All backend calls go through here. The browser never talks to Gemini directly.
const BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')

export class ApiError extends Error {
  constructor(status, code, message, extra) {
    super(message)
    this.status = status
    this.code = code
    this.extra = extra || {}
  }
}

export const getRole = () => {
  try { return localStorage.getItem('bolta_role') || 'asha' } catch { return 'asha' }
}
export const setRole = (r) => {
  try { localStorage.setItem('bolta_role', r) } catch { /* storage unavailable: role resets on reload */ }
}

async function request(method, path, body) {
  if (!BASE && import.meta.env.PROD) {
    throw new ApiError(0, 'not_configured', 'VITE_API_BASE_URL was not set when this app was built.')
  }
  let res
  try {
    res = await fetch(BASE + path, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-Actor-Role': getRole() },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, 'network', 'Cannot reach the server. Check your internet connection and try again.')
  }
  let data = null
  try { data = await res.json() } catch { /* non-JSON body */ }
  if (!res.ok) {
    const d = data && data.detail
    if (d && typeof d === 'object') throw new ApiError(res.status, d.code, d.message, d.extra)
    throw new ApiError(res.status, 'http_error', typeof d === 'string' ? d : 'Request failed (' + res.status + ')')
  }
  return data
}

// Binary request helper (audio up / audio down). Same error contract as request().
async function binary(path, init) {
  if (!BASE && import.meta.env.PROD) throw new ApiError(0, 'not_configured', 'VITE_API_BASE_URL was not set when this app was built.')
  let res
  try {
    res = await fetch(BASE + path, { ...init, headers: { ...init.headers, 'X-Actor-Role': getRole() } })
  } catch {
    throw new ApiError(0, 'network', 'Cannot reach the server. Check your internet connection and try again.')
  }
  if (!res.ok) {
    let d = null
    try { d = (await res.json()).detail } catch { /* non-JSON */ }
    if (d && typeof d === 'object') throw new ApiError(res.status, d.code, d.message, d.extra)
    throw new ApiError(res.status, 'http_error', 'Request failed (' + res.status + ')')
  }
  return res
}

const qs = (o) => {
  const p = new URLSearchParams()
  Object.entries(o || {}).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') p.set(k, v) })
  const s = p.toString()
  return s ? '?' + s : ''
}

export const api = {
  health: () => request('GET', '/health'),
  asha: () => request('GET', '/dashboard/asha'),
  anm: () => request('GET', '/dashboard/anm'),
  beneficiaries: (params) => request('GET', '/beneficiaries' + qs(params)),
  beneficiary: (id) => request('GET', '/beneficiaries/' + id),
  registerBeneficiary: (body, force) => request('POST', '/beneficiaries' + (force ? '?force=true' : ''), body),
  duplicates: () => request('GET', '/beneficiaries/duplicates'),
  intent: (text, expect, question) => request('POST', '/assistant/intent', { text, expect, question }),
  visitDraft: (text, beneficiary_id) => request('POST', '/assistant/visit-draft', { text, beneficiary_id: beneficiary_id || null }),
  extractBeneficiary: (text) => request('POST', '/beneficiaries/extract', { text }),
  extract: (text, beneficiary_id, input_method = 'text') =>
    request('POST', '/visits/extract', { text, beneficiary_id: beneficiary_id || null, input_method }),
  visits: (params) => request('GET', '/visits' + qs(params)),
  visit: (id) => request('GET', '/visits/' + id),
  patchVisit: (id, body) => request('PATCH', '/visits/' + id, body),
  clarify: (id, answer, input_method = 'text') => request('POST', '/visits/' + id + '/clarify', { answer, input_method }),
  transcribe: (blob) => binary('/voice/transcribe', { method: 'POST', body: blob, headers: { 'Content-Type': blob.type || 'audio/webm' } }).then((r) => r.json()),
  speak: (text, language = 'en') => binary('/voice/speak', { method: 'POST', body: JSON.stringify({ text, language }), headers: { 'Content-Type': 'application/json' } }).then((r) => r.blob()),
  confirm: (id) => request('POST', '/visits/' + id + '/confirm', { confirmed: true }),
  verify: (id, by) => request('POST', '/visits/' + id + '/verify', { verified_by: by }),
  audit: (id) => request('GET', '/visits/' + id + '/audit'),
  alerts: (params) => request('GET', '/alerts' + qs(params)),
  alert: (id) => request('GET', '/alerts/' + id),
  updateAlert: (id, body) => request('PATCH', '/alerts/' + id, body),
  createReferral: (body) => request('POST', '/referrals', body),
  updateReferral: (id, body) => request('PATCH', '/referrals/' + id, body),
  tasks: (view) => request('GET', '/tasks' + qs({ view })),
  completeTask: (id) => request('POST', '/tasks/' + id + '/complete'),
  createTask: (body) => request('POST', '/tasks', body),
  incentives: (month) => request('GET', '/incentives' + qs({ month })),
  incentiveSummary: (month) => request('GET', '/incentives/summary' + qs({ month })),
  createIncentive: (body) => request('POST', '/incentives', body),
  updateIncentive: (id, body) => request('PATCH', '/incentives/' + id, body),
}
