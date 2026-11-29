// Every user-facing sentence lives here.
// Phrase: `speak` is Devanagari (Hindi TTS mispronounces Roman Hindi); `show` is Roman Hindi + English for the screen.
// Label: short screen text, Hindi on top, English underneath.
import type { AskField, Beneficiary, Symptom, VisitDraft, VisitType } from './types';
import { daysBetween, formatDateEn, formatDateHi } from './dates';

export interface Phrase { speak: string; show: string }
export interface Label { hi: string; en: string }

export const P = {
  askVisit: { speak: 'बोलिए, आज किस घर गईं?', show: 'Boliye, aaj kis ghar gayin? / Speak: whose home did you visit today?' },
  unclear: { speak: 'आवाज़ साफ़ नहीं आई, एक बार फिर बोलिए।', show: 'Awaaz saaf nahi aayi, ek baar phir boliye. / Not clear, please say it again.' },
  queued: { speak: 'नेटवर्क आने पर भेजेंगे।', show: 'Network aane par bhejenge. / Saved offline; will send when the network is back.' },
  pendingDone: { speak: 'बाकी रिकॉर्ड भेज दिए गए।', show: 'Baaki record bhej diye gaye. / Pending records have been sent.' },
  newRegistration: { speak: 'ये नाम रजिस्टर में नहीं है। नया रजिस्ट्रेशन करें?', show: 'Naya registration karein? / Name not found. Register a new person?' },
  whatToChange: { speak: 'क्या बदलना है? बोलिए।', show: 'Kya badalna hai? Boliye. / What should change? Say it.' },
  highRisk: { speak: 'ये हाई-रिस्क केस है। आज ही PHC रेफर करें।', show: 'Ye high-risk case hai. Aaj hi PHC refer karein. / HIGH RISK: refer to PHC today.' },
  noHindiVoice: { speak: '', show: 'हिंदी आवाज़ उपलब्ध नहीं / No Hindi voice on this device' },
} satisfies Record<string, Phrase>;

export const ASK: Record<AskField, Phrase> = {
  beneficiary_name: { speak: 'किसके घर गईं? नाम बताइए।', show: 'Kiske ghar gayin? Naam bataiye. / Whose home? Say the name.' },
  pregnancy_month: { speak: 'कौन सा महीना चल रहा है?', show: 'Kaun sa mahina chal raha hai? / Which month of pregnancy?' },
  bp: { speak: 'BP कितना था?', show: 'BP kitna tha? / What was the BP?' },
  hb: { speak: 'Hb टेस्ट हुआ? कितना था?', show: 'Hb test hua? Kitna tha? / Was Hb tested? What was it?' },
  vaccines_given: { speak: 'कौन सा टीका?', show: 'Kaun sa teeka? / Which vaccine?' },
};

const ORDINAL_HI = ['पहला', 'दूसरा', 'तीसरा', 'चौथा', 'पाँचवाँ', 'छठा', 'सातवाँ', 'आठवाँ', 'नौवाँ'];
const ORDINAL_EN = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th'];
const COUNT_HI = ['कोई', 'एक', 'दो', 'तीन', 'चार', 'पाँच', 'छह', 'सात', 'आठ', 'नौ', 'दस'];
const countHi = (n: number) => COUNT_HI[n] ?? String(n);
const first = (name: string) => name.trim().split(/\s+/)[0] ?? name;

export const SYMPTOM: Record<Symptom, Label> = {
  swelling_feet: { hi: 'पैरों में सूजन', en: 'swelling of feet' },
  swelling_face_hands: { hi: 'चेहरे और हाथों में सूजन', en: 'swelling of face/hands' },
  bleeding: { hi: 'खून आना', en: 'bleeding' },
  severe_headache: { hi: 'तेज़ सिर दर्द', en: 'severe headache' },
  blurred_vision: { hi: 'धुंधला दिखना', en: 'blurred vision' },
  fits: { hi: 'झटके', en: 'fits' },
  fever: { hi: 'बुखार', en: 'fever' },
  not_feeding: { hi: 'दूध नहीं पी रहा', en: 'not feeding' },
  fast_breathing: { hi: 'तेज़ साँस', en: 'fast breathing' },
  dizziness: { hi: 'चक्कर', en: 'dizziness' },
  abdominal_pain: { hi: 'पेट दर्द', en: 'abdominal pain' },
  other: { hi: 'अन्य तकलीफ़', en: 'other problem' },
};

