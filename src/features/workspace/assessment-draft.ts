import { z } from "zod";
import { planDraftSchema } from "./plan-draft";

export const draftKeySchema = z.string().regex(/^(new|scenario):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
export const assessmentDraftValueSchema = z.object({
  draft: planDraftSchema,
  siteId: z.string().uuid(),
  name: z.string().max(200), // An unfinished assessment may not have a name yet.
  step: z.number().int().min(0).max(2),
}).strict();
export const draftWriteSchema = z.object({
  key: draftKeySchema,
  revision: z.number().int().min(0).max(2_000_000_000),
  value: assessmentDraftValueSchema,
}).strict();
export type AssessmentDraftValue = z.infer<typeof assessmentDraftValueSchema>;

export function serializeAssessmentDraft(value: AssessmentDraftValue): string {
  const ordered = (input: unknown): unknown => Array.isArray(input) ? input.map(ordered)
    : input && typeof input === "object" ? Object.fromEntries(Object.entries(input).sort(([a],[b]) => a.localeCompare(b)).map(([key,item]) => [key,ordered(item)])) : input;
  return JSON.stringify(ordered(value));
}
