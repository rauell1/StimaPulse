import { describe, expect, it } from "vitest";
import { annualizePreviewInputs } from "./annualize-preview";
import { baseFixture } from "./engine/fixtures";
import { optimizeAnnualSystem } from "./optimizer";

describe("annual system optimization", () => {
  it("ranks feasible candidates ahead of rejected candidates and explains constraints", () => {
    const result = optimizeAnnualSystem(annualizePreviewInputs(baseFixture()), {
      objective: "balanced",
      maximumCapexMinor: 2_000_000,
      minimumRenewableFrac: 0.1,
      maximumUnservedKwh: 0,
      pvCandidatesKwp: [0, 6],
      batteryCandidatesKwh: [0, 10],
      inverterCandidatesKw: [5],
      cost: {
        pvMinorPerKwp: 100_000,
        batteryMinorPerKwh: 50_000,
        inverterMinorPerKw: 20_000,
        fixedMinor: 100_000,
      },
    });
    expect(result).toHaveLength(4);
    expect(result[0].rank).toBe(1);
    expect(result[0].feasible).toBe(true);
    expect(result.at(-1)?.bindingConstraints.length).toBeGreaterThan(0);
  });
});
