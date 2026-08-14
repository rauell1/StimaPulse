import { z } from "zod";
import type { BuildableSystem } from "./sizing";
import type { AnnualSimulationResult } from "./annual-schema";

/**
 * Versioned domain contract (docs/DOMAIN_CONTRACT.md) as executable schemas.
 *
 * Conventions (normative):
 * - power kW, energy kWh; percentages are FRACTIONS 0-1; money is integer
 *   minor units tagged with an ISO 4217 currency code.
 * - The preview engine simulates one representative day at hourly
 *   resolution (24 steps); the contract allows finer resolutions later.
 * - No regional constant may appear in engine code - country, currency,
 *   tariff, emissions, and feed-in values all arrive through these inputs.
 */

export const SCHEMA_VERSION = "1.1.0";
const supportedSchemaVersion = z.union([z.literal("1.0.0"), z.literal(SCHEMA_VERSION)]);

const fraction = z.number().min(0).max(1);
const nonNegative = z.number().min(0).finite();
const positive = z.number().positive().finite();
const minorUnits = z.number().int().min(0);
const hour = z.number().int().min(0).max(23);

export const currencyCodeSchema = z.string().regex(/^[A-Z]{3}$/);

// --- Inputs -----------------------------------------------------------------

export const siteContextSchema = z.object({
  countryCode: z.string().regex(/^[A-Z]{2}$/),
  timezone: z.string().min(1),
  currency: currencyCodeSchema,
});

export const solarResourceSchema = z.object({
  /** Peak sun hours: daily plane-of-array insolation in kWh/m²/day. */
  peakSunHours: z.number().min(0).max(14),
  /** Average daytime ambient temperature, °C (drives cell-temp derating). */
  ambientTempC: z.number().min(-20).max(55),
  source: z.string().min(1),
  datasetVersion: z.string().min(1),
});

export const pvSystemSchema = z.object({
  dcKwp: nonNegative,
  /** Power temperature coefficient, fraction per °C (negative, e.g. -0.0038). */
  gammaFracPerC: z.number().min(-0.02).max(0),
  noctC: z.number().min(30).max(60).default(45),
  soilingLossFrac: fraction.default(0.03),
  otherLossFrac: fraction.default(0.08),
  degradationFracPerYear: fraction.default(0.005),
});

export const inverterSchema = z.object({
  acKw: positive,
  efficiencyFrac: z.number().min(0.5).max(1).default(0.96),
});

export const batterySchema = z.object({
  usableKwh: nonNegative,
  maxChargeKw: nonNegative,
  maxDischargeKw: nonNegative,
  roundTripEffFrac: z.number().min(0.5).max(1).default(0.9),
  reserveFrac: fraction.default(0.1),
  initialSocFrac: fraction.default(0.5),
});

export const generatorSchema = z.object({
  ratedKw: positive,
  litersPerKwh: positive,
  fuelCostPerLMinor: minorUnits,
  co2KgPerL: nonNegative,
});

export const gridConnectionSchema = z.object({
  available: z.boolean(),
  importLimitKw: positive.optional(),
  exportAllowed: z.boolean().default(false),
  exportLimitKw: positive.optional(),
  /** Hours of the representative day with a grid outage. */
  outageHours: z.array(hour).default([]),
});

export const tariffWindowSchema = z.object({
  startHour: hour,
  /** Exclusive end; a window may wrap midnight (endHour <= startHour). */
  endHour: z.number().int().min(1).max(24),
  pricePerKwhMinor: minorUnits,
});

export const tariffSchema = z.object({
  currency: currencyCodeSchema,
  /** Windows must cover all 24 hours (validated by the engine). */
  windows: z.array(tariffWindowSchema).min(1),
  /** Export credit per kWh; null = no export compensation in this market. */
  exportPricePerKwhMinor: minorUnits.nullable().default(null),
  source: z.string().min(1),
  version: z.string().min(1),
});

export const evSessionSchema = z.object({
  arrivalHour: hour,
  departureHour: hour,
  energyKwh: positive,
  maxPowerKw: positive,
  flexible: z.boolean().default(false),
});

export const evDemandSchema = z.object({
  chargers: z.object({ count: z.number().int().min(0), powerKw: nonNegative }),
  sessions: z.array(evSessionSchema).default([]),
});

export const financialAssumptionsSchema = z.object({
  currency: currencyCodeSchema,
  capexMinor: minorUnits,
  omPerYearMinor: minorUnits,
  discountRateFrac: z.number().min(0).max(0.5),
  analysisYears: z.number().int().min(1).max(40),
  tariffEscalationFracPerYear: z.number().min(-0.1).max(0.3).default(0),
  omEscalationFracPerYear: z.number().min(-0.1).max(0.3).default(0),
  replacements: z
    .array(z.object({ year: z.number().int().min(1), costMinor: minorUnits }))
    .default([]),
});

