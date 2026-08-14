import { z } from "zod";
import { runAnnualSimulation } from "./annual-engine";
import type { AnnualSimulationInputs, AnnualSimulationResult } from "./annual-schema";

export const optimizationProblemSchema = z.object({
  objective: z.enum(["lowest-lifecycle-cost", "highest-resilience", "lowest-emissions", "balanced"]),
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

function candidateScore(
  objective: OptimizationProblem["objective"],
  result: AnnualSimulationResult,
): number {
  const emissions = (result.annual.gridCo2Kg ?? 0) + result.annual.generatorCo2Kg;
  if (objective === "lowest-lifecycle-cost") return result.financial.discountedLifecycleCostMinor;
  if (objective === "highest-resilience") return result.annual.unservedKwh * 1e12 + result.financial.discountedLifecycleCostMinor;
  if (objective === "lowest-emissions") return emissions * 1e9 + result.financial.discountedLifecycleCostMinor;
  const renewablePenalty = (1 - (result.annual.renewableFrac ?? 0)) * 1e10;
  return result.financial.discountedLifecycleCostMinor + renewablePenalty + result.annual.unservedKwh * 1e12;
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
        evaluated.push({
          id: `pv-${pvKwp}-battery-${batteryKwh}-inverter-${inverterKw}`,
          rank: 0,
          feasible: bindingConstraints.length === 0,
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
          score: candidateScore(problem.objective, result),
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
