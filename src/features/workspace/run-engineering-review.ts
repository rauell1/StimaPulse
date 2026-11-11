import { runAuthoritativeServer } from "@/domain/engine";
import type { SolarHour } from "@/domain/engine/solar";
import type { AnnualSimulationResult } from "@/domain/annual-schema";
import { assessDesign, generatorStats } from "@/domain/design-assessment";
import type { PreviewInputs, PreviewResult } from "@/domain/schema";
import { runSensitivity } from "@/domain/sensitivity";
import { logger } from "@/lib/observability/logger";

/**
 * The design assessment and economic sensitivity saved with an
 * authoritative run, so proposals present them without re-running anything.
 * Sensitivity cases use the same solar profile as the run (scaled for the
 * solar-resource cases) so the base case and the bars agree. Neither is
 * allowed to fail the run: a problem here only leaves them unsaved.
 */
export function runEngineeringReview(inputs: PreviewInputs, preview: PreviewResult, annual: AnnualSimulationResult, solarOverride?: SolarHour[], monthlySolar?: SolarHour[][]): Pick<PreviewResult, "designAssessment" | "sensitivity"> {
  const review: Pick<PreviewResult, "designAssessment" | "sensitivity"> = {};
  try {
    const generator = generatorStats(annual.intervals, inputs.generator?.ratedKw ?? 0, annual.metadata.intervalCount);
    review.designAssessment = assessDesign({ inputs, preview, annual, generator });
  } catch (error) {
    logger.warn("run.design-assessment.skipped", { error: error instanceof Error ? error.message : "unknown" });
  }
  if (inputs.engineeringSizing) {
    try {
      review.sensitivity = runSensitivity(inputs, inputs.engineeringSizing, preview.financial, (perturbed, solarScale) =>
        runAuthoritativeServer(
          perturbed,
          undefined,
          solarOverride && scaleSolar(solarOverride, solarScale, perturbed.inverter.acKw),
          monthlySolar?.map(month => scaleSolar(month, solarScale, perturbed.inverter.acKw)),
        ).financial);
    } catch (error) {
      logger.warn("run.sensitivity.skipped", { error: error instanceof Error ? error.message : "unknown" });
    }
  }
  return review;
}

/** Scales an hourly solar profile, re-applying the inverter limit as clipping. */
export function scaleSolar(hours: SolarHour[], scale: number, inverterAcKw: number): SolarHour[] {
  if (scale === 1) return hours;
  return hours.map(hour => {
    const unclipped = (hour.acKw + hour.clippedKw) * scale;
    const acKw = Math.min(unclipped, inverterAcKw);
    return { ...hour, irradianceWm2: hour.irradianceWm2 * scale, acKw, clippedKw: Math.max(0, unclipped - acKw) };
  });
}
