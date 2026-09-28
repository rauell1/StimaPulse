import { expect, it } from "vitest";
import { documentSchema } from "./document-schema";
import { validateDocumentFacts } from "./document-facts";
const base = documentSchema.parse({ projectSummary: "EV charging", technicalRequirements: [], commercialRequirements: [], deliverables: [], constraints: [], datesAndDeadlines: [], contacts: [], openQuestions: [] });
it("does not mistake a proposal deadline for completion", () => {
  const quote = "The Proposal shall be submitted no later than 7th September 2026.";
  const result = validateDocumentFacts({ ...base, requiredCompletionDate: "2026-09-07", completionDateSourceQuote: quote }, quote);
  expect(result.requiredCompletionDate).toBeNull();
  expect(result.openQuestions).toHaveLength(1);
});
it("rejects invented source evidence", () => {
  expect(validateDocumentFacts({ ...base, requiredCompletionDate: "2026-11-01", completionDateSourceQuote: "Completion by 1 November 2026." }, "No completion date given.").requiredCompletionDate).toBeNull();
});
it("preserves an explicit completion date and its source", () => {
  const quote = "Commissioning shall be completed by 1 November 2026.";
  expect(validateDocumentFacts({ ...base, requiredCompletionDate: "2026-11-01", completionDateSourceQuote: quote }, quote).requiredCompletionDate).toBe("2026-11-01");
});
