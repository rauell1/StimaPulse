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
): number[] {
  const base = loadProfileFromDaily(dailyKwh, shapeId);
  const v = Math.max(0, variabilityFrac);
  if (v === 0 || dailyKwh === 0) return base;

  const rand = mulberry32(seed);
  const dayTotal = varyDailyTotal
    ? dailyKwh * (1 + v * (2 * rand() - 1))
    : dailyKwh;
  const raw = base.map((kw) => {
    // Symmetric jitter in [1 - v, 1 + v].
    let multiplier = 1 + v * (2 * rand() - 1);
    // Occasional appliance spike (kettle, iron, pump) scaled by variability.
    if (rand() < 0.18) multiplier += v * 2 * rand();
    return Math.max(0, kw * multiplier);
  });

  // Renormalize so the day still integrates to exactly dailyKwh.
  const sum = raw.reduce((a, b) => a + b, 0);
  if (sum === 0) return base;
  return raw.map((kw) => (kw / sum) * dayTotal);
}
