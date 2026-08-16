import { describe, expect, it } from "vitest";
import { annualizePreviewInputs } from "./annualize-preview";
import { baseFixture } from "./engine/fixtures";
import { balancedWeightsError, balancedWeightRatio, balancedWeightsFromRatios, clampBalancedWeights, costSensitivityAnalysis, DEFAULT_BALANCED_WEIGHTS, evaluateConfiguration, MAX_BALANCED_WEIGHT, MAX_BALANCED_WEIGHT_RATIO, objectiveScore, objectiveWeightings, optimizationProblemSchema, optimizeAnnualSystem, rerunProblem } from "./optimizer";

const PROBLEM = optimizationProblemSchema.parse({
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

describe("annual system optimization", () => {
  it("ranks feasible candidates ahead of rejected candidates and explains constraints", () => {
    const result = optimizeAnnualSystem(annualizePreviewInputs(baseFixture()), PROBLEM);
    expect(result).toHaveLength(4);
    expect(result[0].rank).toBe(1);
    expect(result[0].feasible).toBe(true);
    expect(result.at(-1)?.bindingConstraints.length).toBeGreaterThan(0);
  });

  it("re-ranks the frontier under scaled unit costs", () => {
    const base = annualizePreviewInputs(baseFixture());
    const candidates = optimizeAnnualSystem(base, PROBLEM);
    const sensitivity = costSensitivityAnalysis(base, PROBLEM, candidates, 3);

    expect(sensitivity.map((scenario) => scenario.label)).toEqual([
      "Costs -20%",
      "Base costs",
      "Costs +20%",
    ]);
    expect(sensitivity[0].rankings.length).toBeGreaterThan(0);

    // At base costs the re-ranking reproduces the stored search's winner.
    expect(sensitivity[1].rankings[0]?.id).toBe(candidates[0].id);

    // The same design costs more with dearer capital.
    const dearTop = sensitivity[2].rankings[0];
    const cheapEquivalent = sensitivity[0].rankings.find(
      (ranking) => ranking.id === dearTop?.id,
    );
    expect(cheapEquivalent).toBeDefined();
    expect(cheapEquivalent!.capexMinor).toBeLessThan(dearTop!.capexMinor);
  });

  it("honors tuned balanced weights in scoring and weightings", () => {
    const weights = { lifecycleCost: 2, renewableShortfall: 3, unserved: 4 };
    expect(objectiveWeightings("balanced", weights).map((c) => c.weight)).toEqual([2, 3, 4]);

    const base = annualizePreviewInputs(baseFixture());
    const evaluation = evaluateConfiguration(base, PROBLEM, 6, 10, 5);
    expect(objectiveScore("balanced", evaluation.result, weights)).not.toBe(
      objectiveScore("balanced", evaluation.result),
    );
  });

  it("rerunProblem inherits the search design but takes the new objective and weights", () => {
    const rerun = rerunProblem(PROBLEM, "lowest-emissions");
    expect(rerun.pvCandidatesKwp).toEqual(PROBLEM.pvCandidatesKwp);
    expect(rerun.batteryCandidatesKwh).toEqual(PROBLEM.batteryCandidatesKwh);
    expect(rerun.inverterCandidatesKw).toEqual(PROBLEM.inverterCandidatesKw);
    expect(rerun.maximumCapexMinor).toBe(PROBLEM.maximumCapexMinor);
    expect(rerun.minimumRenewableFrac).toBe(PROBLEM.minimumRenewableFrac);
    expect(rerun.maximumUnservedKwh).toBe(PROBLEM.maximumUnservedKwh);
    expect(rerun.cost).toEqual(PROBLEM.cost);
    expect(rerun.objective).toBe("lowest-emissions");
    expect(rerun.weights).toEqual(DEFAULT_BALANCED_WEIGHTS);
  });

  it("rerunProblem keeps tuned balanced weights", () => {
    const rerun = rerunProblem(PROBLEM, "balanced", {
      lifecycleCost: 2,
      renewableShortfall: 3,
      unserved: 4,
    });
    expect(rerun.objective).toBe("balanced");
    expect(rerun.weights).toEqual({ lifecycleCost: 2, renewableShortfall: 3, unserved: 4 });
  });

  it("rerunProblem rejects an invalid objective", () => {
    expect(() => rerunProblem(PROBLEM, "not-an-objective")).toThrow();
  });

  it("clamps balanced weights above the bound and rejects negatives", () => {
    const clamped = optimizationProblemSchema.parse({
      ...PROBLEM,
      weights: { lifecycleCost: 1e300, renewableShortfall: 1e15, unserved: 1e12 },
    });
    expect(clamped.weights.lifecycleCost).toBe(MAX_BALANCED_WEIGHT);
    expect(clamped.weights.renewableShortfall).toBe(MAX_BALANCED_WEIGHT);
    expect(clamped.weights.unserved).toBe(1e12);

    expect(() =>
      optimizationProblemSchema.parse({
        ...PROBLEM,
        weights: { lifecycleCost: -1, renewableShortfall: 1, unserved: 1 },
      }),
    ).toThrow();
  });

  it("clampBalancedWeights clamps over-cap fields and reports the changes", () => {
    const { weights, changes } = clampBalancedWeights({
      lifecycleCost: 1e300,
      renewableShortfall: 1e15,
      unserved: 1e12,
    });
    expect(weights.lifecycleCost).toBe(MAX_BALANCED_WEIGHT);
    expect(weights.renewableShortfall).toBe(MAX_BALANCED_WEIGHT);
    expect(weights.unserved).toBe(1e12);
    expect(changes).toEqual([
      { field: "lifecycleCost", from: 1e300, to: MAX_BALANCED_WEIGHT },
    ]);
  });

  it("clampBalancedWeights passes in-range weights through untouched", () => {
    const { weights, changes } = clampBalancedWeights({
      lifecycleCost: 2,
      renewableShortfall: 3,
      unserved: 4,
    });
    expect(weights).toEqual({ lifecycleCost: 2, renewableShortfall: 3, unserved: 4 });
    expect(changes).toEqual([]);
  });

  it("balancedWeightsError flags over-cap and invalid ratios, null when in range", () => {
    expect(
      balancedWeightsError({ lifecycleCost: 1e300, renewableShortfall: 1, unserved: 1 }),
    ).toMatch(/must not exceed/);
    expect(
      balancedWeightsError({ lifecycleCost: -1, renewableShortfall: 1, unserved: 1 }),
    ).toMatch(/zero or more/);
    expect(
      balancedWeightsError({ lifecycleCost: Number.NaN, renewableShortfall: 1, unserved: 1 }),
    ).toMatch(/zero or more/);
    expect(
      balancedWeightsError({
        lifecycleCost: MAX_BALANCED_WEIGHT_RATIO,
        renewableShortfall: 1,
        unserved: 1,
      }),
    ).toBeNull();
  });

  it("balancedWeightRatio normalizes raw weights to ratios of the defaults", () => {
    expect(balancedWeightRatio(DEFAULT_BALANCED_WEIGHTS)).toEqual({
      lifecycleCost: 1,
      renewableShortfall: 1,
      unserved: 1,
    });
    expect(
      balancedWeightRatio({ lifecycleCost: 2, renewableShortfall: 5e9, unserved: 1e12 }),
    ).toEqual({ lifecycleCost: 2, renewableShortfall: 0.5, unserved: 1 });
  });

  it("balancedWeightsFromRatios converts ratios back to raw weights", () => {
    expect(balancedWeightsFromRatios({ lifecycleCost: 1, renewableShortfall: 1, unserved: 1 }))
      .toEqual(DEFAULT_BALANCED_WEIGHTS);
    expect(
      balancedWeightsFromRatios({ lifecycleCost: 2, renewableShortfall: 0.5, unserved: MAX_BALANCED_WEIGHT_RATIO }),
    ).toEqual({ lifecycleCost: 2, renewableShortfall: 5e9, unserved: 1e15 });
  });

  it("weight ratios round-trip to the raw weights they came from", () => {
    const raw = { lifecycleCost: 3, renewableShortfall: 2.5e10, unserved: 5e11 };
    expect(balancedWeightsFromRatios(balancedWeightRatio(raw))).toEqual(raw);
  });

  it("rerunProblem clamps extreme stored weights instead of failing to parse", () => {
    const stored = optimizationProblemSchema.parse({
      ...PROBLEM,
      weights: { lifecycleCost: 1, renewableShortfall: 1e300, unserved: 1e12 },
    });
    expect(stored.weights.renewableShortfall).toBe(MAX_BALANCED_WEIGHT);
    expect(rerunProblem(stored, "balanced", { lifecycleCost: 2, renewableShortfall: 3, unserved: 4 })
      .weights).toEqual({ lifecycleCost: 2, renewableShortfall: 3, unserved: 4 });
  });

  it("parses balanced problems with or without weights, defaulting to the original values", () => {
    const withWeights = optimizationProblemSchema.parse({
      ...PROBLEM,
      weights: { lifecycleCost: 5, renewableShortfall: 6, unserved: 7 },
    });
    expect(withWeights.weights).toEqual({ lifecycleCost: 5, renewableShortfall: 6, unserved: 7 });

    const withoutWeights = optimizationProblemSchema.parse({ ...PROBLEM, weights: undefined });
    expect(withoutWeights.weights).toEqual(DEFAULT_BALANCED_WEIGHTS);
  });

  it("exposes the objective weightings that candidateScore applies", () => {
    const balanced = objectiveWeightings("balanced");
    expect(balanced).toHaveLength(3);
    expect(balanced.find((c) => c.label.includes("Unserved"))?.weight).toBe(1e12);
    expect(balanced.find((c) => c.label.includes("Renewable shortfall"))?.weight).toBe(1e10);
    expect(balanced.find((c) => c.label.includes("lifecycle cost"))?.weight).toBe(1);

    expect(objectiveWeightings("lowest-lifecycle-cost")).toHaveLength(1);
    expect(objectiveWeightings("highest-resilience")[0].weight).toBe(1e12);
    expect(objectiveWeightings("lowest-emissions")[0].weight).toBe(1e9);
  });

  it("evaluateConfiguration matches the search's candidate for the same sizes", () => {
    const base = annualizePreviewInputs(baseFixture());
    const evaluation = evaluateConfiguration(base, PROBLEM, 6, 10, 5);
    const candidate = optimizeAnnualSystem(base, PROBLEM).find(
      (c) => c.pvKwp === 6 && c.batteryKwh === 10 && c.inverterKw === 5,
    );
    expect(candidate).toBeDefined();
    expect(evaluation.capexMinor).toBe(candidate!.capexMinor);
    expect(evaluation.lifecycleCostMinor).toBe(candidate!.lifecycleCostMinor);
    expect(evaluation.renewableFrac).toBe(candidate!.renewableFrac);
    expect(evaluation.unservedKwh).toBe(candidate!.unservedKwh);
    expect(evaluation.bindingConstraints).toEqual(candidate!.bindingConstraints);
  });
});
