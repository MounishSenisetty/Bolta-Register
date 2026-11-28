// Builds the text that is read aloud. Fixed templates + the deterministic risk-engine wording only;
// no AI writes or rewrites any of this, so what is spoken always matches what is on screen.
import { FIELDS, SYMPTOMS, VISIT_TYPES } from './labels.js'

const MAX = 1900
const clip = (s) => (s.length <= MAX ? s : s.slice(0, s.lastIndexOf('.', MAX) + 1 || MAX))
const sy = (k, lang) => (SYMPTOMS[k] ? SYMPTOMS[k][lang] : k)

export function visitReadout(v, lang) {
  const hi = lang === 'hi'
  const e = v.extraction
  const risk = v.risk || {}
  const p = []
  const name = v.beneficiary ? v.beneficiary.name : null
  p.push(hi ? (name ? 'लाभार्थी ' + name + '.' : 'लाभार्थी अभी चुना नहीं गया है.') : (name ? 'Beneficiary ' + name + '.' : 'No beneficiary selected yet.'))
  if (e.visit_type) p.push(hi ? 'विज़िट का प्रकार ' + VISIT_TYPES[e.visit_type].hi + '.' : 'Visit type ' + VISIT_TYPES[e.visit_type].en + '.')
  if (e.pregnancy_month != null) p.push(hi ? 'गर्भावस्था का ' + e.pregnancy_month + ' महीना.' : 'Pregnancy month ' + e.pregnancy_month + '.')
  if (e.blood_pressure_systolic != null && e.blood_pressure_diastolic != null) {
    p.push(hi ? 'ब्लड प्रेशर ऊपर का ' + e.blood_pressure_systolic + ', नीचे का ' + e.blood_pressure_diastolic + '.'
      : 'Blood pressure ' + e.blood_pressure_systolic + ' over ' + e.blood_pressure_diastolic + '.')
  } else p.push(hi ? 'ब्लड प्रेशर नहीं बताया गया.' : 'Blood pressure not recorded.')
  p.push(e.hemoglobin != null ? (hi ? 'हीमोग्लोबिन ' + e.hemoglobin + '.' : 'Hemoglobin ' + e.hemoglobin + '.')
    : (hi ? 'हीमोग्लोबिन नहीं बताया गया.' : 'Hemoglobin not recorded.'))
  if (e.weight_kg != null) p.push(hi ? 'वज़न ' + e.weight_kg + ' किलो.' : 'Weight ' + e.weight_kg + ' kilograms.')
  if (e.symptoms.length) p.push((hi ? 'बताए गए लक्षण: ' : 'Reported symptoms: ') + e.symptoms.map((s) => sy(s, lang)).join(hi ? ', ' : ', ') + '.')
  else p.push(hi ? 'कोई लक्षण नहीं बताया गया.' : 'No symptoms were reported.')
  if (e.negated_symptoms.length) p.push((hi ? 'ये लक्षण नहीं हैं: ' : 'Checked and absent: ') + e.negated_symptoms.map((s) => sy(s, lang)).join(', ') + '.')
  if (e.ifa_supplementation === true) p.push(hi ? 'आयरन की गोली ले रही हैं.' : 'Taking IFA tablets.')
  else if (e.ifa_supplementation === false) p.push(hi ? 'आयरन की गोली नहीं ले रहीं.' : 'Not taking IFA tablets.')
  else p.push(hi ? 'आयरन की गोली के बारे में नहीं बताया गया.' : 'IFA tablets not stated.')
  if (e.visit_type === 'IMMUNIZATION') {
    p.push(e.vaccine_name ? (hi ? 'टीका: ' + e.vaccine_name + '.' : 'Vaccine: ' + e.vaccine_name + '.') : (hi ? 'टीके का नाम नहीं बताया गया.' : 'Vaccine name not recorded.'))
  }

  if (risk.level === 'high') {
    p.push(hi ? 'चेतावनी! खतरे के संकेत मिले हैं.' : 'Warning! Danger signs were found.')
    risk.findings.forEach((f) => {
      p.push((hi ? f.label_hi : f.label) + '. ' + (f.unresolved ? (hi ? 'यह अभी अपुष्ट मान पर आधारित है. ' : 'This is based on an unverified value. ') : '') + (hi ? f.guidance_hi : f.guidance))
    })
  } else {
    p.push(hi ? 'बताई गई जानकारी में कोई खतरे का संकेत नहीं मिला. इसका मतलब यह नहीं कि सब ठीक है.'
      : 'No danger sign was found in the reported information. This does not mean everything is fine.')
  }
  Object.values(v.flags || {}).filter((f) => f.status === 'needs_verification' || f.status === 'uncertain').slice(0, 3)
    .forEach((f) => p.push(hi ? f.reason_hi || f.reason : f.reason))
  const miss = (v.missing && v.missing.mandatory ? v.missing.mandatory : []).filter((m) => m !== 'beneficiary')
  if (miss.length) p.push((hi ? 'ये ज़रूरी जानकारी बाकी है: ' : 'Required information still missing: ') + miss.map((m) => (FIELDS[m] ? FIELDS[m][lang] : m)).join(', ') + '.')
  p.push(hi ? 'कृपया सब कुछ जाँच लें. ठीक हो तो पुष्टि का बटन दबाएँ.' : 'Please check everything. If it is correct, press the confirm button.')
  return clip(p.join(' '))
}

