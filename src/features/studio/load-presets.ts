import { loadProfileFromDaily } from "@/domain/load-profiles";
import type { LoadPresetId } from "./types";

/**
 * Starting points for the Studio load builder. Each preset is a planning
 * template (never measured data): a daily energy, a 24-hour shape and, for
 * fleet sites, the EV charging the dispatch engine schedules on its own.
 */
export interface LoadPreset {
  id: Exclude<LoadPresetId, "custom">;
  label: string;
  description: string;
  dailyKwh: number;
  shape: number[];
  ev?: { chargerCount: number; chargerPowerKw: number; daytimeFlexibleKwh: number; eveningKwh: number };
}

const normalize = (shape: number[]) => {
  const sum = shape.reduce((a, b) => a + b, 0);
  return shape.map(value => value / sum);
};

export const LOAD_PRESETS: readonly LoadPreset[] = [
  {
    id: "residential",
    label: "Household",
    description: "Evening lighting, cooking and entertainment peak.",
    dailyKwh: 18,
    shape: normalize(loadProfileFromDaily(1, "residential")),
  },
  {
    id: "commercial",
    label: "Office or shop",
    description: "Weekday trading hours with a midday plateau.",
    dailyKwh: 120,
    shape: normalize(loadProfileFromDaily(1, "commercial")),
  },
  {
    id: "health-clinic",
    label: "Health clinic",
    description: "Vaccine cold chain around the clock, theatre and lab by day.",
    dailyKwh: 60,
    shape: normalize([3, 3, 3, 3, 3, 3.5, 4.5, 6, 7, 7.5, 7.5, 7.5, 7, 7, 7, 6.5, 6, 5.5, 5, 4.5, 4, 3.5, 3, 3]),
  },
  {
    id: "school",
    label: "Boarding school",
    description: "Classrooms and labs by day, dormitory lighting at night.",
    dailyKwh: 90,
    shape: normalize([1.5, 1.5, 1.5, 1.5, 2, 4, 5, 6, 6.5, 6.5, 6.5, 6.5, 6, 6.5, 6.5, 6, 4.5, 4, 6, 7, 6.5, 4, 2, 1.5]),
  },
  {
    id: "agro-processing",
    label: "Agro-processing",
    description: "Milling, cooling and drying on a single daytime shift.",
    dailyKwh: 260,
    shape: normalize([1, 1, 1, 1, 1, 1.5, 4, 8, 9, 9, 9, 9, 7, 9, 9, 8.5, 7, 3, 1.5, 1, 1, 1, 1, 1]),
  },
  {
    id: "ev-depot",
    label: "EV depot and boda swap",
    description: "Battery-swap cabinets for e-boda fleets plus overnight depot charging.",
    dailyKwh: 70,
    shape: normalize([2, 2, 2, 2, 2.5, 4, 5, 5.5, 5, 4.5, 4.5, 5, 5, 4.5, 4.5, 4.5, 5, 5.5, 6, 6, 5, 4, 3, 2.5]),
    ev: { chargerCount: 4, chargerPowerKw: 7, daytimeFlexibleKwh: 56, eveningKwh: 30 },
  },
];

export function presetCurve(preset: LoadPreset, dailyKwh = preset.dailyKwh): number[] {
  return preset.shape.map(fraction => round3(fraction * dailyKwh));
}

/**
 * The curve the system is sized and simulated against: today's demand grown
 * at a constant rate for the design horizon.
 */
export function designLoadCurve(kwByHour: readonly number[], growthPctPerYear: number, designYears: number): number[] {
  if (kwByHour.length !== 24) throw new Error("A load curve has 24 hourly values.");
  const factor = (1 + growthPctPerYear / 100) ** Math.max(0, designYears);
  return kwByHour.map(kw => round3(Math.max(0, kw) * factor));
}

const round3 = (value: number) => Math.round(value * 1000) / 1000;
