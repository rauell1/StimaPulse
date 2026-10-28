import { describe, expect, it } from "vitest";
import { journeySteps, nextJourneyStep } from "./start-to-finish";

const empty = { customersEnabled: true, customerCount: 0, projectCount: 0, optionCount: 0, calculatedCount: 0 };

describe("start to finish journey", () => {
  it("starts a new workspace at adding a customer", () => {
    const steps = journeySteps(empty);
    expect(steps.map((step) => step.id)).toEqual(["customer", "design", "results"]);
    expect(nextJourneyStep(steps)?.id).toBe("customer");
  });

  it("moves on as each step is done", () => {
    const design = nextJourneyStep(journeySteps({ ...empty, customerCount: 1 }));
    expect(design?.id).toBe("design");
    expect(design?.href).toBe("/workspace/studio");
    const results = nextJourneyStep(journeySteps({ ...empty, customerCount: 1, projectCount: 1, optionCount: 1, continueHref: "/workspace/projects/abc" }));
    expect(results?.id).toBe("results");
    expect(results?.href).toBe("/workspace/projects/abc");
  });

  it("is finished once something has been calculated", () => {
    expect(nextJourneyStep(journeySteps({ customersEnabled: true, customerCount: 1, projectCount: 1, optionCount: 1, calculatedCount: 1 }))).toBeNull();
  });

  it("never sends a workspace with projects back to add a customer", () => {
    const design = nextJourneyStep(journeySteps({ ...empty, projectCount: 2 }));
    expect(design?.id).toBe("design");
    // Projects without a design finish in the assessment, which adds an option to them.
    expect(design?.href).toBe("/workspace/plan");
    expect(nextJourneyStep(journeySteps({ ...empty, projectCount: 2, optionCount: 1, calculatedCount: 1 }))).toBeNull();
  });

  it("leaves out the customer step until customers are available", () => {
    const steps = journeySteps({ ...empty, customersEnabled: false });
    expect(steps.map((step) => step.id)).toEqual(["design", "results"]);
    expect(nextJourneyStep(steps)?.id).toBe("design");
  });
});
