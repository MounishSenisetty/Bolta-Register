export type VisitType = 'ANC' | 'PNC' | 'newborn' | 'immunization' | 'other';
export type Symptom =
  | 'swelling_feet' | 'swelling_face_hands' | 'bleeding' | 'severe_headache'
  | 'blurred_vision' | 'fits' | 'fever' | 'not_feeding' | 'fast_breathing'
  | 'dizziness' | 'abdominal_pain'
  // after delivery / newborn (HBNC)
  | 'foul_discharge' | 'jaundice' | 'chest_indrawing' | 'cold_body'
  | 'other';

export interface Beneficiary {
  id: string;
  name: string;            // Roman, e.g. "Sunita Devi"
  nameHi: string;          // Devanagari, for speech
  husbandName: string;
  husbandNameHi: string;
  kind: 'pregnant' | 'mother' | 'child';
  parentId?: string;       // child -> mother
  village: string;
  pregnancyMonth?: number;
  dob?: string;            // child: date of birth (vaccine schedule)
  deliveryDate?: string;   // mother: delivery date (HBNC home-visit schedule)
  vaccinesGiven?: { name: string; date: string }[]; // child: doses given, names as in schedule.ts
  nextDueDate?: string;    // ISO date
  nextDueReason?: string;  // e.g. "ANC follow-up", "Penta 1"
  highRisk?: boolean;
}

export interface VisitDraft {
  beneficiary_name: string | null;
  visit_type: VisitType | null;
  pregnancy_month: number | null;
  bp_systolic: number | null;
  bp_diastolic: number | null;
  hb: number | null;
  weight_kg: number | null;
  symptoms: Symptom[];
  // the newborn, at a PNC or newborn visit
  baby_weight_kg: number | null;
  baby_temp: number | null;       // as said: Celsius or Fahrenheit (code tells them apart)
  baby_symptoms: Symptom[];       // the baby's signs at a PNC visit (at a newborn visit they are in `symptoms`)
  medicines: string[];
  vaccines_given: string[];
  next_due_date: string | null;
  notes: string | null;
  missing_fields: string[];
}

export interface Visit extends VisitDraft {
  id: string;
  beneficiaryId: string;
  createdAt: string;
  rawUtterances: string[];
  confirmed: boolean;
  dangerReasons: string[];
  childId?: string;        // PNC visit: the baby checked along with the mother
}

export interface Alert {
  id: string;
  visitId: string;
  beneficiaryId: string;
  reasons: string[];
  createdAt: string;
  unconfirmed: boolean;
  seen: boolean;
}

export interface PendingItem {
  utterance: string;
  createdAt: string;
  visitId?: string; // set when an unconfirmed danger alert was already raised for this visit
}

/** 'ai' = Gemini extracted it; 'basic' = the built-in parser did (no key, or Gemini unavailable). */
export type ExtractMode = 'ai' | 'basic';

/** What the client sends to /api/extract. `question`/`askedField` describe the prompt she was answering, if any. */
export interface ExtractRequest {
  utterance: string;
  question?: string;
  askedField?: AskField;
  current?: VisitDraft;
  beneficiaries: { id: string; name: string; husbandName: string }[];
}

export const emptyDraft = (): VisitDraft => ({
  beneficiary_name: null, visit_type: null, pregnancy_month: null, bp_systolic: null, bp_diastolic: null,
  hb: null, weight_kg: null, symptoms: [], baby_weight_kg: null, baby_temp: null, baby_symptoms: [], medicines: [], vaccines_given: [], next_due_date: null,
  notes: null, missing_fields: [],
});

/** Required fields the app can ask for by voice. 'bp' means systolic + diastolic together. */
export type AskField = 'beneficiary_name' | 'pregnancy_month' | 'bp' | 'hb' | 'vaccines_given' | 'baby_weight_kg';