/** Danger reason codes from checkDanger(), for the ANM screen. */
export const REASON: Record<string, Label> = {
  high_bp: { hi: 'हाई BP', en: 'High BP (140/90 or more)' },
  swelling_face_hands: { hi: 'चेहरे/हाथों में सूजन', en: 'Swelling of face or hands' },
  bleeding: { hi: 'खून आना', en: 'Bleeding' },
  severe_headache: { hi: 'तेज़ सिर दर्द', en: 'Severe headache' },
  blurred_vision: { hi: 'धुंधला दिखना', en: 'Blurred vision' },
  fits: { hi: 'झटके / दौरा', en: 'Fits (convulsions)' },
  severe_anaemia: { hi: 'गंभीर खून की कमी', en: 'Severe anaemia (Hb below 7)' },
  newborn_danger: { hi: 'नवजात में खतरे के लक्षण', en: 'Newborn danger sign' },
};

export const VISIT_TYPE: Record<VisitType, Label> = {
  ANC: { hi: 'गर्भ जाँच', en: 'ANC (pregnancy check)' },
  PNC: { hi: 'प्रसव के बाद जाँच', en: 'PNC (after delivery)' },
  newborn: { hi: 'नवजात जाँच', en: 'Newborn check' },
  immunization: { hi: 'टीकाकरण', en: 'Immunization' },
  other: { hi: 'अन्य विज़िट', en: 'Other visit' },
};

export const KIND: Record<Beneficiary['kind'], Label> = {
  pregnant: { hi: 'गर्भवती', en: 'Pregnant' },
  mother: { hi: 'माँ', en: 'Mother' },
  child: { hi: 'बच्चा', en: 'Child' },
};

/** Screen labels. */
export const UI = {
  appName: { hi: 'बोलता रजिस्टर', en: 'Bolta Register' },
  footer: { hi: 'डेमो: केवल नमूना डेटा', en: 'Demo: sample data only. Not for real patients.' },
  speak: { hi: 'बोलिए', en: 'Speak' },
  todayWork: { hi: 'आज का काम', en: "Today's work" },
  dueList: { hi: 'आज या पहले के बाकी काम', en: 'Due today or overdue' },
  nothingDue: { hi: 'आज कोई काम बाकी नहीं', en: 'Nothing due today' },
  alerts: { hi: 'हाई-रिस्क अलर्ट', en: 'High-risk alerts' },
  beneficiaries: { hi: 'लाभार्थी', en: 'Beneficiaries' },
  month: { hi: 'महीने की सूची', en: 'Month-end list' },
  done: { hi: 'हो गया', en: 'Done' },
  mic: { hi: 'माइक', en: 'Microphone' },
  demoSentence: { hi: 'डेमो वाक्य', en: 'Demo sentence' },
  correct: { hi: 'सही है', en: 'Correct' },
  change: { hi: 'बदलो', en: 'Change' },
  yes: { hi: 'हाँ', en: 'Yes' },
  no: { hi: 'नहीं', en: 'No' },
  saved: { hi: 'रिकॉर्ड सेव हो गया', en: 'Record saved' },
  nextVisit: { hi: 'अगली विज़िट', en: 'Record next visit' },
  home: { hi: 'होम', en: 'Home' },
  thinking: { hi: 'समझ रहे हैं…', en: 'Understanding…' },
  answerHere: { hi: 'यहाँ बोलिए या लिखिए', en: 'Speak (Wispr Flow) or type here' },
  highRisk: { hi: 'हाई रिस्क', en: 'HIGH RISK' },
  unconfirmed: { hi: 'पुष्टि नहीं हुई', en: 'unconfirmed' },
  noAlerts: { hi: 'कोई अलर्ट नहीं', en: 'No alerts' },
  husband: { hi: 'पति', en: 'Husband' },
  lastVisit: { hi: 'पिछली विज़िट', en: 'Last visit' },
  nextDue: { hi: 'अगली जाँच', en: 'Next due' },
  suggested: { hi: 'सुझाव', en: 'suggested' },
  noVisits: { hi: 'अभी कोई विज़िट नहीं', en: 'No visits yet' },
  reset: { hi: 'डेमो डेटा रीसेट करें', en: 'Reset demo data' },
  resetConfirm: { hi: 'सारा डेटा मिट जाएगा। पक्का?', en: 'All data will be replaced with the sample data. Sure?' },
  resetDaily: { hi: 'डेमो डेटा हर दिन अपने आप नया हो जाता है', en: 'Demo data also resets automatically every day' },
  claimHeading: { hi: 'इन कामों का इंसेंटिव क्लेम करें', en: 'Claim incentives for these tasks' },
  pending: { hi: 'भेजने के लिए बाकी', en: 'waiting for network' },
  missing: { hi: 'नहीं बताया', en: 'not said' },
  save: { hi: 'सेव करें', en: 'Save' },
  name: { hi: 'नाम', en: 'Name' },
  pregMonth: { hi: 'महीना', en: 'Pregnancy month' },
  weight: { hi: 'वज़न', en: 'Weight' },
  symptoms: { hi: 'लक्षण', en: 'Symptoms' },
  medicines: { hi: 'दवा', en: 'Medicines' },
  vaccines: { hi: 'टीका', en: 'Vaccines' },
  notes: { hi: 'नोट', en: 'Notes' },
  visitType: { hi: 'विज़िट', en: 'Visit type' },
  pickPerson: { hi: 'या नाम चुनें', en: 'Or tap the name' },
  visits: { hi: 'विज़िट', en: 'visits' },
  playAgain: { hi: 'फिर सुनें', en: 'Play again' },
  listening: { hi: 'सुन रहे हैं', en: 'Tap to stop' },
  navAlerts: { hi: 'अलर्ट', en: 'Alerts' },
  navPeople: { hi: 'लाभार्थी', en: 'People' },
  markSeen: { hi: 'देखा', en: 'Mark seen' },
  seenDone: { hi: 'देख लिया', en: 'Seen' },
  namaste: { hi: 'नमस्ते', en: 'Namaste' },
  speakHint: { hi: 'घर की विज़िट के बारे में बोलिए', en: 'Tell about a home visit' },
  recordTitle: { hi: 'विज़िट दर्ज करें', en: 'Record a visit' },
  dueToday: { hi: 'आज के काम', en: 'Due today' },
  thisMonth: { hi: 'इस महीने', en: 'This month' },
  listen: { hi: 'सुनें', en: 'Listen' },
  back: { hi: 'वापस', en: 'Back' },
  navMonth: { hi: 'महीना', en: 'Month' },
  allCaughtUp: { hi: 'सब काम पूरे', en: 'All caught up' },
  registerEntry: { hi: 'रजिस्टर', en: 'Register entry' },
  fillsLive: { hi: 'जैसे-जैसे बोलेंगी, यहाँ भरता जाएगा', en: 'Fills in as she speaks' },
} satisfies Record<string, Label>;

