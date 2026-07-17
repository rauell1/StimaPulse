import { z } from "zod";
import { SCHEMA_VERSION, type PreviewInputs } from "@/domain/schema";
import { loadProfileFromDaily, type LoadShapeId } from "@/domain/load-profiles";
import { SUPPORTED_MARKETS, type SupportedMarket } from "./schemas";

/**
 * The Plan stepper's editable draft, and its mapping onto the versioned
 * engine contract. Draft values are major currency units and 0–100
 * percentages (what people type); `draftToPreviewInputs` converts to the
 * contract's minor units and 0–1 fractions in exactly one place.
 *
 * Defaults below are generic engineering starting points, labeled as
 * defaults in the UI. They are NOT regional data — tariff prices default
 * to zero and must come from the user (or, later, a reviewed preset).
 */

/**
 * Server-side validation of client-sent drafts. Bounds mirror the domain
 * contract; anything outside them is rejected before persistence.
 */
export const planDraftSchema = z.object({
  countryCode: z.enum(
    SUPPORTED_MARKETS.map((m) => m.countryCode) as [string, ...string[]],
  ),
  peakSunHours: z.number().min(0).max(14),
  ambientTempC: z.number().min(-20).max(55),
  dailyLoadKwh: z.number().min(0).max(1_000_000),
  loadShape: z.enum(["residential", "commercial", "flat"]),
  gridAvailable: z.boolean(),
  exportAllowed: z.boolean(),
  offPeakPriceMajor: z.number().min(0).max(1_000_000),
  peakPriceMajor: z.number().min(0).max(1_000_000),
  peakStartHour: z.number().int().min(0).max(23),
  peakEndHour: z.number().int().min(1).max(24),
  evChargerCount: z.number().int().min(0).max(1000),
  evChargerPowerKw: z.number().min(0).max(1000),
  evDaytimeFlexibleKwh: z.number().min(0).max(100_000),
  evEveningKwh: z.number().min(0).max(100_000),
  pvKwp: z.number().min(0).max(100_000),
  inverterAcKw: z.number().min(0).max(100_000),
  batteryKwh: z.number().min(0).max(1_000_000),
  batteryPowerKw: z.number().min(0).max(100_000),
  reservePct: z.number().min(0).max(80),
  hasGenerator: z.boolean(),
  generatorKw: z.number().min(0).max(100_000),
  fuelPricePerLMajor: z.number().min(0).max(1_000_000),
  capexMajor: z.number().min(0).max(1e12),
  omPerYearMajor: z.number().min(0).max(1e12),
  discountRatePct: z.number().min(0).max(50),
  analysisYears: z.number().int().min(1).max(40),
  escalationPct: z.number().min(-10).max(30),
});

export interface PlanDraft {
  countryCode: string;
  peakSunHours: number;
  ambientTempC: number;
  dailyLoadKwh: number;
  loadShape: LoadShapeId;
  gridAvailable: boolean;
  exportAllowed: boolean;
  offPeakPriceMajor: number;
  peakPriceMajor: number;
  peakStartHour: number;
  peakEndHour: number;
  evChargerCount: number;
  evChargerPowerKw: number;
  evDaytimeFlexibleKwh: number;
  evEveningKwh: number;
  pvKwp: number;
  inverterAcKw: number;
  batteryKwh: number;
  batteryPowerKw: number;
  reservePct: number;
  hasGenerator: boolean;
  generatorKw: number;
  fuelPricePerLMajor: number;
  capexMajor: number;
  omPerYearMajor: number;
  discountRatePct: number;
  analysisYears: number;
  escalationPct: number;
}

export function defaultDraft(): PlanDraft {
  return {
    countryCode: "KE",
    peakSunHours: 5.5,
    ambientTempC: 25,
    dailyLoadKwh: 30,
    loadShape: "residential",
    gridAvailable: true,
    exportAllowed: false,
    offPeakPriceMajor: 0,
    peakPriceMajor: 0,
    peakStartHour: 18,
    peakEndHour: 22,
    evChargerCount: 0,
    evChargerPowerKw: 7,
    evDaytimeFlexibleKwh: 0,
    evEveningKwh: 0,
    pvKwp: 6,
    inverterAcKw: 5,
    batteryKwh: 10,
    batteryPowerKw: 5,
    reservePct: 10,
    hasGenerator: false,
    generatorKw: 8,
    fuelPricePerLMajor: 0,
    capexMajor: 0,
    omPerYearMajor: 0,
    discountRatePct: 10,
    analysisYears: 20,
    escalationPct: 3,
  };
}

