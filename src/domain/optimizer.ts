import { z } from "zod";
import { runAnnualSimulation } from "./annual-engine";
import type { AnnualSimulationInputs, AnnualSimulationResult } from "./annual-schema";

/** Weights of the Balanced objective's additive score terms. */
export interface BalancedWeights {
  lifecycleCost: number;
  renewableShortfall: number;
  unserved: number;
}

/** The balanced objective's original weights - the default when none are set. */
export const DEFAULT_BALANCED_WEIGHTS: BalancedWeights = {
  lifecycleCost: 1,
  renewableShortfall: 1e10,
  unserved: 1e12,
};

/**
 * Upper bound for a balanced-objective weight. The score is a weighted
 * sum of lifecycle cost, renewable shortfall and unserved energy; an
 * unbounded weight (say a typo like 1e300) would push the total beyond
 * float-precision noise and silently collapse the other terms. Stored
 * problems with values above the bound are clamped to it on parse so old
 * studies keep rendering; form submissions validate against it first
 * (see balancedWeightsError) and surface an inline error instead.
 */
export const MAX_BALANCED_WEIGHT = 1e15;

/**
 * The tuning UI exposes weights as ratios to the balanced defaults
 * (1 = the original emphasis, 2 = twice the default); this caps how far a
 * single term can be emphasized. At 1000x, the unserved term reaches the
 * raw weight cap, so the raw cap stays a safety net for stored data and
 * never binds on form submissions.
 */
export const MAX_BALANCED_WEIGHT_RATIO = 1000;

const balancedWeight = z
  .number()
  .min(0)
  .transform((value) => Math.min(value, MAX_BALANCED_WEIGHT));

/** One stored weight that exceeded the cap and was clamped on load. */
export interface ClampedWeightChange {
  field: keyof BalancedWeights;
  from: number;
  to: number;
}

/**
 * Clamps balanced weights to the cap, reporting which fields changed and
 * from what values. Rendering a stored problem should use the clamped
 * values - the same numbers the score actually applies - and call out any
 * change instead of showing a raw extreme weight that never affected the
 * result. In-range weights pass through untouched.
 */
export function clampBalancedWeights(weights: BalancedWeights): {
  weights: BalancedWeights;
  changes: ClampedWeightChange[];
} {
  const result: BalancedWeights = {
    lifecycleCost: Math.min(weights.lifecycleCost, MAX_BALANCED_WEIGHT),
    renewableShortfall: Math.min(weights.renewableShortfall, MAX_BALANCED_WEIGHT),
    unserved: Math.min(weights.unserved, MAX_BALANCED_WEIGHT),
  };
  const changes: ClampedWeightChange[] = [];
  for (const field of ["lifecycleCost", "renewableShortfall", "unserved"] as const) {
    if (result[field] !== weights[field]) {
      changes.push({ field, from: weights[field], to: result[field] });
    }
  }
  return { weights: result, changes };
}

/**
 * A raw balanced weight expressed as a ratio to its default
 * (1 = the original emphasis, 2 = twice the default).
 */
export function balancedWeightRatio(weights: BalancedWeights): BalancedWeights {
  return {
    lifecycleCost: weights.lifecycleCost / DEFAULT_BALANCED_WEIGHTS.lifecycleCost,
    renewableShortfall: weights.renewableShortfall / DEFAULT_BALANCED_WEIGHTS.renewableShortfall,
    unserved: weights.unserved / DEFAULT_BALANCED_WEIGHTS.unserved,
  };
}

/** The raw weight for a ratio to the balanced defaults. */
export function balancedWeightsFromRatios(ratios: BalancedWeights): BalancedWeights {
  return {
    lifecycleCost: ratios.lifecycleCost * DEFAULT_BALANCED_WEIGHTS.lifecycleCost,
    renewableShortfall: ratios.renewableShortfall * DEFAULT_BALANCED_WEIGHTS.renewableShortfall,
    unserved: ratios.unserved * DEFAULT_BALANCED_WEIGHTS.unserved,
  };
}

/**
 * A user-facing error for unusable weight RATIOS (the form's units), or
 * null when they are in range: numbers of zero or more, none above the
 * ratio cap. Form submissions check this BEFORE converting to raw weights
 * and parsing, so an over-cap ratio surfaces as an inline error in the
 * same units the user typed; stored studies skip this and are clamped by
 * the raw-weight schema instead, so old data never fails to load.
 */
