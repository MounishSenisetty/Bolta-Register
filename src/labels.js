// Fixed, human-written Hindi/English labels (not machine-translated at run time).

export const VISIT_TYPES = {
  ANC: { hi: 'प्रसव-पूर्व जाँच (ANC)', en: 'ANC check' },
  PNC: { hi: 'प्रसव के बाद जाँच (PNC)', en: 'PNC check' },
  IMMUNIZATION: { hi: 'टीकाकरण', en: 'Immunization' },
  NEWBORN: { hi: 'नवजात की जाँच', en: 'Newborn check' },
  HOME_VISIT: { hi: 'घर की विज़िट', en: 'Home visit' },
  OTHER: { hi: 'अन्य', en: 'Other' },
}

export const SYMPTOMS = {
  swelling_face: { hi: 'चेहरे पर सूजन', en: 'Swelling of face' },
  swelling_hands: { hi: 'हाथों में सूजन', en: 'Swelling of hands' },
  swelling_feet: { hi: 'पैरों में सूजन', en: 'Swelling of feet' },
  bleeding: { hi: 'रक्तस्राव', en: 'Bleeding' },
  severe_headache: { hi: 'तेज़ सिरदर्द', en: 'Severe headache' },
  blurred_vision: { hi: 'धुंधला दिखना', en: 'Blurred vision' },
  convulsions: { hi: 'दौरे / झटके', en: 'Convulsions / fits' },
  newborn_not_feeding: { hi: 'नवजात दूध नहीं पी रहा', en: 'Newborn not feeding' },
  newborn_fever: { hi: 'नवजात को बुखार', en: 'Newborn fever' },
  newborn_fast_breathing: { hi: 'नवजात की तेज़ साँस', en: 'Newborn fast breathing' },
}

export const FIELDS = {
  beneficiary: { hi: 'लाभार्थी', en: 'beneficiary' },
  visit_type: { hi: 'विज़िट का प्रकार', en: 'visit type' },
  pregnancy_month: { hi: 'गर्भावस्था का महीना', en: 'pregnancy month' },
  blood_pressure: { hi: 'ब्लड प्रेशर', en: 'blood pressure' },
  hemoglobin: { hi: 'हीमोग्लोबिन', en: 'hemoglobin' },
  vaccine_name: { hi: 'टीके का नाम', en: 'vaccine name' },
  weight_kg: { hi: 'वज़न', en: 'weight' },
}

export const CONF_STATUS = {
  draft: { hi: 'मसौदा', en: 'Draft' },
  incomplete: { hi: 'अधूरा', en: 'Incomplete' },
  pending_confirmation: { hi: 'पुष्टि बाकी', en: 'Pending confirmation' },
  confirmed: { hi: 'पुष्टि हो गई', en: 'Confirmed' },
}

export const ALERT_STATUS = {
  provisional: { hi: 'अनंतिम (अपुष्ट)', en: 'PROVISIONAL' },
  confirmed: { hi: 'पुष्ट अलर्ट', en: 'CONFIRMED ALERT' },
  reviewed: { hi: 'समीक्षित', en: 'REVIEWED' },
  resolved: { hi: 'निपटाया गया', en: 'RESOLVED' },
}

export const REFERRAL_STATUS = {
  initiated: { hi: 'शुरू किया गया', en: 'initiated' },
  in_transit: { hi: 'रास्ते में', en: 'in transit' },
  reached_facility: { hi: 'अस्पताल पहुँचे', en: 'reached facility' },
  admitted: { hi: 'भर्ती हुए', en: 'admitted' },
  completed: { hi: 'पूरा हुआ', en: 'completed' },
  cancelled: { hi: 'रद्द', en: 'cancelled' },
}

export const INCENTIVE_STATUS = {
  recorded: { hi: 'दर्ज', en: 'recorded' },
  claimed: { hi: 'दावा किया', en: 'claimed' },
  approved: { hi: 'स्वीकृत', en: 'approved' },
  paid: { hi: 'भुगतान हुआ', en: 'paid' },
  rejected: { hi: 'अस्वीकृत', en: 'rejected' },
}

export const PREGNANCY = {
  unknown: { hi: 'पता नहीं', en: 'Unknown' },
  pregnant: { hi: 'गर्भवती', en: 'Pregnant' },
  postpartum: { hi: 'प्रसव के बाद', en: 'Postpartum' },
  not_pregnant: { hi: 'गर्भवती नहीं', en: 'Not pregnant' },
}

// Hindi versions of API error messages, keyed by error code. English message is always shown too.
export const ERROR_HI = {
  network: 'सर्वर से संपर्क नहीं हो पा रहा। इंटरनेट जाँचकर फिर कोशिश करें।',
  not_configured: 'ऐप सही से सेट नहीं है (सर्वर का पता नहीं मिला)।',
  gemini_not_configured: 'सर्वर पर जानकारी निकालने की सुविधा (Gemini की) सेट नहीं है।',
  gemini_error: 'जानकारी निकालने वाली सेवा अभी जवाब नहीं दे रही। कुछ देर बाद फिर कोशिश करें। कुछ भी सेव नहीं हुआ।',
  invalid_extraction: 'सेवा ने गलत ढंग का जवाब दिया, इसलिए उसे नहीं माना गया। कुछ भी सेव नहीं हुआ। फिर कोशिश करें।',
  deepgram_not_configured: 'सर्वर पर आवाज़ की सुविधा सेट नहीं है।',
  deepgram_error: 'आवाज़ की सेवा अभी जवाब नहीं दे रही। फिर कोशिश करें, या टाइप करें।',
  no_speech_detected: 'आवाज़ सुनाई नहीं दी। माइक के पास साफ़ बोलकर फिर कोशिश करें।',
  tts_unverified: 'हिंदी आवाज़ की जाँच पूरी नहीं हुई, इसलिए सुनाई नहीं गई। कृपया स्क्रीन पर पढ़ें।',
  audio_too_large: 'रिकॉर्डिंग बहुत बड़ी है। छोटी रिकॉर्डिंग करें।',
  unsupported_media_type: 'यह फ़ाइल आवाज़ की रिकॉर्डिंग नहीं है।',
  possible_duplicate: 'इस नाम का लाभार्थी पहले से है। पहले जाँच लें।',
  beneficiary_unresolved: 'पुष्टि से पहले चुनें कि यह विज़िट किसकी है।',
  needs_verification: 'कुछ मान संदिग्ध हैं। उन्हें ठीक करें या "सही है" दबाएँ, फिर पुष्टि करें।',
  confirmation_required: 'पुष्टि करना ज़रूरी है।',
  clarification_limit: 'ज़्यादा से ज़्यादा 2 बार सवाल पूछे जा सकते हैं। बाकी जानकारी सीधे भरें।',
  already_finalized: 'यह विज़िट पहले ही सेव हो चुकी है।',
  validation_error: 'दी गई जानकारी सही नहीं है। जाँचकर फिर कोशिश करें।',
  internal_error: 'सर्वर पर कुछ गड़बड़ हुई। कुछ देर बाद फिर कोशिश करें।',
}
