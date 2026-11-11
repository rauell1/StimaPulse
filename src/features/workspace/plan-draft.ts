import { z } from "zod";
import { SCHEMA_VERSION, type PreviewInputs } from "@/domain/schema";
import { loadProfileFromDaily, variedLoadProfile, type LoadShapeId } from "@/domain/load-profiles";
import { solarProfile } from "@/domain/engine/solar";
import { cloudFactorProfile } from "@/domain/solar-clouds";
import { variedEvSessions } from "@/domain/ev-variation";
import {
  DEFAULT_SIZING_CATALOG,
  DEFAULT_SIZING_REQUEST,
  sizeSystem,
  type Architecture,
  type BuildableSystem,
  type Phase,
  type SizingCatalog,
  type SizingRequest,
} from "@/domain/sizing";
import { SUPPORTED_MARKETS, type SupportedMarket } from "./schemas";
import { hasMarketSolarProfile, solarResourceFor, SOLAR_RESOURCE_V1_DEFAULTS, SOLAR_RESOURCE_VERSION } from "@/domain/solar-resource";
import { shadeGridFor, type ShadePresetId } from "@/domain/shading";
import { solarStudySchema, type SolarStudy } from "@/domain/solar-science";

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
  /**
   * Calendar month (1-12) whose day the representative-day preview simulates.
   * The annual assessment always uses the full 12-month profile.
   */
  solarMonth: z.number().int().min(1).max(12).default(6),
  /** Seasonal plane-of-array insolation per month; null = resolve from market data. */
  monthlyPeakSunHours: z.array(z.number().min(0).max(14)).length(12).nullable().default(null),
  /** Seasonal daytime ambient temperature per month; null = resolve from market data. */
  monthlyAmbientTempC: z.array(z.number().min(-30).max(55)).length(12).nullable().default(null),
  /**
   * Provenance of the seasonal profile. null = the market default
   * (StimaPulse-solar-v2); a lookup sets the measured dataset's source and
   * version; manual edits record "user-input". Recorded so every result can
   * state what its solar data is based on.
   */
  solarSource: z.string().max(300).nullable().default(null),
  solarDatasetVersion: z.string().max(200).nullable().default(null),
  solarIrradianceBasis: z.enum(["horizontal", "panel-plane"]).default("panel-plane"),
  solarStudy: solarStudySchema.nullable().default(null),
  /** Rooftop shading preset; maps to an hourly shade grid on the inputs. */
  shadePreset: z.enum(["none", "morning", "afternoon", "heavy"]).default("none"),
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
  /**
   * Export power cap: "none" (unlimited), "kw" (fixed kW), or "pct-of-pv"
   * (fraction of installed capacity - e.g. 20 for Vietnam's rooftop rule).
   */
  exportCapMode: z.enum(["none", "kw", "pct-of-pv"]).default("none"),
  exportCapKw: z.number().min(0).max(100_000).nullable().default(null),
  exportCapPctOfPv: z.number().min(0).max(100).nullable().default(null),
  outageStartHour: z.number().int().min(0).max(23).default(18),
  outageDurationHours: z.number().int().min(0).max(24).default(0),
  offPeakPriceMajor: z.number().min(0).max(1_000_000),
  peakPriceMajor: z.number().min(0).max(1_000_000),
  /** Demand charge per kW of monthly peak import; null = no demand charge. */
  demandChargePerKwMajor: z.number().min(0).max(1_000_000_000).nullable().default(null),
  /**
   * What the demand charge is billed on. Kenya Power bills per kVA of maximum
   * demand, so a per-kVA rate is converted to per kW with the power factor.
   */
  demandChargeUnit: z.enum(["kW", "kVA"]).default("kW"),
  /**
   * Site power factor used to convert kW peaks to billed kVA. Kenya Power
   * surcharges 2% of the energy and demand bill per 1% below 0.90 (Energy Act
   * 2019, as reported by MECS "Understanding the Kenyan Grid", 2026), so 0.9
   * is the level a compliant site is held to; use the bill's value when known.
   */
  powerFactor: z.number().min(0.5).max(1).default(0.9),
  /** Export compensation per kWh (feed-in / net-billing rate); null = none. */
  exportPricePerKwhMajor: z.number().min(0).max(1_000_000).nullable().default(null),
  /** How exports settle: per-kWh feed-in credit, or monthly time-aware net metering. */
  netting: z.enum(["feed-in", "net-metering"]).default("feed-in"),
  peakStartHour: z.number().int().min(0).max(23),
  peakEndHour: z.number().int().min(1).max(24),
  evChargerCount: z.number().int().min(0).max(1000),
  evChargerPowerKw: z.number().min(0).max(1000),
  evDaytimeFlexibleKwh: z.number().min(0).max(100_000),
  evEveningKwh: z.number().min(0).max(100_000),
  autoSize: z.boolean().default(false),
  autoCost: z.boolean().default(false),
  architecture: z.enum(["auto", "hybrid", "grid-tied", "off-grid"]).default("auto"),
  preferredBrand: z.string().default("auto"),
  installedInverterUnits: z.number().int().min(1).max(100000).optional(),
  installedPanelCount: z.number().int().min(1).max(100000).optional(),
  installedPanelsPerString: z.number().int().min(1).max(100000).optional(),
  installedBatteryBanks: z.number().int().min(1).max(100000).optional(),
  installedBatteryModulesPerBank: z.number().int().min(1).max(100000).optional(),
  selectedInverterId: z.string().max(120).nullable().default(null),
  selectedPanelId: z.string().max(120).nullable().default(null),
  selectedBatteryId: z.string().max(120).nullable().default(null),
  phase: z.enum(["auto", "1P", "3P"]).default("auto"),
  dcAcRatio: z.number().min(0.8).max(2).default(1.3),
  /** Array goal when export is not allowed: cover daily energy, or keep wasted solar within 10%. */
  pvSizingGoal: z.enum(["daily-energy", "least-waste"]).default("daily-energy"),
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
  daytimeLoadKw: z.number().finite().min(0).max(100_000).nullable().optional(),
  /** PV capacity the outlined roof or ground area can hold; null = no area limit. */
  siteMaxPvKwp: z.number().finite().min(0.01).max(1_000_000).nullable().optional(),
  /** Outlined roof or land polygon vertices ([lng, lat]) from the Design Studio. */
  siteRing: z.array(z.tuple([z.number().finite().min(-180).max(180), z.number().finite().min(-90).max(90)])).max(500).optional(),
  /** Whether the outlined area is a roof or open ground. */
  siteSurface: z.enum(["rooftop", "ground"]).optional(),
  /** Kenya county slug selected in the Design Studio, if set explicitly. */
  countySlug: z.string().max(80).nullable().optional(),
  batteryCyclesPerDay: z.number().finite().min(0).max(10).optional(),
  batteryRatedCycles: z.number().finite().min(1).max(100_000).optional(),
  batteryCalendarYears: z.number().finite().min(1).max(50).optional(),
  includeCivilWorks: z.boolean().optional(),
  siteEnvironment: z.enum(["inland", "coastal"]).optional(),
  quotationVatPct: z.number().finite().min(0).max(100).optional(),
  quotationExtras: z.array(z.object({
    id: z.string().trim().min(1).max(100), description: z.string().trim().min(1).max(240),
    quantity: z.number().finite().min(0).max(1_000_000), unit: z.string().trim().min(1).max(30),
    unitPrice: z.number().finite().min(0).max(1_000_000_000), source: z.string().trim().min(1).max(500),
    confidence: z.enum(["confirmed", "indicative", "estimated"]), effectiveFrom: z.iso.date().optional(),
  })).max(30).refine(items => new Set(items.map(item => item.id)).size === items.length, "Quotation IDs must be unique").optional(),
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
  debtFractionPct: z.number().min(0).max(100).default(0),
  loanInterestRatePct: z.number().min(0).max(50).default(12),
  loanTermYears: z.number().int().min(1).max(30).default(7),
});

