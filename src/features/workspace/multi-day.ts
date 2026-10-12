import { runPreview } from "@/domain/engine";
import {
  cloudWeatherCalendar,
  type WeatherState,
} from "@/domain/solar-clouds";
import type { SizingCatalog } from "@/domain/sizing/catalog";
import type { PersistedMultiDayOutlook, PreviewResult } from "@/domain/schema";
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
  daily: MultiDayDailySummary[];
  latest: Omit<PreviewResult, "metadata"> | null;
}

export interface MultiDayDailySummary {
  day: number;
  dayType: "weekday" | "weekend";
  weather: WeatherState;
  cloudinessFrac: number;
  solarKwh: number;
  demandKwh: number;
  gridImportKwh: number;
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
  const daily: MultiDayDailySummary[] = [];
  let latest: Omit<PreviewResult, "metadata"> | null = null;
  const weather = cloudWeatherCalendar(
    sizedDraft.solarSeed,
    days,
    sizedDraft.cloudinessPct / 100,
  );

  for (let d = 0; d < days; d += 1) {
    const bump = (seed: number) => ((seed - 1 + d) % 2_147_483_646) + 1;
    const inputs = draftToPreviewInputs(
      {
        ...sizedDraft,
        loadSeed: bump(sizedDraft.loadSeed),
        solarSeed: bump(sizedDraft.solarSeed),
        evSeed: bump(sizedDraft.evSeed),
      },
      { varyDailyLoadTotal: true, dayIndex: d, catalog },
    );
    inputs.cloudFactorByHour = weather[d].factors;
    if (carrySoc !== undefined) inputs.battery.initialSocFrac = carrySoc;

    const result = runPreview(inputs);
    latest = {
      hours: result.hours,
      dispatch: result.dispatch,
      financial: result.financial,
      warnings: result.warnings,
    };
    let daySolar = 0;
    let dayDemand = 0;
    let dayGrid = 0;
    let dayMinSoc = 1;
    let dayMaxSoc = 0;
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
      daySolar += h.solarAcKw;
      dayDemand += demandKw;
      dayGrid += h.gridImportKw;
      dayMinSoc = Math.min(dayMinSoc, h.socFrac);
      dayMaxSoc = Math.max(dayMaxSoc, h.socFrac);
    }
    daily.push({
      day: d + 1,
      dayType: d % 7 >= 5 ? "weekend" : "weekday",
      weather: weather[d].state,
      cloudinessFrac: weather[d].cloudinessFrac,
      solarKwh: daySolar,
      demandKwh: dayDemand,
      gridImportKwh: dayGrid,
      minSocFrac: dayMinSoc,
      maxSocFrac: dayMaxSoc,
    });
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
    daily,
    latest,
  };
}

export function persistMultiDayOutlook(result: MultiDayResult): PersistedMultiDayOutlook {
  return {
    version: "1",
    days: result.days,
    points: result.points,
    daily: result.daily,
    totalSolarKwh: result.totalSolarKwh,
    totalDemandKwh: result.totalDemandKwh,
    totalGridImportKwh: result.totalGridImportKwh,
    minSocFrac: result.minSocFrac,
    maxSocFrac: result.maxSocFrac,
  };
}

export function slicePersistedOutlook(
  outlook: PersistedMultiDayOutlook,
  days: number,
): MultiDayResult {
  const selectedDays = Math.max(1, Math.min(days, outlook.days));
  const points = outlook.points.filter((point) => point.day <= selectedDays);
  const daily = outlook.daily.filter((day) => day.day <= selectedDays);
  return {
    days: selectedDays,
    points,
    daily,
    totalSolarKwh: daily.reduce((sum, day) => sum + day.solarKwh, 0),
    totalDemandKwh: daily.reduce((sum, day) => sum + day.demandKwh, 0),
    totalGridImportKwh: daily.reduce((sum, day) => sum + day.gridImportKwh, 0),
    minSocFrac: Math.min(...daily.map((day) => day.minSocFrac)),
    maxSocFrac: Math.max(...daily.map((day) => day.maxSocFrac)),
    latest: null,
  };
}
