import { z } from "zod";

const optionalNumber = z.preprocess(
  (value) => value === "" || value === null ? undefined : Number(value),
  z.number().finite().nonnegative().optional(),
);

const requiredNumber = (label: string) =>
  z.preprocess(
    (v) => (v === "" || v === null ? undefined : Number(v)),
    z.number().finite({ message: `${label} is required.` }),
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
  maxPumpingHoursDay: optionalNumber.refine(
    (value) => value === undefined || value <= 24,
    "Maximum pumping time is 24 hours per day.",
  ),
  durationHours: optionalNumber,
  pumpIntakeDepthM: optionalNumber,
  recoveryTimeMinutes: optionalNumber,
  transmissivityM2Day: optionalNumber,
  comments: z.string().trim().max(2000).optional(),
});

export const pumpAssetSchema = z.object({
  boreholeId: z.string().uuid(),
  manufacturer: z.string().trim().max(200).optional(),
  model: z.string().trim().max(200).optional(),
  serialNumber: z.string().trim().max(200).optional(),
  pumpType: z.enum(["submersible", "surface", "borehole", "solar-dc", "other"]).default("submersible"),
  ratedFlowM3H: optionalNumber,
  ratedHeadM: optionalNumber,
  ratedPowerKw: optionalNumber,
  motorEfficiency: z.preprocess(
    (v) => (v === "" || v === null ? undefined : Number(v)),
    z.number().min(0).max(1).optional(),
  ),
  installationDepthM: optionalNumber,
  installationDate: z.string().date().optional().or(z.literal("")),
});

export const waterTankSchema = z.object({
  siteId: z.string().uuid(),
  name: z.string().trim().min(1).max(200),
  capacityM3: requiredNumber("Tank capacity"),
  usableFraction: z.preprocess(
    (v) => (v === "" || v === null ? undefined : Number(v)),
    z.number().min(0.01).max(1).default(1),
  ),
  elevationM: optionalNumber,
});

export const waterAssetEventSchema = z.object({
  boreholeId: z.string().uuid(),
  eventDate: z.string().date(),
  eventType: z.enum([
    "survey",
    "drilling",
    "test-pumping",
    "water-quality",
    "pump-installation",
    "solarization",
    "inspection",
    "maintenance",
    "overhaul",
    "repair",
    "other",
  ]),
  title: z.string().trim().min(1).max(300),
  notes: z.string().trim().max(3000).optional(),
});

export const waterDocumentSchema = z.object({
  boreholeId: z.string().uuid(),
  category: z.enum([
    "hydrogeological-survey",
    "wra-permit",
    "drilling-report",
    "borehole-completion",
    "test-pumping-report",
    "water-quality",
    "camera-inspection",
    "pump-datasheet",
    "pump-curve",
    "installation-report",
    "solar-design",
    "maintenance-report",
    "overhaul-report",
    "warranty",
    "photograph",
    "other",
  ]),
  title: z.string().trim().min(1).max(300),
  objectKey: z.string().trim().min(1).max(2000),
});

export const waterDemandSchema = z.object({
  boreholeId: z.string().uuid(),
  demandCategory: z.enum(["domestic", "irrigation", "livestock", "institutional", "commercial", "industrial", "mixed"]),
  estimatedDemandM3Day: requiredNumber("Daily demand"),
  peakDayDemandM3: optionalNumber,
  notes: z.string().trim().max(2000).optional(),
});

export const manualReadingSchema = z.object({
  boreholeId: z.string().uuid(),
  readingDate: z.string().date(),
  staticWaterLevelM: optionalNumber,
  pumpingWaterLevelM: optionalNumber,
  flowM3H: optionalNumber,
  powerKw: optionalNumber,
  tankLevelM3: optionalNumber,
  notes: z.string().trim().max(1000).optional(),
});

export type WaterActionState = { error?: string; success?: string };
