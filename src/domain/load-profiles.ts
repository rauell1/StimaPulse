/**
 * Normalized 24-hour load shapes (each sums to 1). Used by the Plan UI to
 * synthesize an hourly profile from a daily-kWh estimate, and by the
 * engine fixtures. Basis is always recorded as "template" - measured
 * profiles replace these when demand data exists.
 */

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

/** Small, fast, seeded PRNG (mulberry32). Deterministic for a given seed. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A realistic daily load profile with seeded day-to-day variation.
 *
 * Real house loads are not the same every day, so this perturbs the base
 * template with per-hour jitter and occasional appliance spikes. It is
 * fully DETERMINISTIC for a given `seed` (no Math.random), so a saved run
 * reproduces exactly; a new seed produces a different but plausible day.
 * The total is renormalized to exactly `dailyKwh`, so the stated daily
 * consumption stays truthful and only the shape varies. `variabilityFrac`
 * of 0 returns the clean template.
 */
export function variedLoadProfile(
  dailyKwh: number,
  shapeId: LoadShapeId,
  seed: number,
  variabilityFrac: number,
): number[] {
  const base = loadProfileFromDaily(dailyKwh, shapeId);
  const v = Math.max(0, variabilityFrac);
  if (v === 0 || dailyKwh === 0) return base;

  const rand = mulberry32(seed);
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
  return raw.map((kw) => (kw / sum) * dailyKwh);
}