export interface PlanDraft {
  countryCode: string;
  peakSunHours: number;
  ambientTempC: number;
  solarMonth: number;
  monthlyPeakSunHours: number[] | null;
  monthlyAmbientTempC: number[] | null;
  solarSource: string | null;
  solarDatasetVersion: string | null;
  solarIrradianceBasis: "horizontal" | "panel-plane";
  solarStudy: SolarStudy | null;
  shadePreset: ShadePresetId;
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
  exportCapMode: "none" | "kw" | "pct-of-pv";
  exportCapKw: number | null;
  exportCapPctOfPv: number | null;
  outageStartHour: number;
  outageDurationHours: number;
  offPeakPriceMajor: number;
  peakPriceMajor: number;
  demandChargePerKwMajor: number | null;
  demandChargeUnit: "kW" | "kVA";
  powerFactor: number;
  exportPricePerKwhMajor: number | null;
  netting: "feed-in" | "net-metering";
  peakStartHour: number;
  peakEndHour: number;
  evChargerCount: number;
  evChargerPowerKw: number;
  evDaytimeFlexibleKwh: number;
  evEveningKwh: number;
  autoSize: boolean;
  autoCost: boolean;
  architecture: Architecture | "auto";
  preferredBrand: string;
  installedInverterUnits?: number;
  installedPanelCount?: number;
  installedPanelsPerString?: number;
  installedBatteryBanks?: number;
  installedBatteryModulesPerBank?: number;
  selectedInverterId: string | null;
  selectedPanelId: string | null;
  selectedBatteryId: string | null;
  phase: Phase | "auto";
  dcAcRatio: number;
  pvSizingGoal: "daily-energy" | "least-waste";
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
  daytimeLoadKw?: number | null;
  siteMaxPvKwp?: number | null;
  siteRing?: [number, number][];
  siteSurface?: "rooftop" | "ground";
  countySlug?: string | null;
  batteryCyclesPerDay?: number;
  batteryRatedCycles?: number;
  batteryCalendarYears?: number;
  includeCivilWorks?: boolean;
  siteEnvironment?: "inland" | "coastal";
  quotationVatPct?: number;
  quotationExtras?: SizingRequest["quotationExtras"];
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
  debtFractionPct: number;
  loanInterestRatePct: number;
  loanTermYears: number;
}

