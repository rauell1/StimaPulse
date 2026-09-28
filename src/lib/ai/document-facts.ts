import type { z } from "zod";
import type { documentSchema } from "./document-schema";

/** Require source evidence for a completion date: a proposal deadline is not one. */
export function validateDocumentFacts(input: z.infer<typeof documentSchema>, source: string) {
  const result = { ...input, openQuestions: [...input.openQuestions] };
  const normalize = (value: string) => value.replace(/\s+/g, " ").trim().toLowerCase();
  const quote = normalize(input.completionDateSourceQuote ?? "");
  if (input.requiredCompletionDate && (
    !quote || !normalize(source).includes(quote)
    || !/\b(completion|commissioning|handover|delivery|complete(?:d)?)\b/.test(quote)
    || /\b(bid|proposal|tender|submission|site visit)\b/.test(quote)
    || input.requiredCompletionDate === input.bidSubmissionDate
  )) {
    result.requiredCompletionDate = null;
    result.completionDateSourceQuote = null;
    result.openQuestions.push("Confirm the works completion date; the extracted date lacks an unambiguous completion-date source.");
  }
  return result;
}