export const previewInputsSchema = z.object({
  schemaVersion: supportedSchemaVersion,
  site: siteContextSchema,
  solarResource: solarResourceSchema,
  pv: pvSystemSchema,
  inverter: inverterSchema,
  battery: batterySchema,
  generator: generatorSchema.optional(),
  grid: gridConnectionSchema,
  tariff: tariffSchema,
  /** Site load in kW for each of the 24 representative hours. */
  loadKwByHour: z.array(nonNegative).length(24),
  /**
   * Clear-sky factor per hour in [0, 1] modeling cloud cover; 1 = clear.
   * Defaults to a clear day so existing inputs and fixtures are unchanged.
   */
  cloudFactorByHour: z
    .array(z.number().min(0).max(1))
    .length(24)
    .default(() => new Array(24).fill(1)),
  ev: evDemandSchema,
  financial: financialAssumptionsSchema,
  /** Versions of the regional data records the inputs came from. */
  regionalDataVersions: z.record(z.string(), z.string()).default({}),
  /** Immutable equipment, cable and BOM selection used for this calculation. */
  engineeringSizing: z.custom<BuildableSystem>(
    (value) => typeof value === "object" && value !== null && "catalogVersion" in value && "bom" in value,
    "Invalid engineering sizing snapshot",
  ).optional(),
});

export type PreviewInputs = z.infer<typeof previewInputsSchema>;
export type Tariff = z.infer<typeof tariffSchema>;
export type EvSession = z.infer<typeof evSessionSchema>;

// --- Results ----------------------------------------------------------------

export interface HourFlow {
  hour: number;
  solarAcKw: number;
  loadKw: number;
  evKw: number;
  /** + charging, − discharging (AC-side power). */
  batteryKw: number;
  socFrac: number;
  gridImportKw: number;
  gridExportKw: number;
  generatorKw: number;
  curtailedKw: number;
  unservedKw: number;
  priceMinorPerKwh: number;
}

export interface DispatchSummary {
  solarKwhDay: number;
  loadKwhDay: number;
  evKwhDay: number;
  evUnservedKwhDay: number;
  gridImportKwhDay: number;
  gridExportKwhDay: number;
  generatorKwhDay: number;
  curtailedKwhDay: number;
  unservedKwhDay: number;
  batteryThroughputKwhDay: number;
  selfConsumptionFrac: number | null;
  renewableFrac: number | null;
  minSocFrac: number;
  maxSocFrac: number;
  clippedKwhDay: number;
  conservationResidualKwh: number;
}

export interface FinancialSummary {
  currency: string;
  baselineCostDayMinor: number;
  systemCostDayMinor: number;
  savingsDayMinor: number;
  savingsYear1Minor: number;
  npvMinor: number;
  irrFrac: number | null;
  mirrFrac: number | null;
  lcoeMinorPerKwh: number | null;
  simplePaybackYears: number | null;
  discountedPaybackYears: number | null;
  lifetimeSavingsMinor: number;
  co2AvoidedKgYear: number | null;
}

export interface ValidationWarning {
  code: string;
  severity: "info" | "warning" | "error";
  message: string;
}

export interface EngineMetadata {
  engineName: string;
  engineVersion: string;
  schemaVersion: string;
  authority: "preview" | "authoritative";
  regionalDataVersions: Record<string, string>;
  createdAt: string;
}

export interface PreviewResult {
  hours: HourFlow[];
  dispatch: DispatchSummary;
  financial: FinancialSummary;
  warnings: ValidationWarning[];
  metadata: EngineMetadata;
  /** Deterministic 60-day series persisted at run creation. Absent on legacy runs. */
  outlook?: PersistedMultiDayOutlook;
  /** Decision-grade chronological summary. Full interval series is kept out of
   * the database JSON row and belongs in the immutable report artifact. */
  annual?: Omit<AnnualSimulationResult, "intervals">;
}

export interface PersistedMultiDayPoint {
  t: number;
  day: number;
  solarAcKw: number;
  demandKw: number;
  gridImportKw: number;
  socFrac: number;
}

export interface PersistedMultiDayDailySummary {
  day: number;
  dayType: "weekday" | "weekend";
  weather: "clear" | "mixed" | "cloudy" | "overcast";
  cloudinessFrac: number;
  solarKwh: number;
  demandKwh: number;
  gridImportKwh: number;
  minSocFrac: number;
  maxSocFrac: number;
}

export interface PersistedMultiDayOutlook {
  version: "1";
  days: number;
  points: PersistedMultiDayPoint[];
  daily: PersistedMultiDayDailySummary[];
  totalSolarKwh: number;
  totalDemandKwh: number;
  totalGridImportKwh: number;
  minSocFrac: number;
  maxSocFrac: number;
}