export function defaultDraft(): PlanDraft {
  return {
    countryCode: "KE",
    peakSunHours: 5.5,
    ambientTempC: 25,
    solarMonth: 6,
    monthlyPeakSunHours: null,
    monthlyAmbientTempC: null,
    solarSource: null,
    solarDatasetVersion: null,
    solarIrradianceBasis: "panel-plane",
    solarStudy: null,
    shadePreset: "none",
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
    exportCapMode: "none",
    exportCapKw: null,
    exportCapPctOfPv: null,
    outageStartHour: 18,
    outageDurationHours: 0,
    offPeakPriceMajor: 0,
    peakPriceMajor: 0,
    demandChargePerKwMajor: null,
    demandChargeUnit: "kW",
    powerFactor: 0.9,
    exportPricePerKwhMajor: null,
    netting: "feed-in",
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
    selectedInverterId: null, selectedPanelId: null, selectedBatteryId: null,
    phase: "auto",
    dcAcRatio: 1.3,
    pvSizingGoal: "daily-energy",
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
    debtFractionPct: 0,
    loanInterestRatePct: 12,
    loanTermYears: 7,
  };
}

export function normalizePlanDraft(value: unknown): PlanDraft | null {
  const parsed = planDraftSchema.safeParse(value);
  if (!parsed.success) return null;
  const draft = parsed.data as PlanDraft;
  // Legacy drafts predate the seasonal profile; resolve the market default so
  // stored drafts always carry a concrete 12-month resource.
  if (!draft.monthlyPeakSunHours || !draft.monthlyAmbientTempC) {
    const seasonal = solarResourceFor(draft.countryCode);
    draft.monthlyPeakSunHours = seasonal.monthlyPeakSunHours;
    draft.monthlyAmbientTempC = seasonal.monthlyAmbientTempC;
  }
  // A draft still carrying an unedited v1 approximate default moves to the
  // PVGIS-verified v2 profile; values the user changed are kept.
  const v1 = SOLAR_RESOURCE_V1_DEFAULTS[draft.countryCode];
  const same = (a: number[] | null, b: number[]) => a !== null && a.length === b.length && a.every((value, i) => value === b[i]);
  if (v1 && draft.solarSource === null && same(draft.monthlyPeakSunHours, v1.monthlyPeakSunHours)) {
    const seasonal = solarResourceFor(draft.countryCode);
    draft.monthlyPeakSunHours = seasonal.monthlyPeakSunHours;
    if (same(draft.monthlyAmbientTempC, v1.monthlyAmbientTempC)) draft.monthlyAmbientTempC = seasonal.monthlyAmbientTempC;
  }
  return draft;
}

