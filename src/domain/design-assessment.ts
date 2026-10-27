import type { AnnualSimulationResult } from "./annual-schema";
import type { PreviewInputs, PreviewResult } from "./schema";

/**
 * Design assessment: six sub-scores (0-100) over the chronological annual
 * run and the project finance, averaged into one grade. Each score is a
 * transparent linear scale stated next to it, so a reviewer can trace every
 * point back to a simulated quantity. Dimensions that do not apply (no
 * battery, no generator, no electricity price) are excluded, never zeroed.
 */

export type DesignDimensionId = "reliability" | "curtailment" | "renewable-fraction" | "cost-efficiency" | "battery-utilization" | "generator-efficiency";
export type DesignRating = "Excellent" | "Good" | "Fair" | "Poor" | "Critical";
export type DesignGrade = "A" | "B" | "C" | "D" | "F";

export interface DesignDimension {
  id: DesignDimensionId;
  label: string;
  /** null when the dimension does not apply to this design. */
  score: number | null;
  rating: DesignRating | null;
  evidence: string;
  basis: string;
}

export interface DesignAssessment {
  score: number;
  grade: DesignGrade;
  dimensions: DesignDimension[];
}

export interface GeneratorStats { runHours: number; meanLoadingFrac: number | null }

export interface DesignScoreInputs {
  inputs: PreviewInputs;
  preview: PreviewResult;
  annual: Pick<AnnualSimulationResult, "annual">;
  generator: GeneratorStats;
}

export function ratingFor(score: number): DesignRating {
  return score >= 85 ? "Excellent" : score >= 70 ? "Good" : score >= 55 ? "Fair" : score >= 40 ? "Poor" : "Critical";
}

export function gradeFor(score: number): DesignGrade {
  return score >= 85 ? "A" : score >= 70 ? "B" : score >= 55 ? "C" : score >= 40 ? "D" : "F";
}

/** Linear map: `best` scores 100, `worst` scores 0, clamped in between. */
function linear(value: number, best: number, worst: number): number {
  return clamp(Math.round(((value - worst) / (best - worst)) * 100), 0, 100);
}

const pct = (fraction: number, digits = 1) => `${(fraction * 100).toFixed(digits)}%`;

/** Capital recovery factor: equal annual payments that repay 1 over `years`. */
function capitalRecoveryFactor(rate: number, years: number): number {
  return rate === 0 ? 1 / years : (rate * (1 + rate) ** years) / ((1 + rate) ** years - 1);
}

export function assessDesign({ inputs, preview, annual: { annual }, generator }: DesignScoreInputs): DesignAssessment {
  const demandKwh = annual.loadKwh + annual.evKwh;
  const dimensions: DesignDimension[] = [];
  const push = (id: DesignDimensionId, label: string, score: number | null, evidence: string, basis: string) =>
    dimensions.push({ id, label, score, rating: score === null ? null : ratingFor(score), evidence, basis });

  const unservedFrac = demandKwh > 0 ? annual.unservedKwh / demandKwh : 0;
  push("reliability", "Reliability", linear(unservedFrac, 0, 0.05), `${pct(unservedFrac, 2)} of annual demand unserved (${Math.round(annual.unservedKwh).toLocaleString("en-KE")} kWh).`, "100 at no unserved energy, 0 at 5% or more.");

  const curtailedFrac = annual.solarKwh > 0 ? annual.curtailedKwh / annual.solarKwh : 0;
  push("curtailment", "Curtailment", linear(curtailedFrac, 0, 0.25), `${pct(curtailedFrac)} of solar output curtailed (${Math.round(annual.curtailedKwh).toLocaleString("en-KE")} kWh).`, "100 at no curtailment, 0 at 25% or more.");

  const renewable = annual.renewableFrac ?? 0;
  push("renewable-fraction", "Renewable fraction", linear(renewable, 0.9, 0), `${pct(renewable)} of served energy from solar.`, "100 at 90% renewable or more, scaled linearly from 0.");

  const f = preview.financial;
  const baselineYear = f.baselineCostDayMinor * 365;
  if (baselineYear > 0 && demandKwh > 0) {
    const fin = inputs.financial;
    const capexYear = fin.capexMinor * capitalRecoveryFactor(fin.discountRateFrac, fin.analysisYears);
    const ratio = (capexYear + fin.omPerYearMinor + f.systemCostDayMinor * 365) / baselineYear;
    push("cost-efficiency", "Cost efficiency", linear(ratio, 0.5, 1.5), `Annualized cost of supply is ${(ratio * 100).toFixed(0)}% of today's supply cost (capital recovered over ${fin.analysisYears} years at ${pct(fin.discountRateFrac)}).`, "100 at half of today's cost, 50 at parity, 0 at 1.5 times.");
  } else {
    push("cost-efficiency", "Cost efficiency", null, "No electricity or fuel cost is set, so there is nothing to compare against.", "Enter the site tariff to assess.");
  }

  if (inputs.battery.usableKwh > 0) {
    push("battery-utilization", "Battery utilization", linear(annual.equivalentBatteryCycles, 300, 0), `${annual.equivalentBatteryCycles.toFixed(0)} equivalent full cycles a year.`, "100 at 300 cycles a year (near-daily cycling), scaled linearly from 0.");
  } else {
    push("battery-utilization", "Battery utilization", null, "No battery in this design.", "Applies when storage is installed.");
  }

  if (inputs.generator) {
    if (generator.runHours === 0 || generator.meanLoadingFrac === null) {
      push("generator-efficiency", "Generator efficiency", 100, "The generator is never needed in the simulated year.", "100 when solar and storage avoid every run hour.");
    } else {
      push("generator-efficiency", "Generator efficiency", linear(generator.meanLoadingFrac, 0.7, 0.3), `${Math.round(generator.runHours).toLocaleString("en-KE")} run hours a year at ${pct(generator.meanLoadingFrac, 0)} mean loading.`, "100 at 70% mean loading or more, 0 at 30% or less (wet stacking and poor fuel economy).");
    }
  } else {
    push("generator-efficiency", "Generator efficiency", null, "No generator in this design.", "Applies when a generator is installed.");
  }

  const scored = dimensions.flatMap(item => item.score === null ? [] : [item.score]);
  const score = scored.length ? Math.round(scored.reduce((a, b) => a + b, 0) / scored.length) : 0;
  return { score, grade: gradeFor(score), dimensions };
}

/** Run hours and mean loading of the generator across the annual series. */
export function generatorStats(intervals: ReadonlyArray<{ generatorKw: number }>, ratedKw: number, intervalCount: number): GeneratorStats {
  const hoursPerInterval = (365 * 24) / Math.max(1, intervalCount);
  let running = 0, energyKwh = 0;
  for (const interval of intervals) {
    if (interval.generatorKw > 1e-9) { running++; energyKwh += interval.generatorKw * hoursPerInterval; }
  }
  const runHours = running * hoursPerInterval;
  return { runHours, meanLoadingFrac: runHours > 0 && ratedKw > 0 ? energyKwh / (runHours * ratedKw) : null };
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
