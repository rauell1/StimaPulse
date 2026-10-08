import { z } from "zod";

const finite = z.number().finite();
const power = finite.min(0).max(1_000_000);
export const solarStudySchema = z.object({
  mode: z.enum(["standard", "bifacial", "carport"]).default("standard"),
  latitude: finite.min(-90).max(90),
  longitude: finite.min(-180).max(180),
  locationConfirmed: z.boolean().default(false),
  tiltDeg: finite.min(0).max(90).default(15),
  azimuthDeg: finite.min(0).max(360).default(0),
  rowHeightM: finite.min(0.5).max(10).default(2.5),
  rowWidthM: finite.min(0.5).max(10).default(2),
  rowPitchM: finite.min(1).max(30).default(5),
  albedo: finite.min(0).max(0.9).default(0.2),
  bifaciality: finite.min(0).max(1).default(0.7),
}).refine(v => v.rowPitchM > v.rowWidthM, { message: "Panel row spacing must exceed row width.", path: ["rowPitchM"] });
export type SolarStudy = z.infer<typeof solarStudySchema>;
export const scienceProvenanceSchema = z.object({
  service: z.string().min(1), modelVersion: z.string().min(1), generatedAt: z.iso.datetime(),
  inputHash: z.string().regex(/^[a-f0-9]{64}$/),
});
export const scienceUnavailableSchema = z.object({
  status: z.literal("unavailable"), reasonCode: z.enum(["not-configured", "timeout", "upstream-error", "validation-failed"]), message: z.string(),
});
export const solarWeatherSchema = z.object({
  startAt: z.iso.datetime({ offset: true }), timezone: z.string().min(1),
  source: z.string().min(1), datasetVersion: z.string().min(1), datasetHash: z.string().regex(/^[a-f0-9]{64}$/),
  poaWm2: z.array(finite.min(0).max(2500)).length(8760),
  ambientTempC: z.array(finite.min(-50).max(70)).length(8760),
  solarAcKw: z.array(power).length(8760),
  clippedKw: z.array(power).length(8760),
});
export const solarScienceResponseSchema = z.union([scienceUnavailableSchema, z.object({
  status: z.literal("available"), provenance: scienceProvenanceSchema,
  weather: solarWeatherSchema,
  monthlySolarKwh: z.array(finite.min(0).max(1e9)).length(12),
  losses: z.array(z.object({ label: z.string(), kwh: finite })),
  study: z.object({
    mode: z.enum(["standard", "bifacial", "carport"]),
    rearGainKwh: finite.min(0),
    geometry: solarStudySchema,
    illustration: z.array(z.object({ x: finite, y: finite })),
    radiance: z.union([scienceUnavailableSchema, z.object({ status: z.literal("available"), frontWm2: power, rearWm2: power, modelVersion: z.string(), scope: z.string() })]),
  }),
})]);
export type SolarScience = z.infer<typeof solarScienceResponseSchema>;
export const monitoringReadingSchema = z.object({ timestamp: z.iso.datetime({ offset: true }), solarKw: power.nullable(),
  poaWm2: finite.min(0).max(2500).nullable().optional(), ambientTempC: finite.min(-50).max(70).nullable().optional(), windMps: finite.min(0).max(100).nullable().optional(),
});
export const monitoringResponseSchema = z.union([scienceUnavailableSchema, z.object({
  status: z.literal("available"), provenance: scienceProvenanceSchema,
  sourceHash: z.string().regex(/^[a-f0-9]{64}$/),
  periodStart: z.string(), periodEnd: z.string(),
  totalReadings: z.number().int().min(0), validReadings: z.number().int().min(0),
  issues: z.array(z.object({ label: z.string(), count: z.number().int().min(0) })),
  actualKwh: finite.min(0), expectedKwh: finite.min(0).nullable(), performanceRatio: finite.min(0).nullable(),
  comparisonBasis: z.enum(["matched-weather", "typical-year", "unavailable"]),
  daily: z.array(z.object({ date: z.string(), actualKwh: finite.min(0), expectedKwh: finite.min(0).nullable() })).max(1462),
  advice: z.array(z.string()),
  historical: z.union([scienceUnavailableSchema, z.object({ status: z.literal("available"), soilingLossFrac: finite.min(0).max(1).nullable(), degradationFracPerYear: finite.min(-1).max(1).nullable(), capacityChanges: z.number().int().min(0) })]),
})]);
export type MonitoringAnalysis = z.infer<typeof monitoringResponseSchema>;