export function balancedWeightsError(ratios: BalancedWeights): string | null {
  if (!Object.values(ratios).every((value) => Number.isFinite(value) && value >= 0)) {
    return "Balanced objective weights must be numbers of zero or more.";
  }
  if (Object.values(ratios).some((value) => value > MAX_BALANCED_WEIGHT_RATIO)) {
    return `Balanced objective weights must not exceed ${MAX_BALANCED_WEIGHT_RATIO}x the default weight.`;
  }
  return null;
}

export const optimizationProblemSchema = z.object({
  objective: z.enum(["lowest-lifecycle-cost", "highest-resilience", "lowest-emissions", "balanced"]),
  weights: z.object({
    lifecycleCost: balancedWeight,
    renewableShortfall: balancedWeight,
    unserved: balancedWeight,
  }).default(DEFAULT_BALANCED_WEIGHTS),
  maximumCapexMinor: z.number().int().min(0).nullable(),
  minimumRenewableFrac: z.number().min(0).max(1).nullable(),
  maximumUnservedKwh: z.number().min(0).nullable(),
  pvCandidatesKwp: z.array(z.number().min(0)).min(1).max(20),
  batteryCandidatesKwh: z.array(z.number().min(0)).min(1).max(20),
  inverterCandidatesKw: z.array(z.number().positive()).min(1).max(20),
  cost: z.object({
    pvMinorPerKwp: z.number().int().min(0),
    batteryMinorPerKwh: z.number().int().min(0),
    inverterMinorPerKw: z.number().int().min(0),
    fixedMinor: z.number().int().min(0),
  }),
});

export type OptimizationProblem = z.infer<typeof optimizationProblemSchema>;

export interface OptimizationCandidate {
  id: string;
  rank: number;
  feasible: boolean;
  capexMinor: number;
  pvKwp: number;
  batteryKwh: number;
  inverterKw: number;
  lifecycleCostMinor: number;
  renewableFrac: number | null;
  unservedKwh: number;
  emissionsKg: number | null;
  bindingConstraints: string[];
  explanation: string;
}

/** One additive term in an objective's score, with its weight. */
export interface ObjectiveComponent {
  label: string;
  weight: number;
  note: string;
}

/**
 * How each objective scores a candidate. The weights are the actual
 * numbers used by the scorer - exposed here so results pages can show
 * the search's incentives instead of hiding them. Balanced honors the
 * problem's tuned weights (defaulting to the original values).
 */
export function objectiveWeightings(
  objective: OptimizationProblem["objective"],
  weights: BalancedWeights = DEFAULT_BALANCED_WEIGHTS,
): ObjectiveComponent[] {
  switch (objective) {
    case "lowest-lifecycle-cost":
      return [
        { label: "Discounted lifecycle cost", weight: 1, note: "Minimized directly." },
      ];
    case "highest-resilience":
      return [
        { label: "Unserved energy (kWh/yr)", weight: 1e12, note: "Penalized so heavily that resilience dominates the ranking." },
        { label: "Discounted lifecycle cost", weight: 1, note: "Tie-breaker between equally resilient designs." },
      ];
    case "lowest-emissions":
      return [
        { label: "CO2 emissions (kg/yr)", weight: 1e9, note: "Penalized so heavily that emissions dominate the ranking." },
        { label: "Discounted lifecycle cost", weight: 1, note: "Tie-breaker between equally clean designs." },
      ];
    case "balanced":
      return [
        { label: "Discounted lifecycle cost", weight: weights.lifecycleCost, note: "Minimized." },
        { label: "Renewable shortfall (1 - renewable share)", weight: weights.renewableShortfall, note: "Penalizes low renewable contribution." },
        { label: "Unserved energy (kWh/yr)", weight: weights.unserved, note: "Penalizes unmet demand." },
      ];
  }
}

/** The score the search minimizes for an objective. Balanced honors tuned weights. */
export function objectiveScore(
  objective: OptimizationProblem["objective"],
  result: AnnualSimulationResult,
  weights: BalancedWeights = DEFAULT_BALANCED_WEIGHTS,
): number {
  const emissions = (result.annual.gridCo2Kg ?? 0) + result.annual.generatorCo2Kg;
  if (objective === "lowest-lifecycle-cost") return result.financial.discountedLifecycleCostMinor;
  if (objective === "highest-resilience") return result.annual.unservedKwh * 1e12 + result.financial.discountedLifecycleCostMinor;
  if (objective === "lowest-emissions") return emissions * 1e9 + result.financial.discountedLifecycleCostMinor;
  const renewablePenalty = (1 - (result.annual.renewableFrac ?? 0)) * weights.renewableShortfall;
  return result.financial.discountedLifecycleCostMinor * weights.lifecycleCost + renewablePenalty + result.annual.unservedKwh * weights.unserved;
}