/**
 * The market's seasonal solar resource, honoring any draft-level override
 * (a flat profile set when the user types a custom peak-sun-hours value).
 */
export function seasonalProfileFor(draft: PlanDraft): {
  monthlyPeakSunHours: number[];
  monthlyAmbientTempC: number[];
  tiltDeg: number;
  snowMonths: number[];
  snowLossFrac: number;
} {
  const market = solarResourceFor(draft.countryCode);
  return {
    monthlyPeakSunHours: draft.monthlyPeakSunHours ?? market.monthlyPeakSunHours,
    monthlyAmbientTempC: draft.monthlyAmbientTempC ?? market.monthlyAmbientTempC,
    tiltDeg: market.tiltDeg,
    snowMonths: market.snowMonths,
    snowLossFrac: market.snowLossFrac,
  };
}

/** Days per calendar month in the non-leap reference year. */
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/**
 * AC energy one kWp delivers per day (kWh/kWp/day), from the engine's own PV
 * model: the draft's monthly sunshine, temperatures, shading and snow, the
 * engine's default soiling, other and reflection losses and NOCT, a typical TOPCon
 * temperature coefficient and a 97% inverter. `annual` is the day-weighted
 * year average; `design` is the least sunny month; `kwPerKwpByMonthHour` is
 * each month's average-day hourly output, used by the least-waste goal.
 */
export function pvYieldPerKwp(draft: PlanDraft): { annual: number; design: number; kwPerKwpByMonthHour: number[][] } {
  const seasonal = seasonalProfileFor(draft);
  const profiles = MONTH_DAYS.map((_, month) => solarProfile({
    solarResource: {
      peakSunHours: seasonal.monthlyPeakSunHours[month],
      ambientTempC: seasonal.monthlyAmbientTempC[month],
      monthlyPeakSunHours: seasonal.monthlyPeakSunHours,
      monthlyAmbientTempC: seasonal.monthlyAmbientTempC,
      shadeFactorByMonthHour: shadeGridFor(draft.shadePreset),
      source: "sizing-yield",
      datasetVersion: "sizing-yield",
    },
    pv: { dcKwp: 1, gammaFracPerC: -0.0029, noctC: 45, soilingLossFrac: 0.03, otherLossFrac: 0.08, incidenceAngleLossFrac: 0.03, degradationFracPerYear: 0, snowLossFrac: seasonal.snowLossFrac, snowLossMonths: seasonal.snowMonths },
    inverter: { acKw: 1_000, efficiencyFrac: 0.97 },
    cloudFactorByHour: new Array<number>(24).fill(1),
  }, month).map(hour => hour.acKw));
  const daily = profiles.map(profile => profile.reduce((sum, kw) => sum + kw, 0));
  const annual = daily.reduce((sum, kwh, month) => sum + kwh * MONTH_DAYS[month], 0) / 365;
  return { annual, design: Math.min(...daily), kwPerKwpByMonthHour: profiles };
}

