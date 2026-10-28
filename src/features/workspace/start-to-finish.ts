/**
 * The workspace path from nothing to a shared proposal, as one list of
 * steps. Home renders it so a new user always sees where they are and the
 * single next thing to do.
 */

export interface JourneyState {
  /** False until the customers feature is available; the step is then left out. */
  customersEnabled: boolean;
  customerCount: number;
  projectCount: number;
  optionCount: number;
  calculatedCount: number;
  /** Where the next step of the most actionable option leads, once one exists. */
  continueHref?: string;
}

export interface JourneyStep {
  id: "customer" | "design" | "results";
  title: string;
  text: string;
  href: string;
  cta: string;
  done: boolean;
}

export function journeySteps(state: JourneyState): JourneyStep[] {
  const steps: JourneyStep[] = [
    {
      id: "customer",
      title: "Add your customer",
      text: "Who is this for? Name and phone are enough.",
      href: "/workspace/customers?new=1",
      cta: "Add a customer",
      // Optional: a workspace that already has projects has moved past it.
      done: state.customerCount > 0 || state.projectCount > 0,
    },
    {
      id: "design",
      title: "Design the system",
      // A project made elsewhere without an option is finished in the
      // assessment, which can add an option to it; otherwise the Design
      // studio creates the project and its first option in one go.
      ...(state.projectCount > 0 && state.optionCount === 0
        ? { text: "Your project has no design yet. Add power use, backup needs and equipment.", href: "/workspace/plan", cta: "Start the assessment" }
        : { text: "Draw the site, pick how power is used and see the savings. Save it as a project.", href: "/workspace/studio", cta: "Start a new design" }),
      done: state.optionCount > 0,
    },
    {
      id: "results",
      title: "Get results and a proposal",
      text: "Calculate the system, then share the report or proposal.",
      href: state.continueHref ?? "/workspace/projects",
      cta: "See results",
      done: state.calculatedCount > 0,
    },
  ];
  return state.customersEnabled ? steps : steps.filter((step) => step.id !== "customer");
}

/** The first step not yet done, or null once a result exists (the path has been walked). */
export function nextJourneyStep(steps: readonly JourneyStep[]): JourneyStep | null {
  if (steps.find((step) => step.id === "results")?.done) return null;
  return steps.find((step) => !step.done) ?? null;
}