/** When something is due, the way she would say it: "आज", "2 दिन देर", "10 दिन बाद". */
export function dueWhen(due: string, today: string): Label & { late: boolean } {
  const n = daysBetween(today, due);
  if (n === 0) return { hi: 'आज', en: 'Today', late: false };
  if (n < 0) return { hi: `${-n} दिन देर`, en: `${-n} day${n === -1 ? '' : 's'} late`, late: true };
  return { hi: n === 1 ? 'कल' : `${n} दिन बाद`, en: n === 1 ? 'Tomorrow' : `in ${n} days`, late: false };
}

/** "दो सुनीता हैं। राम प्रसाद वाली या मोहन लाल वाली?" */
export function whichOne(cands: Beneficiary[]): Phrase {
  const nameHi = first(cands[0]?.nameHi ?? ''), name = first(cands[0]?.name ?? '');
  return {
    speak: `${countHi(cands.length)} ${nameHi} हैं। ${cands.map((c) => `${c.husbandNameHi} वाली`).join(' या ')}?`,
    show: `${cands.length} ${name} hain. ${cands.map((c) => `${c.husbandName} wali`).join(' ya ')}? / Which one?`,
  };
}

/** "BP 510 बाई 100 सुना। सही है?" */
export function confirmValue(field: 'bp' | 'hb' | 'pregnancy_month' | 'weight_kg', d: VisitDraft): Phrase {
  const v = {
    bp: [`BP ${d.bp_systolic} बाई ${d.bp_diastolic}`, `BP ${d.bp_systolic}/${d.bp_diastolic}`],
    hb: [`Hb ${d.hb}`, `Hb ${d.hb}`],
    pregnancy_month: [`${d.pregnancy_month} महीना`, `month ${d.pregnancy_month}`],
    weight_kg: [`वज़न ${d.weight_kg} किलो`, `weight ${d.weight_kg} kg`],
  }[field];
  return { speak: `${v[0]} सुना। सही है?`, show: `${v[1]} suna. Sahi hai? / Heard ${v[1]}. Is that right?` };
}