export function draftToSizingRequest(draft: PlanDraft): SizingRequest {
  const yieldPerKwp = pvYieldPerKwp(draft);
  return {
    ...DEFAULT_SIZING_REQUEST,
    dailyLoadKwh: draft.dailyLoadKwh,
    peakLoadKw: draft.peakLoadKw,
    essentialLoadKw: draft.essentialLoadKw,
    backupHours: draft.backupHours,
    evConcurrentKw: draft.evChargerCount * draft.evChargerPowerKw,
    evChargerCount: draft.evChargerCount,
    evChargerPowerKw: draft.evChargerPowerKw,
    gridAvailable: draft.gridAvailable,
    exportAllowed: draft.exportAllowed,
    architecture: draft.architecture,
    preferredBrand: draft.preferredBrand,
    installedInverterUnits: draft.installedInverterUnits,
    installedPanelCount: draft.installedPanelCount,
    installedPanelsPerString: draft.installedPanelsPerString,
    installedBatteryBanks: draft.installedBatteryBanks,
    installedBatteryModulesPerBank: draft.installedBatteryModulesPerBank,
    selectedInverterId: draft.selectedInverterId,
    selectedPanelId: draft.selectedPanelId,
    selectedBatteryId: draft.selectedBatteryId,
    phase: draft.phase,
    targetPvKwp: draft.autoSize ? undefined : draft.pvKwp,
    siteMaxPvKwp: draft.siteMaxPvKwp ?? undefined,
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
    solarHours: Math.min(...seasonalProfileFor(draft).monthlyPeakSunHours),
    specificYieldKwhPerKwpDay: yieldPerKwp.annual > 0 ? yieldPerKwp.annual : undefined,
    designSpecificYieldKwhPerKwpDay: yieldPerKwp.design > 0 ? yieldPerKwp.design : undefined,
    loadKwByHour: draft.measuredLoadKwByHour ?? loadProfileFromDaily(draft.dailyLoadKwh, draft.loadShape),
    evDaytimeKwh: draft.evDaytimeFlexibleKwh,
    evNightKwh: draft.evEveningKwh,
    pvSizingGoal: draft.pvSizingGoal,
    solarKwPerKwpByMonthHour: yieldPerKwp.kwPerKwpByMonthHour,
    daytimeLoadKw: draft.daytimeLoadKw ?? undefined,
    batteryCyclesPerDay: draft.batteryCyclesPerDay,
    batteryRatedCycles: draft.batteryRatedCycles,
    batteryCalendarYears: draft.batteryCalendarYears,
    includeGeneratorIntegration: draft.hasGenerator,
    includeCivilWorks: draft.includeCivilWorks,
    siteEnvironment: draft.siteEnvironment,
    quotationVatFrac: draft.quotationVatPct === undefined ? undefined : draft.quotationVatPct / 100,
    quotationExtras: draft.quotationExtras,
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
  if (!draft.autoSize && (draft.selectedInverterId || draft.selectedPanelId || draft.selectedBatteryId)) throw new Error("Enable equipment-based sizing when selecting exact equipment models.");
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
      // Sized usable energy already excludes the depth-of-discharge margin
      // (usable = nameplate x DoD), so no further reserve is held back.
      reservePct: 0,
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

/**
 * Moves a draft to another market: resets the sunlight estimate to that
 * market's seasonal profile and, when no price has been entered yet, starts
 * from the approved tariff on record. Unsupported codes leave the draft as is.
 */
export function withMarket(draft: PlanDraft, countryCode: string, approvedRateMajor?: number): PlanDraft {
  if (draft.countryCode === countryCode || !SUPPORTED_MARKETS.some((m) => m.countryCode === countryCode)) return draft;
  const seasonal = solarResourceFor(countryCode);
  return {
    ...draft,
    countryCode,
    monthlyPeakSunHours: seasonal.monthlyPeakSunHours,
    monthlyAmbientTempC: seasonal.monthlyAmbientTempC,
    solarSource: null,
    solarDatasetVersion: null,
    solarStudy: null,
    solarIrradianceBasis: "panel-plane",
    ...(approvedRateMajor !== undefined && draft.offPeakPriceMajor === 0 ? { offPeakPriceMajor: approvedRateMajor } : {}),
  };
}

export function toMinor(major: number, exponent: number): number {
  return Math.round(major * 10 ** exponent);
}

export function draftToPreviewInputs(
  draft: PlanDraft,
  options: { varyDailyLoadTotal?: boolean; dayIndex?: number; catalog?: SizingCatalog } = {},
): PreviewInputs {
  const resolved = resolveAutomaticDraft(draft, options.catalog ?? DEFAULT_SIZING_CATALOG);
  if (resolved.sizing.equipmentCompatibility?.some(check => check.status === "fail")) throw new Error("Equipment compatibility failed. Review the voltage, MPPT current and battery BMS checks before calculating.");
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

  const seasonal = seasonalProfileFor(draft);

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
      // The representative day uses the selected month's values.
      peakSunHours: seasonal.monthlyPeakSunHours[draft.solarMonth - 1],
      ambientTempC: seasonal.monthlyAmbientTempC[draft.solarMonth - 1],
      month: draft.solarMonth,
      monthlyPeakSunHours: seasonal.monthlyPeakSunHours,
      monthlyAmbientTempC: seasonal.monthlyAmbientTempC,
      tiltDeg: seasonal.tiltDeg,
      irradianceBasis: draft.solarIrradianceBasis ?? "panel-plane",
      study: draft.solarStudy ?? undefined,
      shadeFactorByMonthHour: shadeGridFor(draft.shadePreset),
      source: draft.solarSource ?? (hasMarketSolarProfile(draft.countryCode)
        ? SOLAR_RESOURCE_VERSION
        : `${SOLAR_RESOURCE_VERSION} Kenya reference profile (no ${draft.countryCode} profile)`),
      datasetVersion: draft.solarDatasetVersion ?? SOLAR_RESOURCE_VERSION,
    },
    pv: {
      dcKwp: draft.pvKwp,
      gammaFracPerC: resolved.sizing.pv.panel.gammaFracPerC,
      noctC: 45,
      soilingLossFrac: 0.03,
      otherLossFrac: 0.08,
      // PVGIS 5.3 reports 3.0% reflection loss for a 15 degree array in Nairobi.
      incidenceAngleLossFrac: 0.03,
      degradationFracPerYear: 0.005,
      snowLossFrac: seasonal.snowLossFrac,
      snowLossMonths: seasonal.snowMonths,
    },
    inverter: {
      acKw: Math.max(draft.inverterAcKw, 0.1),
      efficiencyFrac: draft.autoSize || draft.selectedInverterId
        ? resolved.sizing.inverter.product.efficiencyFrac
        : 0.96,
    },
    battery: {
      usableKwh: draft.batteryKwh,
      maxChargeKw: draft.autoSize ? resolved.sizing.battery.maxChargePowerKw ?? resolved.sizing.battery.maxPowerKw : draft.batteryPowerKw,
      maxDischargeKw: draft.batteryPowerKw,
      roundTripEffFrac: draft.autoSize ? resolved.sizing.battery.product?.roundTripEfficiencyFrac ?? 0.92 : 0.92,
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
      // Vietnam-style rules cap export as a share of installed capacity; a
      // fixed-kW cap is the other common form. Undefined = no export limit.
      exportLimitKw:
        draft.exportCapMode === "kw" && draft.exportCapKw !== null && draft.exportCapKw >= 0
          ? draft.exportCapKw
          : draft.exportCapMode === "pct-of-pv" &&
              draft.exportCapPctOfPv !== null &&
              draft.exportCapPctOfPv >= 0
            ? (draft.exportCapPctOfPv / 100) * draft.pvKwp
            : undefined,
      outageHours: Array.from(
        { length: draft.outageDurationHours },
        (_, index) => (draft.outageStartHour + index) % 24,
      ),
      // During an outage only the backed-up circuits stay on.
      outageEssentialLoadKw: draft.essentialLoadKw > 0 ? draft.essentialLoadKw : undefined,
    },
    tariff: {
      currency: market.currency,
      windows,
      exportPricePerKwhMinor:
        draft.exportPricePerKwhMajor !== null
          ? minor(draft.exportPricePerKwhMajor)
          : null,
      netting: draft.netting,
      // Engine rate is per kW of peak import; a per-kVA rate costs
      // rate x kW / power factor.
      demandChargePerKwMinor:
        draft.demandChargePerKwMajor !== null
          ? minor(draft.demandChargeUnit === "kVA" ? draft.demandChargePerKwMajor / draft.powerFactor : draft.demandChargePerKwMajor)
          : undefined,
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
