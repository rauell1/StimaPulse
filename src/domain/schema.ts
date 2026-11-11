import { z } from "zod";
import type { BuildableSystem } from "./sizing";
import type { AnnualSimulationResult } from "./annual-schema";
import { solarStudySchema, type SolarScience, type MonitoringAnalysis } from "./solar-science";
import type { DesignAssessment } from "./design-assessment";
import type { SensitivityResult } from "./sensitivity";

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

export const SCHEMA_VERSION = "1.5.0";
const supportedSchemaVersion = z.union([
  z.literal("1.0.0"),
  z.literal("1.1.0"),
  z.literal("1.2.0"),
  z.literal("1.3.0"),
  z.literal("1.4.0"),
  z.literal(SCHEMA_VERSION),
]);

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
  /** Calendar month (1-12) the representative day stands for. */
  month: z.number().int().min(1).max(12).optional(),
  /** Seasonal plane-of-array insolation per month, Jan-Dec. Present on v1.2.0 inputs. */
  monthlyPeakSunHours: z.array(z.number().min(0).max(14)).length(12).optional(),
  /** Seasonal average daytime ambient temperature per month, Jan-Dec (°C). */
  monthlyAmbientTempC: z.array(z.number().min(-30).max(55)).length(12).optional(),
  /** Assumed fixed-tilt plane angle behind the insolation values. */
  tiltDeg: z.number().min(0).max(90).optional(),
  /** Horizontal radiation must be transposed before panel-plane use. */
  irradianceBasis: z.enum(["horizontal", "panel-plane"]).optional(),
  study: solarStudySchema.optional(),
  /**
   * Hourly shade factor per calendar month (12 rows x 24 hours), 1 = fully
   * unshaded. Multiplies plane-of-array irradiance before the cell model, so
   * rooftop/obstacle shading losses are quantified (raster-derived values
   * land here). Absent = no shading; legacy inputs unchanged.
   */
  shadeFactorByMonthHour: z
    .array(z.array(fraction).length(24))
    .length(12)
    .optional(),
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
  /**
   * Light reflected off the module glass at oblique sun angles. PVGIS reports
   * about 3% for 15-35 degree fixed arrays in the supported markets. Absent on
   * legacy inputs (treated as 0).
   */
  incidenceAngleLossFrac: fraction.default(0),
  degradationFracPerYear: fraction.default(0.005),
  /** Output fraction lost to snow cover in `snowLossMonths` (0 = never). */
  snowLossFrac: fraction.default(0),
  /** Calendar months (1-12) where the snow-cover derate applies. */
  snowLossMonths: z.array(z.number().int().min(1).max(12)).default([]),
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
  /**
   * Backed-up (essential) load during a grid outage, kW. When set and no
   * generator is present, load above it is shed during outage hours rather
   * than counted as unserved. Absent = the whole load stays connected.
   */
  outageEssentialLoadKw: nonNegative.optional(),
});

export const tariffWindowSchema = z.object({
  startHour: hour,
  /** Exclusive end; a window may wrap midnight (endHour <= startHour). */
  endHour: z.number().int().min(1).max(24),
  pricePerKwhMinor: minorUnits,
});

/**
 * Who reviewed the prices and where they came from. A web link is optional so
 * a paper bill can be recorded by description (e.g. "KPLC bill for September
 * 2026, account ending 1234"); at least one of the two is always required.
 */
export const tariffEvidenceSchema = z.object({
  sourceUrl: z.url().optional(),
  sourceDescription: z.string().trim().min(1).max(200).optional(),
  reviewedAt: z.iso.date(),
  reviewedBy: z.string().min(1),
  effectiveFrom: z.iso.date(),
  effectiveTo: z.iso.date().nullable(),
}).refine(evidence => evidence.sourceUrl !== undefined || evidence.sourceDescription !== undefined, {
  message: "Describe the bill or price schedule, or add a link to it.",
  path: ["sourceDescription"],
});

export const tariffSchema = z.object({
  evidence: tariffEvidenceSchema.optional(),
  currency: currencyCodeSchema,
  /** Windows must cover all 24 hours (validated by the engine). */
  windows: z.array(tariffWindowSchema).min(1),
  /** Export credit per kWh; null = no export compensation in this market. */
  exportPricePerKwhMinor: minorUnits.nullable().default(null),
  /**
   * Demand charge per kW of monthly peak import, minor units per kW per
   * month. The dominant C&I battery value driver (India/SEA). Absent = the
   * utility bills no demand charge. The annual engine applies it against
   * each calendar month's true peak import.
   */
  demandChargePerKwMinor: minorUnits.optional(),
  /**
   * How exported energy settles against imports:
   * - "feed-in" (EU net billing, Japan FIP, UK SEG): every exported kWh is
   *   credited at `exportPricePerKwhMinor`, independently of imports.
   * - "net-metering" (India time-aware, Vietnam): within each billing
   *   period, exports first offset imports inside the same time window
   *   (price band); only the net import is charged, and a surplus export
   *   is credited at `exportPricePerKwhMinor` when one is set (else lost).
   */
  netting: z.enum(["feed-in", "net-metering"]).default("feed-in"),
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
  /** Non-essential load disconnected during a grid outage (absent on legacy runs). */
  shedKw?: number;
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
  /** Non-essential load shed during grid outages (absent on legacy runs). */
  shedKwhDay?: number;
  batteryThroughputKwhDay: number;
  selfConsumptionFrac: number | null;
  renewableFrac: number | null;
  minSocFrac: number;
  maxSocFrac: number;
  clippedKwhDay: number;
  conservationResidualKwh: number;
  /**
   * Demand-charge metrics for the representative day. `baselinePeakImportKw`
   * is the import peak without battery discharge (solar present, battery
   * disabled); `peakImportKw` is the system's peak with the battery shaving.
   * Savings apply the tariff's demand-charge rate to the shaved kW; the
   * month figure treats the day peak as the month peak, and the year figure
   * is that estimate x 12 (labeled as such in the UI).
   */
  baselinePeakImportKw: number;
  peakImportKw: number;
  demandChargeSavingMonthMinor: number;
  demandChargeSavingYearMinor: number;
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
  dieselDisplacedLitersYear?: number | null;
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
  /** Design sub-scores from the saved annual run (authoritative runs since Studio). */
  designAssessment?: DesignAssessment;
  /** One-at-a-time economic sensitivity, computed with the run and saved with it. */
  sensitivity?: SensitivityResult;
  solarScience?: SolarScience;
  monitoring?: MonitoringAnalysis;
  measuredReadings?: import("./measured-readings").MeasuredReadingsSummary;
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