function candidateScore(
  objective: OptimizationProblem["objective"],
  result: AnnualSimulationResult,
  weights: BalancedWeights = DEFAULT_BALANCED_WEIGHTS,
): number {
  return objectiveScore(objective, result, weights);
}

/**
 * A re-run of a stored study: the search design (candidate grid,
 * constraints, unit costs) is inherited unchanged - only the objective
 * and its balanced weights may differ. The objective is validated by the
 * schema parse; missing weights fall back to the defaults. Feasibility
 * depends only on the constraints, so the feasible set never changes on a
 * re-run - only the ranking among it.
 */
export function rerunProblem(
  stored: OptimizationProblem,
  objective: string,
  weights?: BalancedWeights,
): OptimizationProblem {
  return optimizationProblemSchema.parse({ ...stored, objective, weights });
}

export interface CostSensitivityScenario {
  label: string;
  multiplier: number;
  /** The frontier re-ranked under the objective at this cost level. */
  rankings: Array<{
    id: string;
    pvKwp: number;
    batteryKwh: number;
    inverterKw: number;
    capexMinor: number;
    lifecycleCostMinor: number;
  }>;
}

/**
 * How the top of the search responds to unit-cost stress. Re-running the
 * full search at each cost level is far too expensive for a page render
 * (one annual run per candidate), so this re-evaluates the top feasible
 * candidates from the stored results at scaled costs - enough to show
 * rank flips among the designs that matter. Penalties (renewable,
 * unserved) are not cost-scaled, so cheaper capital can genuinely change
 * the winner.
 */
export function costSensitivityAnalysis(
  baseInputs: AnnualSimulationInputs,
  rawProblem: unknown,
  candidates: OptimizationCandidate[],
  limit = 5,
): CostSensitivityScenario[] {
  const problem = optimizationProblemSchema.parse(rawProblem);
  const frontier = candidates.filter((candidate) => candidate.feasible).slice(0, limit);
  return [0.8, 1, 1.2].map((multiplier) => {
    const scaledCost = {
      pvMinorPerKwp: Math.round(problem.cost.pvMinorPerKwp * multiplier),
      batteryMinorPerKwh: Math.round(problem.cost.batteryMinorPerKwh * multiplier),
      inverterMinorPerKw: Math.round(problem.cost.inverterMinorPerKw * multiplier),
      fixedMinor: Math.round(problem.cost.fixedMinor * multiplier),
    };
    const rankings = frontier
      .map((candidate) => {
        const evaluation = evaluateConfiguration(
          baseInputs,
          { ...problem, cost: scaledCost },
          candidate.pvKwp,
          candidate.batteryKwh,
          candidate.inverterKw,
        );
        return {
          id: candidate.id,
          pvKwp: candidate.pvKwp,
          batteryKwh: candidate.batteryKwh,
          inverterKw: candidate.inverterKw,
          capexMinor: evaluation.capexMinor,
          lifecycleCostMinor: evaluation.lifecycleCostMinor,
          score: objectiveScore(problem.objective, evaluation.result, problem.weights),
        };
      })
      .sort((a, b) => a.score - b.score || a.capexMinor - b.capexMinor)
      .map((entry) => ({
        id: entry.id,
        pvKwp: entry.pvKwp,
        batteryKwh: entry.batteryKwh,
        inverterKw: entry.inverterKw,
        capexMinor: entry.capexMinor,
        lifecycleCostMinor: entry.lifecycleCostMinor,
      }));
    return {
      label: multiplier === 0.8 ? "Costs -20%" : multiplier === 1.2 ? "Costs +20%" : "Base costs",
      multiplier,
      rankings,
    };
  });
}

/**
 * One (pv, battery, inverter) configuration evaluated under the problem:
 * CAPEX from the problem's unit costs, the chronological annual run, and
 * constraint checks. Shared by the search loop and any "what would the
 * saved design cost under this model" comparison, so both use identical
 * math. The raw result is included for ranking.
 */
export interface ConfigurationEvaluation {
  capexMinor: number;
  pvKwp: number;
  batteryKwh: number;
  inverterKw: number;
  lifecycleCostMinor: number;
  renewableFrac: number | null;
  unservedKwh: number;
  emissionsKg: number | null;
  bindingConstraints: string[];
  explanation: string;
  result: AnnualSimulationResult;
}