export function alertReadout(alert, lang) {
  const hi = lang === 'hi'
  const ev = alert.evidence || {}
  const who = alert.beneficiary ? alert.beneficiary.name : (hi ? 'अज्ञात लाभार्थी' : 'unassigned beneficiary')
  const status = alert.status === 'confirmed' ? (hi ? 'पुष्ट अलर्ट' : 'confirmed alert')
    : alert.status === 'provisional' ? (hi ? 'अनंतिम अलर्ट, अभी अपुष्ट' : 'provisional alert, not yet verified') : alert.status
  const vals = Object.entries(ev.values || {}).map(([k, x]) => k.replace(/_/g, ' ') + ' ' + (Array.isArray(x) ? x.join(', ') : x)).join(', ')
  const parts = [
    (hi ? 'चेतावनी. ' : 'Warning. ') + who + '. ' + (hi ? ev.label_hi || alert.label : alert.label) + '. ' + status + '.',
    vals ? (hi ? 'जानकारी: ' : 'Evidence: ') + vals + '.' : '',
    hi ? ev.guidance_hi || alert.guidance : alert.guidance,
  ]
  return clip(parts.filter(Boolean).join(' '))
}

export function dashboardReadout(d, lang) {
  const hi = lang === 'hi'
  const p = []
  p.push(hi
    ? 'आज ' + d.todays_scheduled + ' विज़िट तय हैं. ' + d.completed_today + ' पूरी हुईं और ' + d.pending_today + ' बाकी हैं. कुल ' + d.total_beneficiaries + ' लाभार्थी दर्ज हैं.'
    : d.todays_scheduled + ' visits are scheduled today. ' + d.completed_today + ' completed and ' + d.pending_today + ' pending. ' + d.total_beneficiaries + ' beneficiaries registered.')
  if (d.overdue > 0) p.push(hi ? d.overdue + ' कार्य देर से बाकी हैं.' : d.overdue + ' tasks are overdue.')
  if (d.high_risk_alerts.length === 0) p.push(hi ? 'कोई खतरे का अलर्ट नहीं है.' : 'There are no danger-sign alerts.')
  else {
    p.push(hi ? d.high_risk_alerts.length + ' खतरे के अलर्ट हैं.' : d.high_risk_alerts.length + ' danger-sign alerts.')
    d.high_risk_alerts.slice(0, 4).forEach((a) => {
      p.push((a.beneficiary ? a.beneficiary.name : (hi ? 'अज्ञात' : 'Unassigned')) + ': ' + (hi ? (a.evidence && a.evidence.label_hi) || a.label : a.label) + '.')
    })
  }
  return clip(p.join(' '))
}
