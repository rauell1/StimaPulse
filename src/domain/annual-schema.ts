import { z } from "zod";

export const ANNUAL_SCHEMA_VERSION = "2.1.0";
export const annualResolutionSchema = z.union([
  z.literal(15),
  z.literal(30),
  z.literal(60),
]);

const finiteNonNegative = z.number().finite().min(0);
const fraction = z.number().finite().min(0).max(1);
const minorUnits = z.number().int().min(0);

export const annualSimulationInputsSchema = z
  .object({
    schemaVersion: z.literal(ANNUAL_SCHEMA_VERSION),
    resolutionMinutes: annualResolutionSchema,
    startAt: z.iso.datetime({ offset: true }),
    timezone: z.string().min(1),
    currency: z.string().regex(/^[A-Z]{3}$/),
    series: z.object({
      poaIrradianceWm2: z.array(finiteNonNegative).min(1).max(35_136),
      ambientTempC: z.array(z.number().finite().min(-50).max(70)).min(1).max(35_136),
      loadKw: z.array(finiteNonNegative).min(1).max(35_136),
      evKw: z.array(finiteNonNegative).min(1).max(35_136),
      /** Already-modelled net AC: losses and temperature must not be applied twice. */
      solarAcKw: z.array(finiteNonNegative).min(1).max(35_136).optional(),
    }),
    pv: z.object({
      dcKwp: finiteNonNegative,
      gammaFracPerC: z.number().finite().min(-0.02).max(0),
      noctC: z.number().finite().min(30).max(60),
      soilingLossFrac: fraction,
      otherLossFrac: fraction,
      availabilityFrac: fraction,
      incidenceAngleLossFrac: fraction.default(0),
      degradationFracPerYear: fraction,
    }),
    inverter: z.object({
      acKw: z.number().finite().positive(),
      efficiencyFrac: z.number().finite().min(0.5).max(1),
    }),
    battery: z.object({
      usableKwh: finiteNonNegative,
      maxChargeKw: finiteNonNegative,
      maxDischargeKw: finiteNonNegative,
      roundTripEffFrac: z.number().finite().min(0.5).max(1),
      reserveFrac: fraction,
      initialSocFrac: fraction,
      calendarFadeFracPerYear: fraction,
      warrantedEquivalentCycles: z.number().int().positive().nullable(),
    }),
    generator: z
      .object({
        ratedKw: z.number().finite().positive(),
        minimumLoadFrac: fraction,
        litersPerKwh: z.number().finite().positive(),
        fuelCostPerLiterMinor: minorUnits,
        co2KgPerLiter: finiteNonNegative,
      })
      .optional(),
    grid: z.object({
      available: z.boolean(),
      importLimitKw: z.number().finite().positive().optional(),
      exportAllowed: z.boolean(),
      exportLimitKw: z.number().finite().positive().optional(),
      outageIndices: z.array(z.number().int().min(0)).default([]),
      /** Backed-up load during outages; above it, load is shed when no generator is present. */
      outageEssentialLoadKw: finiteNonNegative.optional(),
      emissionsKgPerKwh: finiteNonNegative.nullable(),
    }),
    tariff: z.object({
      source: z.string().min(1),
      version: z.string().min(1),
      importPriceMinorPerKwh: z.array(minorUnits).min(1).max(35_136),
      exportPriceMinorPerKwh: minorUnits.nullable(),
      // "feed-in" credits every export; "net-metering" nets exports against
      // imports within the same price band per month before billing.
      netting: z.enum(["feed-in", "net-metering"]),
      demandChargeMinorPerKwByMonth: z.array(minorUnits).length(12),
      fixedChargeMinorPerMonth: minorUnits,
    }),
    financial: z.object({
      capexMinor: minorUnits,
      annualOmMinor: minorUnits,
      analysisYears: z.number().int().min(1).max(40),
      discountRateFrac: z.number().finite().min(0).max(0.5),
      tariffEscalationFracPerYear: z.number().finite().min(-0.1).max(0.3),
      replacements: z
        .array(z.object({ year: z.number().int().positive(), costMinor: minorUnits }))
        .default([]),
    }),
    provenance: z.object({
      weatherSource: z.string().min(1),
      weatherDatasetVersion: z.string().min(1),
      loadSource: z.string().min(1),
      regionalDataVersions: z.record(z.string(), z.string()),
    }),
  })
  .superRefine((value, context) => {
    const lengths = [
      value.series.poaIrradianceWm2.length,
      value.series.ambientTempC.length,
      value.series.loadKw.length,
      value.series.evKw.length,
      value.tariff.importPriceMinorPerKwh.length,
    ];
    if (!lengths.every((length) => length === lengths[0])) {
      context.addIssue({
        code: "custom",
        path: ["series"],
        message: "Weather, load, EV, and tariff series must have identical lengths.",
      });
    }
    if (value.series.solarAcKw && value.series.solarAcKw.length !== lengths[0]) context.addIssue({ code: "custom", path: ["series", "solarAcKw"], message: "Solar AC series must match weather and demand lengths." });
    const expected = (365 * 24 * 60) / value.resolutionMinutes;
    const leapExpected = (366 * 24 * 60) / value.resolutionMinutes;
    if (lengths[0] !== expected && lengths[0] !== leapExpected) {
      context.addIssue({
        code: "custom",
        path: ["series"],
        message: `A chronological annual run requires ${expected} points (${leapExpected} for a leap year).`,
      });
    }
    if (value.grid.outageIndices.some((index) => index >= lengths[0])) {
      context.addIssue({
        code: "custom",
        path: ["grid", "outageIndices"],
        message: "Grid outage indices must refer to an interval in the supplied series.",
      });
    }
  });

