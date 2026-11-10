/**
 * Shared "what should the user do next" decision for a saved scenario.
 * The scenario detail page and the projects card grid both render their
 * primary action from this resolver so the two surfaces can never disagree
 * about what a scenario's run state implies: no finished run with outputs
 * means the assessment is unfinished; a successful run with outputs means
 * the recommendation (and its proposal) is ready to review.
 */

export type ScenarioNextStep =
  | {
      kind: "continue-assessment";
      label: "Continue in Studio" | "Continue assessment";
      /** Resume the guided sizing for this scenario. */
      href: string;
    }
  | {
      kind: "review-recommendation";
      label: "Review recommendation";
      /** Open the project page scrolled to the recommendation. */
      href: string;
      proposal: {
        label: "Open proposal";
        href: string;
      };
    }
  | {
      kind: "calculation-in-progress";
      label: "Calculation in progress";
      /** Open the project page where the run's status and cancel control live. */
      href: string;
    };

export function nextStepFor(scenario: {
  id: string;
  latestRun: { id: string; hasOutputs: boolean } | null;
  hasInFlightRun?: boolean;
}): ScenarioNextStep {
  // A queued/running authoritative run is what is happening next: any
  // stored recommendation is being recomputed, so neither resuming the
  // assessment nor reviewing stale outputs is the right step.
  if (scenario.hasInFlightRun) {
    return {
      kind: "calculation-in-progress",
      label: "Calculation in progress",
      href: `/workspace/projects/${scenario.id}`,
    };
  }
  const run = scenario.latestRun;
  if (!run || !run.hasOutputs) {
    return {
      kind: "continue-assessment",
      label: "Continue in Studio",
      href: `/workspace/studio?scenario=${scenario.id}`,
    };
  }
  return {
    kind: "review-recommendation",
    label: "Review recommendation",
    href: `/workspace/projects/${scenario.id}`,
    proposal: {
      label: "Open proposal",
      href: `/workspace/projects/${scenario.id}/proposal/${run.id}`,
    },
  };
}

/**
 * Relative urgency used to pick the org-level hero: an in-flight
 * authoritative calculation is the most actionable (the user is waiting on
 * it), then unfinished assessment work, then a ready recommendation.
 */
export function actionabilityRank(step: ScenarioNextStep): number {
  switch (step.kind) {
    case "calculation-in-progress":
      return 3;
    case "continue-assessment":
      return 2;
    case "review-recommendation":
      return 1;
  }
}

/**
 * Orders scenarios so the most actionable comes first: higher actionability
 * tier, then most recently active within the tier. Use it as an
 * Array.prototype.sort comparator.
 */
export function compareActionability(
  a: { step: ScenarioNextStep; lastActiveAt: number },
  b: { step: ScenarioNextStep; lastActiveAt: number },
): number {
  const byRank = actionabilityRank(b.step) - actionabilityRank(a.step);
  if (byRank !== 0) return byRank;
  return b.lastActiveAt - a.lastActiveAt;
}

/**
 * How a next step is presented on Home (the hero and the recent options
 * list): at most one primary action, at most one secondary link, and a
 * plain status. An in-flight calculation is never offered as a button; it
 * is a status with a link to the option.
 */
export interface NextStepPresentation {
  /** Short status shown next to the option. */
  status: string;
  /** The single primary action, when the user has something to do. */
  primary: { label: string; href: string } | null;
  /** At most one secondary link. */
  secondary: { label: string; href: string } | null;
}

export function presentNextStep(step: ScenarioNextStep): NextStepPresentation {
  switch (step.kind) {
    case "calculation-in-progress":
      return {
        status: "Calculation in progress",
        primary: null,
        secondary: { label: "Open option", href: step.href },
      };
    case "continue-assessment":
      return {
        status: "Not calculated yet",
        primary: { label: step.label, href: step.href },
        secondary: null,
      };
    case "review-recommendation":
      return {
        status: "Results ready",
        primary: { label: step.label, href: step.href },
        secondary: { label: step.proposal.label, href: step.proposal.href },
      };
  }
}
