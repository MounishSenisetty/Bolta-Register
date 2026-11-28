// Fixed, human-written questions for the voice assistant (Hindi / English). No AI writes these,
// so they are identical every time (and their speech can be cached).
const ORD_HI = ['पहली', 'दूसरी', 'तीसरी', 'चौथी']
const ORD_EN = ['First', 'Second', 'Third', 'Fourth']

export function makePrompts(lang) {
  const t = (hi, en) => (lang === 'hi' ? hi : en)
  const unk = t('पता नहीं', 'not known')
  const preg = (s) => ({
    pregnant: t('गर्भवती', 'pregnant'), not_pregnant: t('गर्भवती नहीं', 'not pregnant'),
    postpartum: t('प्रसव के बाद', 'postpartum'), unknown: t('स्थिति पता नहीं', 'status unknown'),
  }[s || 'unknown'])

  return {
    // ---- general
    who: t('नमस्ते। किसकी विज़िट दर्ज करनी है? कृपया उनका नाम बताइए।', 'Hello. Whose visit do you want to record? Please say the name.'),
    didntHear: t('मुझे आवाज़ सुनाई नहीं दी। कृपया फिर से बोलिए।', 'I could not hear you. Please say it again.'),
    unclear: t('माफ़ कीजिए, मैं समझ नहीं पाई। कृपया फिर से बताइए।', 'Sorry, I did not understand. Please say it again.'),
    stopped: t('ठीक है, बंद कर रही हूँ।', 'Okay, stopping now.'),
    giveup: t('ठीक है, अब स्क्रीन से आगे बढ़ते हैं।', 'Okay, let us continue on the screen.'),
    // ---- choosing a person
    confirmPerson: (b) => t(`${b.name}, गाँव ${b.village || unk}, पति ${b.husband_guardian_name || unk}। क्या यही हैं?`,
      `${b.name}, village ${b.village || unk}, husband ${b.husband_guardian_name || unk}. Is this the right person?`),
    chooseOne: (list) => t(`इस नाम के ${list.length} लोग दर्ज हैं। ` + list.map((b, i) => `${ORD_HI[i]}: गाँव ${b.village || unk}, पति ${b.husband_guardian_name || unk}।`).join(' ') + ' कौन सी हैं? पहली या दूसरी बोलिए, या गाँव का नाम बताइए।',
      `${list.length} people have this name. ` + list.map((b, i) => `${ORD_EN[i]}: village ${b.village || unk}, husband ${b.husband_guardian_name || unk}.`).join(' ') + ' Which one? Say first or second, or say the village.'),
    chooseAgain: t('समझ नहीं आया। पहली या दूसरी बोलिए, या गाँव का नाम बताइए।', 'I did not get that. Say first or second, or say the village name.'),
    notFound: (name) => t(`${name} नाम से कोई दर्ज नहीं मिली। क्या मैं इन्हें नया दर्ज कर लूँ? हाँ या नहीं बताइए।`,
      `I could not find ${name} in the register. Shall I register them now? Say yes or no.`),
    askNameAgain: t('ठीक है। कृपया सही नाम फिर से बताइए।', 'Okay. Please say the name again.'),
    // ---- registering by voice
    askName: t('उनका पूरा नाम क्या है?', 'What is her full name?'),
    askAge: t('उनकी उम्र कितनी है?', 'How old is she?'),
    askHusband: t('उनके पति का नाम क्या है?', "What is her husband's name?"),
    askVillage: t('वे किस गाँव में रहती हैं?', 'Which village does she live in?'),
    askPregnant: t('क्या वे अभी गर्भवती हैं? हाँ या नहीं बताइए।', 'Is she pregnant now? Say yes or no.'),
    regSummary: (d) => t(`मैं ये दर्ज करने जा रही हूँ। नाम ${d.name}, उम्र ${d.age ?? unk}, पति ${d.husband_guardian_name || unk}, गाँव ${d.village || unk}, ${preg(d.pregnancy_status)}। क्या यह सही है? हाँ या नहीं बताइए।`,
      `I am about to register: name ${d.name}, age ${d.age ?? unk}, husband ${d.husband_guardian_name || unk}, village ${d.village || unk}, ${preg(d.pregnancy_status)}. Is this correct? Say yes or no.`),
    dupFound: (d) => t(`इसी नाम की ${d.name} पहले से दर्ज हैं, गाँव ${d.village || unk}, पति ${d.husband_guardian_name || unk}। क्या ये वही हैं? हाँ का मतलब वही हैं, नहीं का मतलब अलग व्यक्ति हैं।`,
      `${d.name} is already registered, village ${d.village || unk}, husband ${d.husband_guardian_name || unk}. Is this the same person? Yes means the same, no means a different person.`),
    registered: (name) => t(`${name} दर्ज हो गईं।`, `${name} has been registered.`),
    childUnsupported: t('बच्चों को बोलकर दर्ज नहीं कर सकती। कृपया फ़ॉर्म से दर्ज करें।', 'I cannot register children by voice. Please use the form.'),
    // ---- the visit
    visitOpen: (name) => t(`अब ${name} की विज़िट के बारे में बताइए। क्या देखा, ब्लड प्रेशर, कौन सा महीना, कोई तकलीफ़ — जो याद हो खुलकर बोलिए।`,
      `Now tell me about the visit to ${name}. What did you see, the blood pressure, the month, any problems. Speak freely.`),
    qVisitType: t('यह किस तरह की विज़िट थी? प्रसव-पूर्व जाँच, प्रसव के बाद की जाँच, टीकाकरण या कुछ और?', 'What kind of visit was this? Antenatal check, postnatal check, immunization or something else?'),
    qMonth: t('गर्भावस्था का कौन सा महीना चल रहा है?', 'Which month of pregnancy is she in?'),
    qBp: t('ब्लड प्रेशर कितना था? ऊपर का और नीचे का बताइए। नहीं नापा हो तो छोड़ो बोलिए।', 'What was the blood pressure? Say the upper and the lower number. Say skip if it was not measured.'),
    qHb: t('हीमोग्लोबिन जाँचा गया? कितना आया? नहीं जाँचा हो तो छोड़ो बोलिए।', 'Was hemoglobin checked? What was it? Say skip if it was not checked.'),
    qIfa: t('क्या वे आयरन की गोली ले रही हैं? हाँ या नहीं।', 'Is she taking the iron tablets? Yes or no.'),
    qVaccine: t('कौन सा टीका लगा?', 'Which vaccine was given?'),
    qSymptoms: t('क्या कोई तकलीफ़ है — चेहरे, हाथों या पैरों में सूजन, खून आना, तेज़ सिरदर्द, धुंधला दिखना या दौरे? हाँ या नहीं बताइए।',
      'Is there any problem: swelling of the face, hands or feet, bleeding, severe headache, blurred vision or fits? Say yes or no.'),
    qSymptomsWhich: t('कौन सी तकलीफ़ है? बताइए।', 'Which problem is it? Please tell me.'),
    // ---- check + save
    verify: (reason) => t(`${reason} क्या यही सही है? हाँ या नहीं बताइए।`, `${reason} Is this value correct? Say yes or no.`),
    openScreen: t('ठीक है। मैं रिकॉर्ड स्क्रीन पर खोल रही हूँ, वहाँ ठीक कर सकती हैं।', 'Okay. I am opening the record on the screen so you can correct it.'),
    confirmSave: t('क्या मैं इसे पुष्टि करके सेव कर दूँ? हाँ या नहीं बताइए।', 'Shall I confirm and save this visit? Say yes or no.'),
    saved: (high) => t('विज़िट सेव हो गई।' + (high ? ' ध्यान दें, खतरे का संकेत दर्ज हुआ है। ए.एन.एम. को अलर्ट दिखेगा।' : ''),
      'The visit has been saved.' + (high ? ' Please note a danger sign was recorded. The ANM can see the alert.' : '')),
    notSaved: t('ठीक है, मैंने सेव नहीं किया। रिकॉर्ड स्क्रीन पर खोल रही हूँ।', 'Okay, I have not saved it. Opening the record on the screen.'),
  }
}

/** Prompts that never change: pre-generated once and cached on the server. */
export function fixedPrompts(lang) {
  const P = makePrompts(lang)
  return [P.who, P.didntHear, P.unclear, P.chooseAgain, P.askName, P.askAge, P.askHusband, P.askVillage, P.askPregnant,
    P.qVisitType, P.qMonth, P.qBp, P.qHb, P.qIfa, P.qVaccine, P.qSymptoms, P.qSymptomsWhich, P.confirmSave, P.openScreen]
}
