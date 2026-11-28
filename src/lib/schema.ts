// Zod schema for the AI's JSON. Imported by api/extract.ts, so no runtime imports from other src files here.
import { z } from 'zod';

const num = z.number().nullable(); // ranges are NOT checked here: "BP 510" must reach the confirm step

export const visitDraftSchema = z.object({
  beneficiary_name: z.string().nullable(),
  visit_type: z.enum(['ANC', 'PNC', 'newborn', 'immunization', 'other']).nullable(),
  pregnancy_month: num,
  bp_systolic: num,
  bp_diastolic: num,
  hb: num,
  weight_kg: num,
  symptoms: z.array(z.enum([
    'swelling_feet', 'swelling_face_hands', 'bleeding', 'severe_headache', 'blurred_vision', 'fits',
    'fever', 'not_feeding', 'fast_breathing', 'dizziness', 'abdominal_pain', 'other',
  ])),
  medicines: z.array(z.string()),
  vaccines_given: z.array(z.string()),
  next_due_date: z.string().nullable(),
  notes: z.string().nullable(),
  missing_fields: z.array(z.string()),
});

/** JSON Schema for Gemini's `responseJsonSchema` (the `$schema` key is not a supported property). */
export function visitDraftJsonSchema(): Record<string, unknown> {
  const { $schema: _drop, ...rest } = z.toJSONSchema(visitDraftSchema) as Record<string, unknown>;
  return rest;
}
