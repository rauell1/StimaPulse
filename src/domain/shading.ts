import { irradianceShape } from "./engine/solar";

/**
 * Rooftop shading model.
 *
 * Shade is an hourly factor per month (1 = unshaded) that multiplies
 * plane-of-array irradiance in the solar engine before the cell model -
 * the same shape raster-derived hourly-shade data (e.g. Google Solar API
 * dataLayers) provides. The presets below are editable UI starting points;
 * the contract field (`solarResource.shadeFactorByMonthHour`) accepts any
 * 12x24 grid, so measured raster values can flow in directly.
 */

export type ShadePresetId = "none" | "morning" | "afternoon" | "heavy";

export interface ShadePreset {
  id: ShadePresetId;
  label: string;
  description: string;
  /** 24 hourly factors (1 = unshaded); applied to every month. */
  factors: number[];
}

function withShadedHours(shadedHours: number[], value: number): number[] {
  const row = new Array<number>(24).fill(1);
  for (const hour of shadedHours) row[hour] = value;
  return row;
}

export const SHADE_PRESETS: Record<ShadePresetId, ShadePreset> = {
  none: {
    id: "none",
    label: "No shading",
    description: "Clear rooftop with no obstacles.",
    factors: new Array(24).fill(1),
  },
  morning: {
    id: "morning",
    label: "Morning shading",
    description: "Obstacles to the east shade the early daylight hours.",
    factors: withShadedHours([6, 7, 8, 9], 0.6).map((factor, hour) =>
      hour === 10 ? 0.9 : factor,
    ),
  },
  afternoon: {
    id: "afternoon",
    label: "Afternoon shading",
    description: "Obstacles to the west shade the late daylight hours.",
    factors: withShadedHours([15, 16, 17, 18], 0.6).map((factor, hour) =>
      hour === 14 ? 0.9 : factor,
    ),
  },
  heavy: {
    id: "heavy",
    label: "Heavy shading",
    description: "Dense obstacles shade most of the daylight hours.",
    factors: withShadedHours([6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18], 0.6).map(
      (factor, hour) => (hour === 6 || hour === 18 ? 0.85 : factor),
    ),
  },
};

/** 12x24 grid for a preset (same row every month); "none" → undefined. */
export function shadeGridFor(preset: ShadePresetId): number[][] | undefined {
  if (preset === "none") return undefined;
  const row = SHADE_PRESETS[preset].factors;
  return Array.from({ length: 12 }, () => [...row]);
}

/**
 * Irradiance-weighted average shading loss across the year, 0-1. Each hour's
 * shade deficit is weighted by that hour's share of its month's insolation,
 * so a shaded midday hour (high irradiance) costs more than a shaded dawn.
 */
export function shadingLossFrac(
  shadeFactorByMonthHour: number[][],
  monthlyPeakSunHours: number[],
): number {
  const shape = irradianceShape();
  let total = 0;
  let lost = 0;
  for (let month = 0; month < 12; month++) {
    const monthWeight = monthlyPeakSunHours[month] ?? 0;
    for (let hour = 0; hour < 24; hour++) {
      const weight = monthWeight * shape[hour];
      total += weight;
      lost += (1 - (shadeFactorByMonthHour[month]?.[hour] ?? 1)) * weight;
    }
  }
  return total > 0 ? lost / total : 0;
}
