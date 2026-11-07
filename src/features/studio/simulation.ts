import { annualizePreviewInputs } from "@/domain/annualize-preview";
import { runAnnualSimulation } from "@/domain/annual-engine";
import type { AnnualSimulationResult } from "@/domain/annual-schema";
import { runPreview } from "@/domain/engine";
import type { PreviewInputs, PreviewResult } from "@/domain/schema";
import { DEFAULT_SIZING_CATALOG, type BuildableSystem, type SizingCatalog } from "@/domain/sizing";
import { draftToPreviewInputs, type PlanDraft } from "@/features/workspace/plan-draft";
import { assessDesign, generatorStats, type DesignAssessment, type GeneratorStats } from "@/domain/design-assessment";
import { capacityFromArea, polygonAreaM2, ringCentroid, type AreaCapacity } from "./geo";
import { solarStudySchema } from "@/domain/solar-science";
import { designLoadCurve } from "./load-presets";
import { runSensitivity, type SensitivityResult } from "@/domain/sensitivity";
import type { StudioLoad, StudioSite } from "./types";

export interface StudioRun {
  inputs: PreviewInputs;
  sizing: BuildableSystem;
  preview: PreviewResult;
  /** The chronological 8,760-hour result without its interval array. */
  annual: Omit<AnnualSimulationResult, "intervals">;
  areaCapacity: AreaCapacity | null;
  generator: GeneratorStats;
  assessment: DesignAssessment;
  sensitivity: SensitivityResult;
}

/** The area capacity of the drawn outline, or null before three vertices exist. */
export function siteAreaCapacity(site: StudioSite, moduleWatts: number): AreaCapacity | null {
  if (site.ring.length < 3) return null;
  return capacityFromArea(polygonAreaM2(site.ring), site.surface, moduleWatts);
}

/**
 * Folds the Studio's site outline and load builder into the plan draft the
 * rest of the platform already calculates from, so the Studio never forks
 * the sizing or dispatch rules.
 */
export function studioDraft(base: PlanDraft, site: StudioSite, load: StudioLoad, catalog: SizingCatalog = DEFAULT_SIZING_CATALOG): PlanDraft {
  const curve = designLoadCurve(load.kwByHour, load.growthPctPerYear, load.designYears);
  const dailyLoadKwh = curve.reduce((a, b) => a + b, 0);
  const peakLoadKw = Math.max(...curve);
  if (!(dailyLoadKwh > 0)) throw new Error("Add some demand to the load profile before simulating.");
  const panel = catalog.panels.find(item => item.id === base.selectedPanelId) ?? null;
  const capacity = siteAreaCapacity(site, panel?.watts ?? base.panelWatts);
  if (capacity && capacity.maxKwp <= 0) throw new Error("The outlined area is too small for a single module. Draw a larger area.");
  const daytime = curve.slice(9, 16);
  // A drawn outline places the site, so the final calculation can run the
  // site's own hourly weather study instead of the seasonal estimate.
  const centroid = site.ring.length >= 3 ? ringCentroid(site.ring) : null;
  const solarStudy = base.solarStudy ?? (centroid ? solarStudySchema.parse({ latitude: round(centroid[1], 5), longitude: round(centroid[0], 5), locationConfirmed: true }) : null);
  return {
    ...base,
    dailyLoadKwh: round(dailyLoadKwh, 3),
    peakLoadKw: round(peakLoadKw, 3),
    essentialLoadKw: Math.min(base.essentialLoadKw, round(peakLoadKw, 3)),
    measuredLoadKwByHour: curve,
    measuredLoadSource: `StimaPulse Studio load builder (${load.presetId}${load.designYears > 0 ? `, ${load.growthPctPerYear}%/yr for ${load.designYears} yr` : ""})`,
    daytimeLoadKw: round(daytime.reduce((a, b) => a + b, 0) / daytime.length, 3),
    siteMaxPvKwp: capacity ? round(capacity.maxKwp, 3) : null,
    siteRing: site.ring.length >= 3 ? site.ring : undefined,
    siteSurface: site.surface,
    countySlug: site.countySlug ?? null,
    solarStudy,
  };
}

/**
 * Runs the authoritative sizing, the representative-day dispatch (for the
 * hourly chart and finance) and the chronological 8,760-hour annual engine.
 */
export function runStudioSimulation(draft: PlanDraft, catalog: SizingCatalog = DEFAULT_SIZING_CATALOG, areaCapacity: AreaCapacity | null = null): StudioRun {
  const inputs = draftToPreviewInputs(draft, { catalog });
  const sizing = inputs.engineeringSizing;
  if (!sizing) throw new Error("Sizing did not produce an equipment schedule.");
  const preview = runPreview(inputs);
  const full = runAnnualSimulation(annualizePreviewInputs(inputs));
  const annual = { months: full.months, annual: full.annual, financial: full.financial, metadata: full.metadata };
  const generator = generatorStats(full.intervals, inputs.generator?.ratedKw ?? 0, full.metadata.intervalCount);
  return {
    inputs, sizing, preview, annual, areaCapacity, generator,
    assessment: assessDesign({ inputs, preview, annual, generator }),
    sensitivity: runSensitivity(inputs, sizing, preview.financial),
  };
}

const round = (value: number, digits: number) => Math.round(value * 10 ** digits) / 10 ** digits;