export function evaluateConfiguration(
  baseInputs: AnnualSimulationInputs,
  problem: OptimizationProblem,
  pvKwp: number,
  batteryKwh: number,
  inverterKw: number,
): ConfigurationEvaluation {
  const capexMinor = Math.round(
    problem.cost.fixedMinor +
    pvKwp * problem.cost.pvMinorPerKwp +
    batteryKwh * problem.cost.batteryMinorPerKwh +
    inverterKw * problem.cost.inverterMinorPerKw,
  );
  const inputs: AnnualSimulationInputs = {
    ...baseInputs,
    pv: { ...baseInputs.pv, dcKwp: pvKwp },
    inverter: { ...baseInputs.inverter, acKw: inverterKw },
    battery: {
      ...baseInputs.battery,
      usableKwh: batteryKwh,
      maxChargeKw: Math.min(baseInputs.battery.maxChargeKw, batteryKwh || 0),
      maxDischargeKw: Math.min(baseInputs.battery.maxDischargeKw, batteryKwh || 0),
    },
    financial: { ...baseInputs.financial, capexMinor },
  };
  const result = runAnnualSimulation(inputs);
  const bindingConstraints: string[] = [];
  if (problem.maximumCapexMinor !== null && capexMinor > problem.maximumCapexMinor) bindingConstraints.push("maximum-capex");
  if (problem.minimumRenewableFrac !== null && (result.annual.renewableFrac ?? 0) < problem.minimumRenewableFrac) bindingConstraints.push("minimum-renewable-fraction");
  if (problem.maximumUnservedKwh !== null && result.annual.unservedKwh > problem.maximumUnservedKwh) bindingConstraints.push("maximum-unserved-energy");
  const emissionsKg = result.annual.gridCo2Kg === null
    ? null
    : result.annual.gridCo2Kg + result.annual.generatorCo2Kg;
  return {
    capexMinor,
    pvKwp,
    batteryKwh,
    inverterKw,
    lifecycleCostMinor: result.financial.discountedLifecycleCostMinor,
    renewableFrac: result.annual.renewableFrac,
    unservedKwh: result.annual.unservedKwh,
    emissionsKg,
    bindingConstraints,
    explanation: bindingConstraints.length === 0
      ? `Feasible ${pvKwp} kWp PV, ${batteryKwh} kWh battery, ${inverterKw} kW inverter configuration.`
      : `Rejected because it violates ${bindingConstraints.join(", ")}.`,
    result,
  };
}

export function optimizeAnnualSystem(
  baseInputs: AnnualSimulationInputs,
  rawProblem: unknown,
): OptimizationCandidate[] {
  const problem = optimizationProblemSchema.parse(rawProblem);
  const evaluated: Array<OptimizationCandidate & { score: number }> = [];
  for (const pvKwp of problem.pvCandidatesKwp) {
    for (const batteryKwh of problem.batteryCandidatesKwh) {
      for (const inverterKw of problem.inverterCandidatesKw) {
        const evaluation = evaluateConfiguration(baseInputs, problem, pvKwp, batteryKwh, inverterKw);
        evaluated.push({
          id: `pv-${pvKwp}-battery-${batteryKwh}-inverter-${inverterKw}`,
          rank: 0,
          feasible: evaluation.bindingConstraints.length === 0,
          capexMinor: evaluation.capexMinor,
          pvKwp: evaluation.pvKwp,
          batteryKwh: evaluation.batteryKwh,
          inverterKw: evaluation.inverterKw,
          lifecycleCostMinor: evaluation.lifecycleCostMinor,
          renewableFrac: evaluation.renewableFrac,
          unservedKwh: evaluation.unservedKwh,
          emissionsKg: evaluation.emissionsKg,
          bindingConstraints: evaluation.bindingConstraints,
          explanation: evaluation.explanation,
          score: candidateScore(problem.objective, evaluation.result, problem.weights),
        });
      }
    }
  }
  return evaluated
    .sort((a, b) => Number(b.feasible) - Number(a.feasible) || a.score - b.score || a.capexMinor - b.capexMinor)
    .map((candidate, index) => ({
      id: candidate.id,
      rank: index + 1,
      feasible: candidate.feasible,
      capexMinor: candidate.capexMinor,
      pvKwp: candidate.pvKwp,
      batteryKwh: candidate.batteryKwh,
      inverterKw: candidate.inverterKw,
      lifecycleCostMinor: candidate.lifecycleCostMinor,
      renewableFrac: candidate.renewableFrac,
      unservedKwh: candidate.unservedKwh,
      emissionsKg: candidate.emissionsKg,
      bindingConstraints: candidate.bindingConstraints,
      explanation: candidate.explanation,
    }));
}
