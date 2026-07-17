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
