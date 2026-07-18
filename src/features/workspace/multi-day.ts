import { runPreview } from "@/domain/engine";
import type { SizingCatalog } from "@/domain/sizing/catalog";
import {
  draftToPreviewInputs,
  resolveAutomaticDraft,
  type PlanDraft,
} from "./plan-draft";

/**
 * Runs a continuous sequence of days for the multi-day outlook. Each day
 * uses its own seed (so load, solar, and EV vary day to day) and the
 * battery state of charge is carried from the end of one day into the start
 * of the next, so the SOC trace is continuous rather than resetting every
 * midnight. Sizing is resolved once and reused, since it depends on the
 * (unseeded) design inputs, not the daily profile.
 */

export interface MultiDayPoint {
  t: number; // continuous hour index across the whole span
  day: number; // 1-based day number
  solarAcKw: number;
  demandKw: number;
  gridImportKw: number;
  socFrac: number;
}

export interface MultiDayResult {
  days: number;
  points: MultiDayPoint[];
  totalSolarKwh: number;
  totalDemandKwh: number;
  totalGridImportKwh: number;
  minSocFrac: number;
  maxSocFrac: number;
}

export function runMultiDay(
  draft: PlanDraft,
  catalog: SizingCatalog,
  days: number,
): MultiDayResult {
  const sizedDraft = resolveAutomaticDraft(draft, catalog).draft;

  const points: MultiDayPoint[] = [];
  let totalSolar = 0;
  let totalDemand = 0;
  let totalGrid = 0;
  let minSoc = 1;
  let maxSoc = 0;
  let carrySoc: number | undefined;

  for (let d = 0; d < days; d += 1) {
    const seed = d + 1; // day 1 = seed 1
    const inputs = draftToPreviewInputs(
      {
        ...sizedDraft,
        loadSeed: seed,
        solarSeed: seed,
        evSeed: seed,
      },
      { varyDailyLoadTotal: true },
    );
    if (carrySoc !== undefined) inputs.battery.initialSocFrac = carrySoc;

    const result = runPreview(inputs);
    for (const h of result.hours) {
      const demandKw = h.loadKw + h.evKw;
      points.push({
        t: d * 24 + h.hour,
        day: d + 1,
        solarAcKw: h.solarAcKw,
        demandKw,
        gridImportKw: h.gridImportKw,
        socFrac: h.socFrac,
      });
      totalSolar += h.solarAcKw;
      totalDemand += demandKw;
      totalGrid += h.gridImportKw;
      minSoc = Math.min(minSoc, h.socFrac);
      maxSoc = Math.max(maxSoc, h.socFrac);
    }
    carrySoc = result.hours[result.hours.length - 1].socFrac;
  }

  return {
    days,
    points,
    totalSolarKwh: totalSolar,
    totalDemandKwh: totalDemand,
    totalGridImportKwh: totalGrid,
    minSocFrac: days > 0 ? minSoc : 0,
    maxSocFrac: days > 0 ? maxSoc : 0,
  };
}
