/**
 * Normalized 24-hour load shapes (each sums to 1). Used by the Plan UI to
 * synthesize an hourly profile from a daily-kWh estimate, and by the
 * engine fixtures. Basis is always recorded as "template" - measured
 * profiles replace these when demand data exists.
 */

import { mulberry32 } from "./rng";

export type LoadShapeId = "residential" | "commercial" | "flat";

export const LOAD_SHAPES: Record<LoadShapeId, { label: string; shape: number[] }> = {
  residential: {
    label: "Residential (evening peak)",
    shape: [
      0.02, 0.015, 0.015, 0.015, 0.02, 0.03, 0.05, 0.055, 0.04, 0.03, 0.03,
      0.03, 0.03, 0.03, 0.03, 0.035, 0.045, 0.06, 0.08, 0.09, 0.085, 0.07,
      0.045, 0.03,
    ],
  },
  commercial: {
    label: "Commercial (daytime)",
    shape: [
      0.015, 0.015, 0.015, 0.015, 0.02, 0.03, 0.045, 0.06, 0.07, 0.075,
      0.075, 0.075, 0.075, 0.075, 0.075, 0.07, 0.06, 0.05, 0.04, 0.03, 0.02,
      0.015, 0.015, 0.015,
    ],
  },
  flat: { label: "Flat (constant)", shape: new Array(24).fill(1 / 24) },
};

export function loadProfileFromDaily(
  dailyKwh: number,
  shapeId: LoadShapeId,
): number[] {
  // Normalize so the day integrates to exactly dailyKwh even if a
  // hand-tuned shape doesn't sum to 1.
  const { shape } = LOAD_SHAPES[shapeId];
  const sum = shape.reduce((a, b) => a + b, 0);
  return shape.map((f) => (f / sum) * dailyKwh);
}

/**
 * A realistic daily load profile with seeded day-to-day variation.
 *
 * Real house loads are not the same every day, so this perturbs the base
 * template with per-hour jitter and occasional appliance spikes. It is
 * fully DETERMINISTIC for a given `seed` (no Math.random), so a saved run
 * reproduces exactly; a new seed produces a different but plausible day.
 * By default the total is renormalized to exactly `dailyKwh`, so a single-day
 * preview preserves the stated consumption. Multi-day callers can pass
 * `varyDailyTotal` to treat `dailyKwh` as the seeded long-run mean and let each
 * simulated day vary symmetrically by up to `variabilityFrac`.
 */
export function variedLoadProfile(
  dailyKwh: number,
  shapeId: LoadShapeId,
  seed: number,
  variabilityFrac: number,
  varyDailyTotal = false,
  dayIndex = 0,
): number[] {
  const template = loadProfileFromDaily(dailyKwh, shapeId);
  const v = Math.max(0, variabilityFrac);
  if (dailyKwh === 0) return template;

  const weekend = dayIndex % 7 >= 5;
  const activity = template.map((kw, hour) => {
    if (!weekend || shapeId === "flat") return kw;
    if (shapeId === "commercial") {
      return kw * (hour >= 8 && hour < 18 ? 0.55 : 0.8);
    }
    if (hour >= 7 && hour < 11) return kw * 1.35;
    if (hour >= 18 && hour < 23) return kw * 1.12;
    return kw * 0.9;
  });
  if (v === 0) return template;

  const rand = mulberry32(seed);
  const calendarMultiplier = weekend
    ? shapeId === "commercial" ? 0.62 : shapeId === "residential" ? 1.1 : 1
    : 1;
  const dayTotal = varyDailyTotal
    ? dailyKwh * calendarMultiplier * (1 + v * (2 * rand() - 1))
    : dailyKwh;
  const raw = activity.map((kw, hour) => {
    // Symmetric jitter in [1 - v, 1 + v].
    let multiplier = 1 + v * (2 * rand() - 1);
    // Activity events cluster in occupied hours rather than appearing evenly.
    const occupied = shapeId === "commercial"
      ? hour >= 7 && hour < 19
      : hour >= 5 && hour < 23;
    if (occupied && rand() < 0.2) multiplier += v * 2.4 * rand();
    return Math.max(0, kw * multiplier);
  });

  // Renormalize so the day still integrates to exactly dailyKwh.
  const sum = raw.reduce((a, b) => a + b, 0);
  if (sum === 0) return template;
  return raw.map((kw) => (kw / sum) * dayTotal);
}
