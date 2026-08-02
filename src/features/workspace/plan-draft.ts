import { z } from "zod";
import { SCHEMA_VERSION, type PreviewInputs } from "@/domain/schema";
import { variedLoadProfile, type LoadShapeId } from "@/domain/load-profiles";
import { cloudFactorProfile } from "@/domain/solar-clouds";
import { variedEvSessions } from "@/domain/ev-variation";
import {
  DEFAULT_SIZING_CATALOG,
  DEFAULT_SIZING_REQUEST,
  sizeSystem,
  type Architecture,
  type BuildableSystem,
  type InverterProduct,
  type Phase,
  type SizingCatalog,
  type SizingRequest,
} from "@/domain/sizing";
import { SUPPORTED_MARKETS, type SupportedMarket } from "./schemas";

/**
 * The Plan stepper's editable draft, and its mapping onto the versioned
 * engine contract. Draft values are major currency units and 0-100
 * percentages (what people type); `draftToPreviewInputs` converts to the
 * contract's minor units and 0-1 fractions in exactly one place.
 *
 * Defaults below are generic engineering starting points, labeled as
 * defaults in the UI. They are NOT regional data - tariff prices default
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
  measuredLoadKwByHour: z.array(z.number().min(0).max(100_000)).length(24).nullable().default(null),
  measuredLoadSource: z.string().max(200).nullable().default(null),
  // Day-to-day load variation. Defaults keep old stored drafts valid.
  loadVariabilityPct: z.number().min(0).max(60).default(25),
  loadSeed: z.number().int().min(0).max(2_147_483_647).default(1),
  // Day-to-day solar cloud variation.
  cloudinessPct: z.number().min(0).max(80).default(30),
  solarSeed: z.number().int().min(0).max(2_147_483_647).default(1),
  // Day-to-day EV arrival/energy variation.
  evVariabilityPct: z.number().min(0).max(60).default(25),
  evSeed: z.number().int().min(0).max(2_147_483_647).default(1),
  peakLoadKw: z.number().min(0).max(100_000).default(5),
  essentialLoadKw: z.number().min(0).max(100_000).default(2.5),
  backupHours: z.number().min(0).max(168).default(4),
  gridAvailable: z.boolean(),
  exportAllowed: z.boolean(),
  outageStartHour: z.number().int().min(0).max(23).default(18),
  outageDurationHours: z.number().int().min(0).max(24).default(0),
  offPeakPriceMajor: z.number().min(0).max(1_000_000),
  peakPriceMajor: z.number().min(0).max(1_000_000),
  peakStartHour: z.number().int().min(0).max(23),
  peakEndHour: z.number().int().min(1).max(24),
  evChargerCount: z.number().int().min(0).max(1000),
  evChargerPowerKw: z.number().min(0).max(1000),
  evDaytimeFlexibleKwh: z.number().min(0).max(100_000),
  evEveningKwh: z.number().min(0).max(100_000),
  autoSize: z.boolean().default(false),
  autoCost: z.boolean().default(false),
  architecture: z.enum(["auto", "hybrid", "grid-tied", "off-grid"]).default("auto"),
  preferredBrand: z.enum(["auto", "Deye", "Solis", "Jinko"]).default("auto"),
  phase: z.enum(["auto", "1P", "3P"]).default("auto"),
  dcAcRatio: z.number().min(0.8).max(2).default(1.3),
  panelWatts: z.number().min(100).max(1000).default(620),
  batteryDodPct: z.number().min(10).max(100).default(90),
  batteryEndOfLifePct: z.number().min(50).max(100).default(80),
  minimumAmbientC: z.number().min(-20).max(40).default(10),
  installationMethod: z.enum(["free-air", "conduit", "bundled"]).default("free-air"),
  cableAmbientC: z.number().min(-20).max(70).default(30),
  pvStringRunM: z.number().min(1).max(10_000).default(25),
  dcMainRunM: z.number().min(1).max(10_000).default(8),
  acRunM: z.number().min(1).max(10_000).default(20),
  batteryRunM: z.number().min(1).max(1000).default(3),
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
  omEscalationPct: z.number().min(-10).max(30).default(5),
  batteryReplacementYear: z.number().int().min(0).max(40).default(11),
  batteryReplacementCostMajor: z.number().min(0).max(1e12).default(0),
});

export interface PlanDraft {
  countryCode: string;
  peakSunHours: number;
  ambientTempC: number;
  dailyLoadKwh: number;
  loadShape: LoadShapeId;
  measuredLoadKwByHour: number[] | null;
  measuredLoadSource: string | null;
  loadVariabilityPct: number;
  loadSeed: number;
  cloudinessPct: number;
  solarSeed: number;
  evVariabilityPct: number;
  evSeed: number;
  peakLoadKw: number;
  essentialLoadKw: number;
  backupHours: number;
  gridAvailable: boolean;
  exportAllowed: boolean;
  outageStartHour: number;
  outageDurationHours: number;
  offPeakPriceMajor: number;
  peakPriceMajor: number;
  peakStartHour: number;
  peakEndHour: number;
  evChargerCount: number;
  evChargerPowerKw: number;
  evDaytimeFlexibleKwh: number;
  evEveningKwh: number;
  autoSize: boolean;
  autoCost: boolean;
  architecture: Architecture | "auto";
  preferredBrand: InverterProduct["brand"] | "auto";
  phase: Phase | "auto";
  dcAcRatio: number;
  panelWatts: number;
  batteryDodPct: number;
  batteryEndOfLifePct: number;
  minimumAmbientC: number;
  installationMethod: SizingRequest["installationMethod"];
  cableAmbientC: number;
  pvStringRunM: number;
  dcMainRunM: number;
  acRunM: number;
  batteryRunM: number;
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
  omEscalationPct: number;
  batteryReplacementYear: number;
  batteryReplacementCostMajor: number;
}

export function defaultDraft(): PlanDraft {
  return {
    countryCode: "KE",
    peakSunHours: 5.5,
    ambientTempC: 25,
    dailyLoadKwh: 30,
    loadShape: "residential",
    measuredLoadKwByHour: null,
    measuredLoadSource: null,
    loadVariabilityPct: 40,
    loadSeed: 1,
    cloudinessPct: 30,
    solarSeed: 1,
    evVariabilityPct: 25,
    evSeed: 1,
    peakLoadKw: 5,
    essentialLoadKw: 2.5,
    backupHours: 4,
    gridAvailable: true,
    exportAllowed: false,
    outageStartHour: 18,
    outageDurationHours: 0,
    offPeakPriceMajor: 0,
    peakPriceMajor: 0,
    peakStartHour: 18,
    peakEndHour: 22,
    evChargerCount: 0,
    evChargerPowerKw: 7,
    evDaytimeFlexibleKwh: 0,
    evEveningKwh: 0,
    autoSize: true,
    autoCost: true,
    architecture: "auto",
    preferredBrand: "auto",
    phase: "auto",
    dcAcRatio: 1.3,
    panelWatts: 620,
    batteryDodPct: 90,
    batteryEndOfLifePct: 80,
    minimumAmbientC: 10,
    installationMethod: "free-air",
    cableAmbientC: 30,
    pvStringRunM: 25,
    dcMainRunM: 8,
    acRunM: 20,
    batteryRunM: 3,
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
    omEscalationPct: 5,
    batteryReplacementYear: 11,
    batteryReplacementCostMajor: 0,
  };
}

export function normalizePlanDraft(value: unknown): PlanDraft | null {
  const parsed = planDraftSchema.safeParse(value);
  return parsed.success ? parsed.data as PlanDraft : null;
}

export function draftToSizingRequest(draft: PlanDraft): SizingRequest {
  return {
    ...DEFAULT_SIZING_REQUEST,
    dailyLoadKwh: draft.dailyLoadKwh,
    peakLoadKw: draft.peakLoadKw,
    essentialLoadKw: draft.essentialLoadKw,
    backupHours: draft.backupHours,
    evConcurrentKw: draft.evChargerCount * draft.evChargerPowerKw,
    gridAvailable: draft.gridAvailable,
    exportAllowed: draft.exportAllowed,
    architecture: draft.architecture,
    preferredBrand: draft.preferredBrand,
    phase: draft.phase,
    targetPvKwp: draft.autoSize ? undefined : draft.pvKwp,
    dcAcRatio: draft.dcAcRatio,
    panelWatts: draft.panelWatts,
    batteryDodFrac: draft.batteryDodPct / 100,
    batteryEndOfLifeFrac: draft.batteryEndOfLifePct / 100,
    minimumAmbientC: draft.minimumAmbientC,
    installationMethod: draft.installationMethod,
    cableAmbientC: draft.cableAmbientC,
    pvStringRunM: draft.pvStringRunM,
    dcMainRunM: draft.dcMainRunM,
    acRunM: draft.acRunM,
    batteryRunM: draft.batteryRunM,
  };
}

export function sizingForDraft(
  draft: PlanDraft,
  catalog: SizingCatalog = DEFAULT_SIZING_CATALOG,
): BuildableSystem {
  return sizeSystem(draftToSizingRequest(draft), catalog);
}

export function resolveAutomaticDraft(
  draft: PlanDraft,
  catalog: SizingCatalog = DEFAULT_SIZING_CATALOG,
): {
  draft: PlanDraft;
  sizing: BuildableSystem;
} {
  const sizing = sizingForDraft(draft, catalog);
  if (!draft.autoSize) return { draft, sizing };
  const batteryEquipment = sizing.battery.product
    ? sizing.battery.modules * sizing.battery.product.price +
      sizing.battery.banks * sizing.battery.product.bduPrice
    : 0;
  // Auto-cost only applies when the sizing cost book currency matches the
  // market currency (today only the Kenya/KES cost book is seeded).
  const capexMajor = draft.autoCost && sizing.cost.currency === "KES" && draft.countryCode === "KE"
    ? sizing.cost.total
    : draft.capexMajor;
  return {
    sizing,
    draft: {
      ...draft,
      pvKwp: sizing.pv.actualKwp,
      inverterAcKw: sizing.inverter.acKw,
      batteryKwh: sizing.battery.usableKwh,
      batteryPowerKw: sizing.battery.maxPowerKw,
      reservePct: 100 - draft.batteryDodPct,
      capexMajor,
      omPerYearMajor: draft.autoCost && draft.countryCode === "KE"
        ? Math.round(capexMajor * 0.015)
        : draft.omPerYearMajor,
      batteryReplacementCostMajor:
        draft.autoCost && sizing.cost.currency === "KES" && draft.countryCode === "KE"
          ? Math.round(batteryEquipment * 0.6)
          : draft.batteryReplacementCostMajor,
    },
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

export function draftToPreviewInputs(
  draft: PlanDraft,
  options: { varyDailyLoadTotal?: boolean; dayIndex?: number } = {},
): PreviewInputs {
  const resolved = resolveAutomaticDraft(draft);
  draft = resolved.draft;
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
      gammaFracPerC: resolved.sizing.pv.panel.gammaFracPerC,
      noctC: 45,
      soilingLossFrac: 0.03,
      otherLossFrac: 0.08,
      degradationFracPerYear: 0.005,
    },
    inverter: {
      acKw: Math.max(draft.inverterAcKw, 0.1),
      efficiencyFrac: draft.autoSize
        ? resolved.sizing.inverter.product.efficiencyFrac
        : 0.96,
    },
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
      outageHours: Array.from(
        { length: draft.outageDurationHours },
        (_, index) => (draft.outageStartHour + index) % 24,
      ),
    },
    tariff: {
      currency: market.currency,
      windows,
      exportPricePerKwhMinor: null,
      source: "user-input",
      version: "draft",
    },
    loadKwByHour: draft.measuredLoadKwByHour ?? variedLoadProfile(
      draft.dailyLoadKwh,
      draft.loadShape,
      draft.loadSeed,
      draft.loadVariabilityPct / 100,
      options.varyDailyLoadTotal ?? false,
      options.dayIndex ?? 0,
    ),
    cloudFactorByHour: cloudFactorProfile(
      draft.solarSeed,
      draft.cloudinessPct / 100,
    ),
    ev: {
      chargers: { count: draft.evChargerCount, powerKw: draft.evChargerPowerKw },
      sessions: variedEvSessions(
        sessions,
        draft.evSeed,
        draft.evVariabilityPct / 100,
      ),
    },
    financial: {
      currency: market.currency,
      capexMinor: minor(draft.capexMajor),
      omPerYearMinor: minor(draft.omPerYearMajor),
      discountRateFrac: draft.discountRatePct / 100,
      analysisYears: draft.analysisYears,
      tariffEscalationFracPerYear: draft.escalationPct / 100,
      omEscalationFracPerYear: draft.omEscalationPct / 100,
      replacements:
        draft.batteryReplacementYear > 0 &&
        draft.batteryReplacementCostMajor > 0
          ? [{
              year: draft.batteryReplacementYear,
              costMinor: minor(draft.batteryReplacementCostMajor),
            }]
          : [],
    },
    regionalDataVersions: {
      equipmentCatalog: resolved.sizing.catalogVersion,
    },
    engineeringSizing: resolved.sizing,
  };
}
