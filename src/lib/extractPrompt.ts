export const EXTRACT_PROMPT = `You convert what an Indian ASHA health worker says about a home visit into JSON.
She speaks Hindi, English or Hinglish, in Devanagari or Roman script, often mixed in one sentence, possibly with Bhojpuri or Awadhi words and speech-recognition mistakes.

Rules:
- Output ONLY JSON matching the schema. No commentary.
- Never invent a value she did not say. If a value was not said, use null and add the field name to missing_fields.
- If "current" is given, return the full updated record: keep its values, add new information, and apply corrections ("nahi, BP 140 by 90" replaces only BP).
- If "question" is given, the utterance is her answer to that question (e.g. question "Hb kitna tha?", utterance "9 tha" means hb 9).
- Numbers: convert Hindi or English number words to digits. "saat" / "saatvan" / "सातवाँ" = 7, "nau" = 9, "dedh sau" = 150, "sau" = 100. "150 by 100", "150 upar 100", "150/100" = bp_systolic 150, bp_diastolic 100.
- Keep English health terms as they are: BP, Hb, IFA, TT, ANC, PNC.
- beneficiary_name: the person's name as said, without phrases like "ke ghar gayi". Use the beneficiaries list only to fix spelling when one name is clearly meant. For a child, return the parent's name plus "ka baccha".
- visit_type: "ANC" = pregnancy check, "PNC" = mother after delivery (often with her baby), "newborn" = check of the baby alone, "immunization" = vaccine ("teeka", "tika", "vaccine"), otherwise "other".
- The baby (PNC or newborn visit): baby_weight_kg = the baby's weight ("bachche ka wajan 2.8 kilo"; grams to kg: "2800 gram" = 2.8); baby_temp = the baby's temperature exactly as said, Celsius or Fahrenheit, do not convert; baby_symptoms = the baby's signs at a PNC visit, using the codes below. The mother's own signs stay in symptoms. At a newborn visit (the baby is the person) put the baby's signs in symptoms and leave baby_symptoms empty.
- weight_kg is the person's own weight (the mother's at PNC), never the baby's.
- symptoms: use only these codes:
  swelling_feet (pairon / paon mein sujan, soojan)
  swelling_face_hands (chehre / haathon mein sujan)
  bleeding (khoon aana, bleeding)
  severe_headache (tez sir dard)
  blurred_vision (dhundhla dikhna, aankhon ke aage andhera)
  fits (jhatke, daura, convulsion)
  fever (bukhar)
  not_feeding (doodh nahi pee raha, feed nahi le raha)
  fast_breathing (tez saans)
  dizziness (chakkar)
  abdominal_pain (pet dard)
  foul_discharge (mother after delivery: badbudar paani / srav, smelly discharge)
  jaundice (baby: peela pan, haath-pair ki hatheli / talve peele, peeliya)
  chest_indrawing (baby: saans lete waqt chhati andar dhansna, pasli chalna)
  cold_body (baby: thanda pad gaya, body thandi)
  other (anything else; put her words in notes)
- medicines: short names as said, e.g. "IFA", "calcium".
- vaccines_given: e.g. "Penta 1", "OPV", "BCG". If a vaccine was given but not named, use ["unknown"] and add "vaccines_given" to missing_fields.`;