/** "सुनीता देवी, सातवाँ महीना, BP 150 बाई 100, Hb 9, पैरों में सूजन। सही है?" */
export function buildReadBack(d: VisitDraft, nameHi?: string): Phrase {
  const hi: string[] = [], en: string[] = [];
  const name = nameHi ?? d.beneficiary_name;
  if (name) { hi.push(name); en.push(d.beneficiary_name ?? name); }
  const m = d.pregnancy_month;
  if (m !== null) { hi.push(`${ORDINAL_HI[m - 1] ?? m} महीना`); en.push(`${ORDINAL_EN[m - 1] ?? m} month`); }
  if (d.bp_systolic !== null || d.bp_diastolic !== null) {
    hi.push(`BP ${d.bp_systolic ?? '?'} बाई ${d.bp_diastolic ?? '?'}`);
    en.push(`BP ${d.bp_systolic ?? '?'}/${d.bp_diastolic ?? '?'}`);
  }
  if (d.hb !== null) { hi.push(`Hb ${d.hb}`); en.push(`Hb ${d.hb}`); }
  if (d.weight_kg !== null) { hi.push(`वज़न ${d.weight_kg} किलो`); en.push(`weight ${d.weight_kg} kg`); }
  for (const s of d.symptoms) { hi.push(SYMPTOM[s].hi); en.push(SYMPTOM[s].en); }
  if (d.medicines.length) { hi.push(`दवा ${d.medicines.join(', ')}`); en.push(`medicine ${d.medicines.join(', ')}`); }
  const vac = d.vaccines_given.filter((v) => v !== 'unknown');
  if (vac.length) { hi.push(`टीका ${vac.join(', ')}`); en.push(`vaccine ${vac.join(', ')}`); }
  return { speak: `${hi.join(', ')}। सही है?`, show: `${en.join(', ')}. Sahi hai? / Correct?` };
}

/** "रिकॉर्ड सेव हो गया। अगली जाँच 5 दिसंबर को।" */
export function savedPhrase(nextDue: string | null): Phrase {
  if (!nextDue) return { speak: 'रिकॉर्ड सेव हो गया।', show: 'Record save ho gaya. / Record saved.' };
  return {
    speak: `रिकॉर्ड सेव हो गया। अगली जाँच ${formatDateHi(nextDue)} को।`,
    show: `Record save ho gaya. Agli jaanch ${formatDateEn(nextDue)}. / Saved. Next check ${formatDateEn(nextDue)}.`,
  };
}

/** What is due, in Hindi and English: "रेखा के बच्चे का टीका" / "Rekha's baby: Penta 1". */
export function dueTask(b: Beneficiary, all: Beneficiary[]): Label {
  const parent = b.parentId ? all.find((p) => p.id === b.parentId) : undefined;
  const whoHi = b.kind === 'child' && parent ? `${first(parent.nameHi)} के बच्चे का` : `${first(b.nameHi)} का`;
  const whoEn = b.kind === 'child' && parent ? `${first(parent.name)}'s baby` : first(b.name);
  const reason = b.nextDueReason ?? '';
  const taskHi = { 'ANC follow-up': 'फॉलो-अप', 'New registration': 'रजिस्ट्रेशन', 'PNC visit': 'PNC विज़िट', 'Newborn check': 'जाँच' }[reason]
    ?? (b.kind === 'child' ? 'टीका' : 'फॉलो-अप');
  return { hi: `${whoHi} ${taskHi}`, en: `${whoEn}: ${reason || 'follow-up'}` };
}

export const isDue = (b: Beneficiary, today: string) => !!b.nextDueDate && b.nextDueDate <= today;

/** "आज तीन काम हैं: रेखा के बच्चे का टीका, सुनीता का फॉलो-अप, पूजा का रजिस्ट्रेशन।" */
export function buildBriefing(beneficiaries: Beneficiary[], today: string): Phrase {
  const due = beneficiaries.filter((b) => isDue(b, today))
    .sort((a, b) => (a.nextDueDate ?? '').localeCompare(b.nextDueDate ?? ''));
  if (!due.length) return { speak: 'आज कोई काम बाकी नहीं।', show: 'Aaj koi kaam baaki nahi. / Nothing due today.' };
  const tasks = due.map((b) => dueTask(b, beneficiaries));
  const n = due.length;
  return {
    speak: `आज ${countHi(n)} काम ${n === 1 ? 'है' : 'हैं'}: ${tasks.map((t) => t.hi).join(', ')}।`,
    show: `Aaj ${n} kaam: ${tasks.map((t) => t.en).join(', ')}. / ${n} task${n === 1 ? '' : 's'} today.`,
  };
}
