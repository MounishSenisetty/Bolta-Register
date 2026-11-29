// Zod schema for the AI's JSON. Imported by api/extract.ts, so no runtime imports from other src files here.
import { z } from 'zod';

const num = z.number().nullable(); // ranges are NOT checked here: "BP 510" must reach the confirm step
const symptom = z.enum([
  'swelling_feet', 'swelling_face_hands', 'bleeding', 'severe_headache', 'blurred_vision', 'fits',
  'fever', 'not_feeding', 'fast_breathing', 'dizziness', 'abdominal_pain',
  'foul_discharge', 'jaundice', 'chest_indrawing', 'cold_body', 'other',
]);

export const visitDraftSchema = z.object({
  beneficiary_name: z.string().nullable(),
  visit_type: z.enum(['ANC', 'PNC', 'newborn', 'immunization', 'other']).nullable(),
  pregnancy_month: num,
  bp_systolic: num,
  bp_diastolic: num,
  hb: num,
  weight_kg: num,
  symptoms: z.array(symptom),
  baby_weight_kg: num,
  baby_temp: num,
  baby_symptoms: z.array(symptom),
  medicines: z.array(z.string()),
  vaccines_given: z.array(z.string()),
  next_due_date: z.string().nullable(),
  notes: z.string().nullable(),
  missing_fields: z.array(z.string()),
});

/**
 * JSON Schema for Gemini's `responseJsonSchema`. The SDK lists the supported keywords (`anyOf`, `enum`, `type`, ...):
 * `$schema` is dropped and zod's `type: ["number", "null"]` is rewritten as `anyOf`, which is on that list.
 */
export function visitDraftJsonSchema(): Record<string, unknown> {
  const fix = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(fix);
    if (!node || typeof node !== 'object') return node;
    const { $schema: _drop, ...o } = node as Record<string, unknown>;
    const out = Object.fromEntries(Object.entries(o).map(([k, v]) => [k, fix(v)]));
    if (Array.isArray(out.type)) {
      const { type, ...rest } = out;
      return { anyOf: (type as string[]).map((t) => (t === 'null' ? { type: t } : { ...rest, type: t })) };
    }
    return out;
  };
  return fix(z.toJSONSchema(visitDraftSchema)) as Record<string, unknown>;
}
