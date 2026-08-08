import { z } from "zod";

const optionalNumber = z.preprocess(
  (value) => value === "" || value === null ? undefined : Number(value),
  z.number().finite().nonnegative().optional(),
);

export const enableWaterSchema = z.object({
  siteId: z.string().uuid(),
  waterSourceType: z.enum(["borehole", "well", "surface-water", "utility", "mixed"]),
});

export const boreholeSchema = z.object({
  siteId: z.string().uuid(),
  assetCode: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(200),
  intendedUse: z.enum(["domestic", "irrigation", "livestock", "commercial", "industrial", "institutional", "mixed"]),
  countyRegion: z.string().trim().max(200).optional(),
  drilledDepthM: optionalNumber,
  effectiveDepthM: optionalNumber,
  expectedYieldM3H: optionalNumber,
});

export const testPumpingSchema = z.object({
  boreholeId: z.string().uuid(),
  testDate: z.string().date(),
  pumpingRateM3H: z.coerce.number().positive(),
  staticWaterLevelM: z.coerce.number().nonnegative(),
  pumpingWaterLevelM: z.coerce.number().positive(),
  safeDesignYieldM3H: optionalNumber,
  maxPumpingHoursDay: optionalNumber.refine((value) => value === undefined || value <= 24, "Maximum pumping time is 24 hours per day."),
});

export type WaterActionState = { error?: string; success?: string };