export type AnnualSimulationInputs = z.infer<typeof annualSimulationInputsSchema>;

export interface AnnualIntervalFlow {
  timestamp: string;
  solarAcKw: number;
  loadKw: number;
  evKw: number;
  batteryKw: number;
  socFrac: number;
  gridImportKw: number;
  gridExportKw: number;
  generatorKw: number;
  curtailedKw: number;
  unservedKw: number;
  /** Non-essential load disconnected during a grid outage. */
  shedKw?: number;
  priceMinorPerKwh: number;
}

export interface AnnualPeriodSummary {
  solarKwh: number;
  loadKwh: number;
  evKwh: number;
  gridImportKwh: number;
  gridExportKwh: number;
  generatorKwh: number;
  curtailedKwh: number;
  unservedKwh: number;
  /** Non-essential load shed during grid outages. */
  shedKwh?: number;
  batteryThroughputKwh: number;
  importEnergyCostMinor: number;
  exportCreditMinor: number;
  demandChargeMinor: number;
  fixedChargeMinor: number;
}

export interface AnnualSimulationResult {
  intervals: AnnualIntervalFlow[];
  months: Array<AnnualPeriodSummary & { month: number; peakImportKw: number }>;
  annual: AnnualPeriodSummary & {
    renewableFrac: number | null;
    selfConsumptionFrac: number | null;
    equivalentBatteryCycles: number;
    endingBatteryCapacityKwh: number;
    outageHours: number;
    gridCo2Kg: number | null;
    generatorCo2Kg: number;
    conservationResidualKwh: number;
  };
  financial: {
    currency: string;
    yearOneOperatingCostMinor: number;
    lifecycleCostMinor: number;
    discountedLifecycleCostMinor: number;
  };
  metadata: {
    engineName: "StimaPulse-annual-ts";
    engineVersion: string;
    schemaVersion: typeof ANNUAL_SCHEMA_VERSION;
    authority: "authoritative";
    intervalCount: number;
    provenance: AnnualSimulationInputs["provenance"];
  };
}
