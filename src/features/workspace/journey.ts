import { nextStepFor, type ScenarioNextStep } from "./next-step";

/**
 * The one path every project follows, named the same way on every page:
 * Home, the project cards, the project pages and the Design studio.
 *
 *   1 Design    draw the site and shape the system (Design studio)
 *   2 Details   optional: fine-tune every input (full assessment)
 *   3 Results   the final calculation with confirmed prices
 *   4 Proposal  the document for the client, board or lender
 *   5 Quotes    supplier quotes on the same equipment list
 */
export const JOURNEY_STAGES = [
  { id: "design", label: "Design", hint: "Site, power use and system" },
  { id: "details", label: "Details", hint: "Fine-tune engineering inputs" },
  { id: "results", label: "Results", hint: "The final calculation" },
  { id: "proposal", label: "Proposal", hint: "For the client" },
  { id: "quotes", label: "Quotes", hint: "From suppliers" },
] as const;

export type JourneyStageId = (typeof JOURNEY_STAGES)[number]["id"];
export type JourneyStageState = "done" | "current" | "optional" | "todo";

export interface JourneyPosition {
  /** The stage the project is at now. */
  current: JourneyStageId;
  states: Record<JourneyStageId, JourneyStageState>;
  /** The one thing to do next, in plain words. */
  next: { label: string; href: string } | null;
  /** A plain status line, e.g. "Results ready". */
  status: string;
}

export function journeyHrefs(scenarioId: string, proposalRunId: string | null): Record<JourneyStageId, string | null> {
  return {
    design: `/workspace/studio?scenario=${scenarioId}`,
    details: `/workspace/projects/${scenarioId}/assessment`,
    results: proposalRunId ? `/workspace/projects/${scenarioId}/report/${proposalRunId}` : `/workspace/projects/${scenarioId}#calculate`,
    proposal: proposalRunId ? `/workspace/projects/${scenarioId}/proposal/${proposalRunId}` : null,
    quotes: `/workspace/decisions?section=procurement&scenario=${scenarioId}`,
  };
}

/** Where a saved option stands on the journey, from the same rule the rest of the workspace uses. */
export function journeyPosition(scenario: Parameters<typeof nextStepFor>[0]): JourneyPosition {
  return positionFor(scenario.id, nextStepFor(scenario));
}

export function positionFor(scenarioId: string, step: ScenarioNextStep): JourneyPosition {
  switch (step.kind) {
    case "review-recommendation":
      return {
        current: "proposal",
        states: { design: "done", details: "optional", results: "done", proposal: "current", quotes: "todo" },
        next: { label: "Open the proposal", href: step.proposal.href },
        status: "Results ready",
      };
    case "calculation-in-progress":
      return {
        current: "results",
        states: { design: "done", details: "optional", results: "current", proposal: "todo", quotes: "todo" },
        next: { label: "See the progress", href: `/workspace/projects/${scenarioId}` },
        status: "Calculating the results",
      };
    case "continue-assessment":
      return {
        current: "results",
        states: { design: "done", details: "optional", results: "current", proposal: "todo", quotes: "todo" },
        next: { label: "Calculate the results", href: `/workspace/projects/${scenarioId}#calculate` },
        status: "Designed, not calculated yet",
      };
  }
}