export function marketFor(countryCode: string): SupportedMarket {
  return (
    SUPPORTED_MARKETS.find((m) => m.countryCode === countryCode) ??
    SUPPORTED_MARKETS[0]
  );
}

export function toMinor(major: number, exponent: number): number {
  return Math.round(major * 10 ** exponent);
}

export function draftToPreviewInputs(draft: PlanDraft): PreviewInputs {
  const market = marketFor(draft.countryCode);
  const minor = (major: number) => toMinor(major, market.minorUnitExponent);

  const offPeak = minor(draft.offPeakPriceMajor);
  const peak = minor(draft.peakPriceMajor);
  const hasPeakWindow =
    peak > offPeak && draft.peakEndHour > draft.peakStartHour;

  const windows = hasPeakWindow
    ? [
        { startHour: 0, endHour: draft.peakStartHour, pricePerKwhMinor: offPeak },
        { startHour: draft.peakStartHour, endHour: draft.peakEndHour, pricePerKwhMinor: peak },
        ...(draft.peakEndHour < 24
          ? [{ startHour: draft.peakEndHour, endHour: 24, pricePerKwhMinor: offPeak }]
          : []),
      ]
    : [{ startHour: 0, endHour: 24, pricePerKwhMinor: offPeak }];

  const sessions = [];
  if (draft.evDaytimeFlexibleKwh > 0) {
    sessions.push({
      arrivalHour: 8,
      departureHour: 17,
      energyKwh: draft.evDaytimeFlexibleKwh,
      maxPowerKw: draft.evChargerPowerKw,
      flexible: true,
    });
  }
  if (draft.evEveningKwh > 0) {
    sessions.push({
      arrivalHour: 18,
      departureHour: 23,
      energyKwh: draft.evEveningKwh,
      maxPowerKw: draft.evChargerPowerKw,
      flexible: false,
    });
  }

  return {
    schemaVersion: SCHEMA_VERSION,
    site: {
      countryCode: market.countryCode,
      timezone: market.timezone,
      currency: market.currency,
    },
    solarResource: {
      peakSunHours: draft.peakSunHours,
      ambientTempC: draft.ambientTempC,
      source: "user-input",
      datasetVersion: "draft",
    },
    pv: {
      dcKwp: draft.pvKwp,
      gammaFracPerC: -0.0038,
      noctC: 45,
      soilingLossFrac: 0.03,
      otherLossFrac: 0.08,
      degradationFracPerYear: 0.005,
    },
    inverter: { acKw: Math.max(draft.inverterAcKw, 0.1), efficiencyFrac: 0.96 },
    battery: {
      usableKwh: draft.batteryKwh,
      maxChargeKw: draft.batteryPowerKw,
      maxDischargeKw: draft.batteryPowerKw,
      roundTripEffFrac: 0.92,
      reserveFrac: draft.reservePct / 100,
      initialSocFrac: Math.max(0.5, draft.reservePct / 100),
    },
    generator: draft.hasGenerator
      ? {
          ratedKw: Math.max(draft.generatorKw, 0.1),
          litersPerKwh: 0.3,
          fuelCostPerLMinor: minor(draft.fuelPricePerLMajor),
          co2KgPerL: 2.68,
        }
      : undefined,
    grid: {
      available: draft.gridAvailable,
      exportAllowed: draft.exportAllowed && draft.gridAvailable,
      outageHours: [],
    },
    tariff: {
      currency: market.currency,
      windows,
      exportPricePerKwhMinor: null,
      source: "user-input",
      version: "draft",
    },
    loadKwByHour: loadProfileFromDaily(draft.dailyLoadKwh, draft.loadShape),
    ev: {
      chargers: { count: draft.evChargerCount, powerKw: draft.evChargerPowerKw },
      sessions,
    },
    financial: {
      currency: market.currency,
      capexMinor: minor(draft.capexMajor),
      omPerYearMinor: minor(draft.omPerYearMajor),
      discountRateFrac: draft.discountRatePct / 100,
      analysisYears: draft.analysisYears,
      tariffEscalationFracPerYear: draft.escalationPct / 100,
      replacements: [],
    },
    regionalDataVersions: {},
  };
}
