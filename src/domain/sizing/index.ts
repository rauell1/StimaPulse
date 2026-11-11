import {
  DEFAULT_SIZING_CATALOG,
  type Architecture,
  type BatteryClass,
  type BatteryProduct,
  type CableReference,
  type CostBook,
  type EvChargerProduct,
  type InverterProduct,
  type PanelProduct,
  type Phase,
  type SizingCatalog,
} from "./catalog";

/** The AC size the cost book's system lots are priced for. */
export const FIXED_LOT_REFERENCE_AC_KW = 20;
/** The smallest share of a system lot a small site pays. */
export const FIXED_LOT_MIN_SCALE = 0.35;

export interface SizingRequest {
  installedInverterUnits?: number;
  installedPanelCount?: number;
  installedPanelsPerString?: number;
  installedBatteryBanks?: number;
  installedBatteryModulesPerBank?: number;
  selectedInverterId?: string | null;
  selectedPanelId?: string | null;
  selectedBatteryId?: string | null;
  dailyLoadKwh: number;
  peakLoadKw: number;
  essentialLoadKw: number;
  backupHours: number;
  evConcurrentKw: number;
  evChargerCount?: number;
  evChargerPowerKw?: number;
  gridAvailable: boolean;
  exportAllowed: boolean;
  architecture: Architecture | "auto";
  preferredBrand: string;
  phase: Phase | "auto";
  targetPvKwp?: number;
  /** Most PV the drawn roof or ground area can hold (kWp); absent = no area limit. */
  siteMaxPvKwp?: number;
  dcAcRatio: number;
  panelWatts: number;
  batteryDodFrac: number;
  batteryEndOfLifeFrac: number;
  minimumAmbientC: number;
  installationMethod: "free-air" | "conduit" | "bundled";
  cableAmbientC: number;
  pvStringRunM: number;
  dcMainRunM: number;
  acRunM: number;
  batteryRunM: number;
  solarHours?: number;
  daytimeLoadKw?: number;
  /** Hourly site load (kW, 24 values), used to split daily energy into sun-hours and night energy. */
  loadKwByHour?: number[];
  /** EV energy charged while the sun is up and after dark (kWh/day). */
  evDaytimeKwh?: number;
  evNightKwh?: number;
  /**
   * AC energy one kWp of PV delivers per day, averaged over the year
   * (kWh/kWp/day). When given, the array is sized from daily energy.
   */
  specificYieldKwhPerKwpDay?: number;
  /** The same for the least sunny month; off-grid arrays are sized to it. */
  designSpecificYieldKwhPerKwpDay?: number;
  /**
   * What the array size aims for when export is not allowed:
   * - "daily-energy" (default): cover the energy used in sun hours plus what
   *   the battery can carry into the evening.
   * - "least-waste": the largest array whose expected wasted (curtailed) solar
   *   stays within `maxWastedFrac` of its generation. Needs
   *   `solarKwPerKwpByMonthHour`. Ignored when export is allowed (nothing is
   *   wasted) and off-grid (the array must meet the demand).
   */
  pvSizingGoal?: "daily-energy" | "least-waste";
  /** Most wasted solar the least-waste goal accepts, fraction of generation (default 0.1). */
  maxWastedFrac?: number;
  /** AC output of one kWp, kW, for an average day of each month (12 rows x 24 hours). */
  solarKwPerKwpByMonthHour?: number[][];
  pvOutputFrac?: number;
  batteryCyclesPerDay?: number;
  batteryRatedCycles?: number;
  batteryCalendarYears?: number;
  includeGeneratorIntegration?: boolean;
  includeCivilWorks?: boolean;
  siteEnvironment?: "inland" | "coastal";
  quotationVatFrac?: number;
  quotationExtras?: QuotationExtra[];
}

export interface QuotationExtra {
  id: string;
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  source: string;
  confidence: "confirmed" | "indicative" | "estimated";
  effectiveFrom?: string;
}

export interface BatteryPerformance {
  powerSufficient: boolean;
  autonomySufficient: boolean;
  solarHours: number | null;
  daytimeLoadKw: number | null;
  availableChargingKw: number | null;
  rechargeHours: number | null;
  rechargeStatus: "not-applicable" | "not-assessed" | "no-surplus" | "insufficient" | "sufficient";
  serviceLifeYears: number | null;
  replacementYear: number | null;
}

export interface CableResult {
  sizeMm2: number;
  designCurrentA: number;
  parallelRuns: number;
  actualDropPct: number;
  pricePerMeter: number;
  ampacityA: number;
  deratedAmpacityA: number;
  currentPerRunA: number;
  maxDropPct: number;
  ampacityCompliant: boolean;
  voltageDropCompliant: boolean;
  compliant: boolean;
}

export interface BomLineItem {
  category: "equipment" | "cable" | "balance-of-system" | "service";
  itemId: string;
  description: string;
  specification: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  total: number;
  source: string;
  confidence: "confirmed" | "indicative" | "estimated";
  effectiveFrom?: string;
}

export interface BuildableSystem {
  batteryPerformance?: BatteryPerformance;
  equipmentCompatibility?: Array<{ status: "pass" | "fail" | "not-assessed"; message: string }>;
  catalogVersion: string;
  catalogSource: string;
  currency: string;
  architecture: Architecture;
  phase: Phase;
  inverter: {
    product: InverterProduct;
    units: number;
    acKw: number;
    maxPvKwp: number;
  };
  pv: {
    panel: PanelProduct;
    targetKwp: number;
    actualKwp: number;
    panelCount: number;
    panelsPerString: number;
    stringCount: number;
    dcAcRatio: number;
    /** How the array target was set from daily energy (absent when sized from the inverter rating or a manual target). */
    energyBasis?: PvEnergyBasis;
  };
  battery: {
    product: BatteryProduct | null;
    requestedNameplateKwh: number;
    nameplateKwh: number;
    usableKwh: number;
    designUsableKwh: number;
    modules: number;
    banks: number;
    modulesPerBank: number;
    bankVoltageV: number;
    maxPowerKw: number;
    maxChargePowerKw?: number;
    backupHoursAtEndOfLife: number | null;
  };
  cables: {
    pvString: CableResult;
    dcMain: CableResult;
    acOutput: CableResult;
    battery: CableResult | null;
  };
  evCharger?: {
    product: EvChargerProduct;
    count: number;
  };
  /** All amounts are in `currency` (whole units of the cost book currency). */
  cost: {
    currency: string;
    equipment: number;
    bos: number;
    installation: number;
    preVat: number;
    vat: number;
    total: number;
  };
  bom: {
    version: string;
    source: string;
    reviewStatus?: "draft" | "reviewed" | "superseded";
    effectiveFrom?: string;
    sourceUrl?: string | null;
    currency: string;
    lineItems: BomLineItem[];
    subtotal: number;
  };
  constraints: string[];
  warnings: string[];
  recommendations: Array<{
    title: string;
    why: string;
    bindingConstraint: string;
    confirmation: string;
  }>;
}

export interface SizingSensitivityCase {
  id: string;
  label: string;
  pvKwp: number;
  inverterAcKw: number;
  batteryUsableKwh: number;
  capex: number;
  currency: string;
  warningCount: number;
}

/** A variant the catalog cannot build, and the reason it was dropped. */
export interface SizingSensitivityExclusion {
  id: string;
  label: string;
  reason: string;
}

export interface SizingSensitivityReport {
  cases: SizingSensitivityCase[];
  excluded: SizingSensitivityExclusion[];
}

// Battery round-trip efficiency assumed by the sizing derating, matched to
// the dispatch engine's default so sized capacity and simulated capacity agree.
const SIZING_ROUND_TRIP_EFF = 0.92;
/**
 * Lithium iron phosphate swings about 12.5% either side of its nominal
 * voltage between the discharge cut-off (2.8 V per cell) and full charge
 * (3.6 V per cell) against 3.2 V nominal. A series bank is checked against the
 * inverter's battery window at both ends, so it does not drop out of the
 * window when nearly empty or exceed it at the end of charge.
 */
const HV_BANK_EMPTY_VOLTAGE_FRAC = 0.875;
const HV_BANK_FULL_VOLTAGE_FRAC = 1.125;
const round = (value: number, digits = 2) => {
  const scale = 10 ** digits;
  return Math.round(value * scale) / scale;
};

/** Hours of the engine's daily sun arc (06:00 to 18:00). */
const SUN_START_HOUR = 6;
const SUN_END_HOUR = 18;

export interface PvEnergyBasis {
  /** Energy the array is sized to supply, kWh/day (including battery losses). */
  dailyKwhToSupply: number;
  /** AC yield per kWp used for the target, kWh/kWp/day. */
  yieldKwhPerKwpDay: number;
  targetKwp: number;
  /** Plain description of which energy the array is sized to cover. */
  basis: string;
  /** True when no hourly load profile was supplied and a flat day was assumed. */
  assumedFlatProfile: boolean;
  /** Which sizing goal set the target. */
  goal: "daily-energy" | "least-waste";
}

/**
 * PV target from daily energy rather than from the inverter rating.
 * - Off-grid: all daily energy, night energy carried through the battery
 *   (round-trip loss), at the least sunny month's yield.
 * - Grid with export allowed: all daily energy at the annual average yield.
 * - Grid without export: energy used while the sun is up, plus the night
 *   energy the battery can carry (round-trip loss), at the annual yield.
 *   Solar beyond that would be curtailed, so it is not built.
 * Returns null when no solar yield was supplied.
 */
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/**
 * Expected share of an array's generation that is wasted when export is not
 * allowed, over the twelve average days. Each hour's solar above the load is
 * surplus; flexible daytime EV charging absorbs surplus first, then the
 * battery up to the least of its charge power, its capacity (AC side,
 * capacity / sqrt(RTE)) and what it can deliver back that evening (night
 * energy / RTE). The rest is curtailed.
 */
export function expectedWastedFrac(
  kwp: number,
  solarKwPerKwpByMonthHour: number[][],
  loadKwByHour: number[],
  options: { evDaytimeKwh: number; nightKwh: number; batteryUsableKwh: number; batteryChargeKw: number; roundTripEffFrac: number },
): number {
  let generated = 0;
  let wasted = 0;
  solarKwPerKwpByMonthHour.forEach((profile, month) => {
    let surplus = 0;
    let chargeable = 0;
    let day = 0;
    for (let hour = 0; hour < 24; hour++) {
      const solar = kwp * profile[hour];
      day += solar;
      const hourSurplus = Math.max(0, solar - loadKwByHour[hour]);
      surplus += hourSurplus;
      chargeable += Math.min(hourSurplus, options.batteryChargeKw);
    }
    const afterEv = Math.max(0, surplus - options.evDaytimeKwh);
    const batteryAbsorbs = Math.min(
      Math.min(chargeable, afterEv),
      options.batteryUsableKwh / Math.sqrt(options.roundTripEffFrac),
      options.nightKwh / options.roundTripEffFrac,
    );
    generated += MONTH_DAYS[month] * day;
    wasted += MONTH_DAYS[month] * Math.max(0, afterEv - batteryAbsorbs);
  });
  return generated > 0 ? wasted / generated : 0;
}

export function energyPvTarget(
  request: SizingRequest,
  architecture: Architecture,
  batteryUsableKwh: number,
  roundTripEffFrac: number,
  batteryChargeKw = Number.POSITIVE_INFINITY,
): PvEnergyBasis | null {
  const annualYield = request.specificYieldKwhPerKwpDay;
  if (!annualYield || annualYield <= 0) return null;
  const curve = request.loadKwByHour?.length === 24 ? request.loadKwByHour : null;
  const curveTotal = curve ? curve.reduce((a, b) => a + b, 0) : 0;
  const daytimeShare = curve && curveTotal > 0
    ? curve.slice(SUN_START_HOUR, SUN_END_HOUR).reduce((a, b) => a + b, 0) / curveTotal
    : (SUN_END_HOUR - SUN_START_HOUR) / 24;
  const dayKwh = request.dailyLoadKwh * daytimeShare + (request.evDaytimeKwh ?? 0);
  const nightKwh = request.dailyLoadKwh * (1 - daytimeShare) + (request.evNightKwh ?? 0);
  let dailyKwhToSupply: number;
  let yieldKwhPerKwpDay = annualYield;
  let basis: string;
  if (architecture === "off-grid") {
    dailyKwhToSupply = dayKwh + nightKwh / roundTripEffFrac;
    yieldKwhPerKwpDay = request.designSpecificYieldKwhPerKwpDay && request.designSpecificYieldKwhPerKwpDay > 0
      ? request.designSpecificYieldKwhPerKwpDay
      : annualYield;
    basis = "all daily energy in the least sunny month, with night energy stored in the battery";
  } else if (request.exportAllowed) {
    dailyKwhToSupply = dayKwh + nightKwh;
    basis = "all daily energy over the year, with surplus exported";
  } else {
    const shiftedKwh = Math.min(nightKwh, Math.max(0, batteryUsableKwh));
    dailyKwhToSupply = dayKwh + shiftedKwh / roundTripEffFrac;
    basis = shiftedKwh > 0
      ? "energy used while the sun is up, plus the evening energy the battery can carry"
      : "energy used while the sun is up (export is not allowed, so more would be wasted)";
  }
  let targetKwp = dailyKwhToSupply / yieldKwhPerKwpDay;
  let goal: PvEnergyBasis["goal"] = "daily-energy";
  const profiles = request.solarKwPerKwpByMonthHour;
  if (
    request.pvSizingGoal === "least-waste" &&
    architecture !== "off-grid" &&
    !request.exportAllowed &&
    profiles?.length === 12 && profiles.every(row => row.length === 24)
  ) {
    // The largest array (never above the daily-energy target) whose expected
    // waste stays within the limit. Waste never falls as the array grows, so
    // bisection finds it.
    const limit = request.maxWastedFrac ?? 0.1;
    const scale = curve && curveTotal > 0 ? request.dailyLoadKwh / curveTotal : request.dailyLoadKwh / 24;
    const load = curve ? curve.map(kw => kw * scale) : new Array<number>(24).fill(scale);
    const waste = (kwp: number) => expectedWastedFrac(kwp, profiles, load, {
      evDaytimeKwh: request.evDaytimeKwh ?? 0,
      nightKwh,
      batteryUsableKwh: Math.max(0, batteryUsableKwh),
      batteryChargeKw,
      roundTripEffFrac,
    });
    if (waste(targetKwp) > limit) {
      let lo = 0;
      let hi = targetKwp;
      for (let i = 0; i < 60; i++) {
        const mid = (lo + hi) / 2;
        if (waste(mid) > limit) hi = mid;
        else lo = mid;
      }
      targetKwp = lo;
    }
    const wastedFrac = waste(targetKwp);
    dailyKwhToSupply = targetKwp * annualYield * (1 - wastedFrac);
    yieldKwhPerKwpDay = annualYield;
    goal = "least-waste";
    basis = `the largest array whose expected wasted solar stays within ${round(limit * 100, 0)}% of its output (export is not allowed); about ${round(wastedFrac * 100, 0)}% is expected to be wasted`;
  }
  return {
    dailyKwhToSupply: round(dailyKwhToSupply, 3),
    yieldKwhPerKwpDay: round(yieldKwhPerKwpDay, 4),
    targetKwp,
    basis,
    assumedFlatProfile: curve === null,
    goal,
  };
}

/**
 * Continuous AC discharge power of one battery layout on an inverter: the
 * lowest of the cells' C-rate, the inverter's battery current, the inverter
 * AC rating and the battery's own current limit, with discharge losses.
 */
function batteryMaxPowerKw(
  product: BatteryProduct,
  layout: { banks: number; modulesPerBank: number },
  inverter: InverterProduct,
  inverterUnits: number,
): number {
  const dischargeEfficiency = Math.sqrt(product.roundTripEfficiencyFrac ?? SIZING_ROUND_TRIP_EFF);
  const nameplateKwh = layout.banks * layout.modulesPerBank * product.moduleKwh;
  const bankVoltageV = product.batteryClass === "HV" ? layout.modulesPerBank * product.moduleVoltageV : product.moduleVoltageV;
  return Math.min(
    nameplateKwh * product.maxContinuousC * dischargeEfficiency,
    (bankVoltageV * inverter.maxBatteryCurrentA * inverterUnits) / 1000 * dischargeEfficiency,
    inverter.ratedAcKw * inverterUnits,
    product.maxDischargeCurrentA ? bankVoltageV * product.maxDischargeCurrentA * layout.banks / 1000 * dischargeEfficiency : Infinity,
  );
}

function selectArchitecture(request: SizingRequest): Architecture {
  if (request.architecture !== "auto") {
    if (request.architecture === "grid-tied" && (request.selectedBatteryId || request.installedBatteryBanks || request.installedBatteryModulesPerBank)) {
      return "hybrid";
    }
    return request.architecture;
  }
  if (!request.gridAvailable) return "off-grid";
  if ((request.essentialLoadKw > 0 && request.backupHours > 0) || request.selectedBatteryId || request.installedBatteryBanks) return "hybrid";
  return "grid-tied";
}

function selectPanel(panels: PanelProduct[], watts: number): PanelProduct {
  if (panels.length === 0) throw new Error("No solar panels are available in the catalog.");
  if (watts <= 0) {
    return panels.reduce((best, panel) =>
      panel.price / panel.watts < best.price / best.watts ? panel : best,
    );
  }
  return panels.reduce((best, panel) => {
    const diff = Math.abs(panel.watts - watts);
    const bestDiff = Math.abs(best.watts - watts);
    if (diff < bestDiff) return panel;
    if (diff === bestDiff) {
      return panel.price / panel.watts < best.price / best.watts ? panel : best;
    }
    return best;
  });
}

function selectInverter(
  inverters: InverterProduct[],
  request: SizingRequest,
  architecture: Architecture,
  batteryClass?: BatteryClass,
): { product: InverterProduct; units: number } {
  const pvAcKwNeeded = request.targetPvKwp && request.targetPvKwp > 0
    ? request.targetPvKwp / (request.dcAcRatio || 1.25)
    : 0;
  // A grid-tied inverter only converts the array's output; the grid carries
  // the site's peak. Once the array size is known it sets the inverter.
  const arraySetsInverter = architecture === "grid-tied" && pvAcKwNeeded > 0;
  const loadAcKwNeeded = arraySetsInverter ? 0 : request.peakLoadKw * 1.25 + request.evConcurrentKw;
  const requiredAcKw = Math.max(1, loadAcKwNeeded, pvAcKwNeeded);
  const preferredPhase: Phase =
    request.phase === "auto" ? (requiredAcKw > 12 ? "3P" : "1P") : request.phase;
  if (request.selectedInverterId) {
    const product = inverters.find(item => item.id === request.selectedInverterId);
    if (!product) throw new Error("The selected inverter revision is unavailable in this workspace. Select equipment again.");
    if (product.architecture !== architecture) throw new Error("The selected inverter does not support the requested architecture.");
    if (request.phase !== "auto" && product.phase !== request.phase) throw new Error("The selected inverter does not match the site phase.");
    const units = request.installedInverterUnits ?? Math.max(1, Math.ceil(requiredAcKw / product.ratedAcKw));
    if (units > product.maxParallelUnits) throw new Error("The selected inverter cannot meet the load within its parallel-unit limit.");
    return { product, units };
  }
  inverters = inverters.filter(item => !item.profile && item.governance?.lifecycleStatus !== "discontinued");
  let products = inverters.filter(
    (product) =>
      product.architecture === architecture &&
      (request.preferredBrand === "auto" || product.brand === request.preferredBrand),
  );
  if (batteryClass && architecture !== "grid-tied") {
    const batteryClassMatches = products.filter(product => product.batteryClass === batteryClass);
    if (batteryClassMatches.length > 0) products = batteryClassMatches;
  }
  const phaseMatches = products.filter((product) => product.phase === preferredPhase);
  if (phaseMatches.length > 0) products = phaseMatches;
  if (products.length === 0) {
    products = inverters.filter((product) => product.architecture === architecture);
    if (batteryClass && architecture !== "grid-tied") {
      const fallbackClassMatches = products.filter(product => product.batteryClass === batteryClass);
      if (fallbackClassMatches.length > 0) products = fallbackClassMatches;
    }
  }
  if (products.length === 0) {
    products = inverters.filter((product) => product.architecture === "hybrid");
  }

  const score = (product: InverterProduct, units: number): number => {
    const acKw = units * product.ratedAcKw;
    return units * product.price + Math.max(0, acKw - requiredAcKw) * 7000;
  };

  const buildCombinations = (candidates: InverterProduct[]) =>
    candidates.flatMap((product) => {
      const units = request.installedInverterUnits ?? Math.max(1, Math.ceil(requiredAcKw / product.ratedAcKw));
      if (units > product.maxParallelUnits) return [];
      return [{ product, units, score: score(product, units) }];
    });

  let combinations = buildCombinations(products);

  // Off-grid inverters are small; when the load exceeds their parallel limit,
  // fall back to hybrid inverters - these support island mode without a grid.
  if (combinations.length === 0 && architecture === "off-grid") {
    let hybridCandidates = inverters.filter((p) => p.architecture === "hybrid");
    const hybridPhaseMatches = hybridCandidates.filter((p) => p.phase === preferredPhase);
    if (hybridPhaseMatches.length > 0) hybridCandidates = hybridPhaseMatches;
    combinations = buildCombinations(hybridCandidates);
  }

  combinations.sort((a, b) => a.score - b.score || a.units - b.units || b.product.ratedAcKw - a.product.ratedAcKw);
  const selected = combinations[0];
  if (!selected) throw new Error("No compatible inverter configuration is available.");
  return selected;
}

function configureBattery(
  batteries: BatteryProduct[],
  request: SizingRequest,
  inverter: InverterProduct,
  inverterUnits: number,
  architecture: Architecture,
): BuildableSystem["battery"] {
  const empty: BuildableSystem["battery"] = {
    product: null,
    requestedNameplateKwh: 0,
    nameplateKwh: 0,
    usableKwh: 0,
    designUsableKwh: 0,
    modules: 0,
    banks: 0,
    modulesPerBank: 0,
    bankVoltageV: 0,
    maxPowerKw: 0,
    backupHoursAtEndOfLife: null,
  };
  if (architecture === "grid-tied" || inverter.batteryClass === "none") {
    if (request.selectedBatteryId) throw new Error("The selected inverter architecture does not support batteries.");
    return empty;
  }

  let dischargeEfficiency = Math.sqrt(SIZING_ROUND_TRIP_EFF);
  const denominator = Math.max(
    0.1,
    request.batteryDodFrac * request.batteryEndOfLifeFrac * dischargeEfficiency,
  );
  const hasExplicitNeeds = request.essentialLoadKw > 0 && request.backupHours > 0;
  const effectiveHours = request.backupHours > 0 ? request.backupHours : 4;
  const effectiveLoad = request.essentialLoadKw > 0
    ? request.essentialLoadKw
    : Math.max(1, Math.round(request.peakLoadKw * 0.5 * 10) / 10);
  let requestedNameplateKwh = hasExplicitNeeds
    ? (request.essentialLoadKw * request.backupHours) / denominator
    : (architecture === "hybrid" || architecture === "off-grid" || request.selectedBatteryId || request.installedBatteryBanks)
      ? (effectiveLoad * effectiveHours) / denominator
      : 0;
  if (request.selectedBatteryId && !batteries.some(item => item.id === request.selectedBatteryId)) throw new Error("The selected battery revision is unavailable in this workspace. Select equipment again.");
  const compatible = batteries.filter(
    (battery) => battery.batteryClass === inverter.batteryClass && (request.selectedBatteryId ? battery.id === request.selectedBatteryId : !battery.profile && battery.governance?.lifecycleStatus !== "discontinued"),
  );
  if (compatible.length === 0) {
    throw new Error("No compatible battery product is available.");
  }

  if (Math.ceil(requestedNameplateKwh / compatible[0]!.moduleKwh) === 0 && !request.installedBatteryBanks && !request.installedBatteryModulesPerBank) {
    return { ...empty, product: compatible[0]! };
  }

  /**
   * Finds a bank layout for one product, or null when the energy target
   * cannot be met inside the product's bank limits and the inverter's
   * battery voltage window.
   */
  const layoutFor = (
    candidate: BatteryProduct,
  ): { banks: number; modulesPerBank: number } | null => {
    const candidateDenominator = Math.max(0.1, Math.min(request.batteryDodFrac, candidate.usableFraction ?? 1) * request.batteryEndOfLifeFrac * Math.sqrt(candidate.roundTripEfficiencyFrac ?? SIZING_ROUND_TRIP_EFF));
    const candidateNameplate = hasExplicitNeeds
      ? (request.essentialLoadKw * request.backupHours) / candidateDenominator
      : (architecture === "hybrid" || architecture === "off-grid" || request.selectedBatteryId || request.installedBatteryBanks)
        ? (effectiveLoad * effectiveHours) / candidateDenominator
        : 0;
    const requiredModules = Math.ceil(candidateNameplate / candidate.moduleKwh);
    if (request.installedBatteryBanks || request.installedBatteryModulesPerBank) {
      if (!request.installedBatteryBanks || !request.installedBatteryModulesPerBank) throw new Error("Enter both battery banks and modules per bank.");
      const banks = request.installedBatteryBanks;
      const modulesPerBank = request.installedBatteryModulesPerBank;
      const voltage = candidate.moduleVoltageV * (candidate.batteryClass === "HV" ? modulesPerBank : 1);
      if (banks > candidate.maxBanks || modulesPerBank < candidate.minModulesPerBank || modulesPerBank > candidate.maxModulesPerBank || (inverter.batteryVoltageMinV !== null && voltage < inverter.batteryVoltageMinV) || (inverter.batteryVoltageMaxV !== null && voltage > inverter.batteryVoltageMaxV)) return null;
      return { banks, modulesPerBank };
    }
    if (candidate.batteryClass === "HV") {
      const inverterMin = inverter.batteryVoltageMinV ?? 0;
      const inverterMax = inverter.batteryVoltageMaxV ?? Number.POSITIVE_INFINITY;
      let best: { banks: number; modulesPerBank: number; total: number } | null = null;
      for (let candidateBanks = 1; candidateBanks <= candidate.maxBanks; candidateBanks += 1) {
        const minForEnergy = Math.ceil(requiredModules / candidateBanks);
        // The bank must stay inside the inverter's battery window when
        // nearly empty and when fully charged, not only at nominal voltage.
        const minForVoltage = Math.ceil(inverterMin / (candidate.moduleVoltageV * HV_BANK_EMPTY_VOLTAGE_FRAC));
        const maxForVoltage = Math.floor(inverterMax / (candidate.moduleVoltageV * HV_BANK_FULL_VOLTAGE_FRAC));
        const candidateModules = Math.max(
          candidate.minModulesPerBank,
          minForEnergy,
          minForVoltage,
        );
        const allowedMax = Math.min(candidate.maxModulesPerBank, maxForVoltage);
        if (candidateModules > allowedMax) continue;
        const total = candidateModules * candidateBanks;
        if (!best || total < best.total || (total === best.total && candidateBanks < best.banks)) {
          best = { banks: candidateBanks, modulesPerBank: candidateModules, total };
        }
      }
      return best ? { banks: best.banks, modulesPerBank: best.modulesPerBank } : null;
    }
    if ((inverter.batteryVoltageMinV !== null && candidate.moduleVoltageV < inverter.batteryVoltageMinV) || (inverter.batteryVoltageMaxV !== null && candidate.moduleVoltageV > inverter.batteryVoltageMaxV)) return null;
    if (requiredModules > candidate.maxModulesPerBank * candidate.maxBanks) {
      return null;
    }
    const banks = Math.max(1, Math.ceil(requiredModules / candidate.maxModulesPerBank));
    const modulesPerBank = Math.max(
      candidate.minModulesPerBank,
      Math.ceil(requiredModules / banks),
    );
    if (banks > candidate.maxBanks || modulesPerBank > candidate.maxModulesPerBank) {
      return null;
    }
    return { banks, modulesPerBank };
  };

  // Selection order:
  // 1. A requested brand wins when it can serve the site.
  // 2. Products that can actually be ordered come before indicative
  //    "quote-required" placeholders. A placeholder carries an estimated
  //    price, so it must never undercut a confirmed product on cost alone; it
  //    is only used when no confirmed product fits.
  // 3. Layouts whose continuous discharge power (C-rate, inverter battery
  //    current, inverter AC rating, battery current limit) carries the
  //    essential load come before layouts that cannot.
  // 4. Then the lowest installed cost (modules plus BDUs), with a small
  //    penalty for energy beyond the requirement, at every system size.
  const feasibleCandidates: Array<{
    product: BatteryProduct;
    layout: { banks: number; modulesPerBank: number };
    score: number;
    brandMatch: boolean;
    procurable: boolean;
    powerSufficient: boolean;
  }> = [];

  for (const candidate of compatible) {
    const candidateLayout = layoutFor(candidate);
    if (candidateLayout) {
      const totalModules = candidateLayout.banks * candidateLayout.modulesPerBank;
      const totalNameplateKwh = totalModules * candidate.moduleKwh;
      const capex = candidate.price * totalModules + (candidate.bduPrice ?? 0) * candidateLayout.banks;
      const oversizeKwh = Math.max(0, totalNameplateKwh - requestedNameplateKwh);
      const score = capex + oversizeKwh * 500;
      const brandMatch =
        request.preferredBrand !== "auto" &&
        candidate.brand.toLowerCase() === request.preferredBrand.toLowerCase();
      feasibleCandidates.push({
        product: candidate,
        layout: candidateLayout,
        score,
        brandMatch,
        procurable: candidate.governance?.lifecycleStatus !== "quote-required",
        powerSufficient: request.essentialLoadKw <= 0 || batteryMaxPowerKw(candidate, candidateLayout, inverter, inverterUnits) + 0.001 >= request.essentialLoadKw,
      });
    }
  }

  feasibleCandidates.sort((a, b) => {
    if (a.brandMatch !== b.brandMatch) return a.brandMatch ? -1 : 1;
    if (a.procurable !== b.procurable) return a.procurable ? -1 : 1;
    if (a.powerSufficient !== b.powerSufficient) return a.powerSufficient ? -1 : 1;
    return a.score - b.score;
  });

  const bestMatch = feasibleCandidates[0];
  const product = bestMatch?.product;
  const layout = bestMatch?.layout;

  if (!product || !layout) {
    throw new Error(
      inverter.batteryClass === "HV"
        ? "The requested battery cannot fit the inverter voltage window."
        : "The requested battery exceeds the supported low-voltage bank limit.",
    );
  }

  dischargeEfficiency = Math.sqrt(product.roundTripEfficiencyFrac ?? SIZING_ROUND_TRIP_EFF);
  requestedNameplateKwh = request.essentialLoadKw > 0 && request.backupHours > 0 ? request.essentialLoadKw * request.backupHours / Math.max(0.1, Math.min(request.batteryDodFrac, product.usableFraction ?? 1) * request.batteryEndOfLifeFrac * dischargeEfficiency) : 0;
  const { banks, modulesPerBank } = layout;

  const modules = banks * modulesPerBank;
  const nameplateKwh = modules * product.moduleKwh;
  const usableKwh = nameplateKwh * Math.min(request.batteryDodFrac, product.usableFraction ?? 1);
  const designUsableKwh = usableKwh * request.batteryEndOfLifeFrac;
  const bankVoltageV = product.batteryClass === "HV"
    ? modulesPerBank * product.moduleVoltageV
    : product.moduleVoltageV;
  const maxPowerKw = batteryMaxPowerKw(product, layout, inverter, inverterUnits);
  const maxChargePowerKw = Math.min(inverter.ratedAcKw * inverterUnits, bankVoltageV * (inverter.maxChargeCurrentA ?? inverter.maxBatteryCurrentA) * inverterUnits / 1000, product.maxChargeCurrentA ? bankVoltageV * product.maxChargeCurrentA * banks / 1000 : maxPowerKw);
  const backupHoursAtEndOfLife = request.essentialLoadKw > 0
    ? (designUsableKwh * dischargeEfficiency) / request.essentialLoadKw
    : null;

  return {
    product,
    requestedNameplateKwh: round(requestedNameplateKwh),
    nameplateKwh: round(nameplateKwh),
    usableKwh: round(usableKwh),
    designUsableKwh: round(designUsableKwh),
    modules,
    banks,
    modulesPerBank,
    bankVoltageV: round(bankVoltageV),
    maxPowerKw: round(maxPowerKw),
    maxChargePowerKw: round(maxChargePowerKw),
    backupHoursAtEndOfLife: backupHoursAtEndOfLife === null
      ? null
      : round(backupHoursAtEndOfLife),
  };
}

function deratingFactor(request: SizingRequest): number {
  const method = request.installationMethod === "free-air"
    ? 1
    : request.installationMethod === "conduit"
      ? 0.85
      : 0.7;
  const temperature = request.cableAmbientC <= 30
    ? 1
    : request.cableAmbientC <= 35
      ? 0.94
      : request.cableAmbientC <= 40
        ? 0.87
        : request.cableAmbientC <= 45
          ? 0.79
          : 0.71;
  return method * temperature;
}

function sizeCable(
  cables: CableReference[],
  currentA: number,
  voltageV: number,
  runM: number,
  maxDropFrac: number,
  derating: number,
  ac: boolean,
  maxCurrentPerRun = 530,
): CableResult {
  if (currentA <= 0 || voltageV <= 0) {
    return {
      sizeMm2: 0, designCurrentA: 0, parallelRuns: 0, actualDropPct: 0,
      pricePerMeter: 0, ampacityA: 0, deratedAmpacityA: 0, currentPerRunA: 0,
      maxDropPct: maxDropFrac * 100, ampacityCompliant: true,
      voltageDropCompliant: true, compliant: true,
    };
  }
  const parallelRuns = Math.max(1, Math.ceil(currentA / (maxCurrentPerRun * derating)));
  const currentPerRun = currentA / parallelRuns;
  const match = cables.find((cable) => {
    const dropV = (currentPerRun * runM * cable.millivoltsPerAmpMeter) / 1000;
    return cable.ampacityA * derating >= currentPerRun && dropV / voltageV <= maxDropFrac;
  }) ?? cables[cables.length - 1];
  const actualDropPct =
    ((currentPerRun * runM * match.millivoltsPerAmpMeter) / 1000 / voltageV) * 100;
  const deratedAmpacityA = match.ampacityA * derating;
  const ampacityCompliant = deratedAmpacityA >= currentPerRun;
  const voltageDropCompliant = actualDropPct <= maxDropFrac * 100;
  return {
    sizeMm2: match.sizeMm2,
    designCurrentA: round(currentA),
    parallelRuns,
    actualDropPct: round(actualDropPct, 3),
    pricePerMeter: ac ? match.acPricePerMeter : match.dcPricePerMeter,
    ampacityA: match.ampacityA,
    deratedAmpacityA: round(deratedAmpacityA),
    currentPerRunA: round(currentPerRun),
    maxDropPct: maxDropFrac * 100,
    ampacityCompliant,
    voltageDropCompliant,
    compliant: ampacityCompliant && voltageDropCompliant,
  };
}

function pvWindow(inverter: InverterProduct): { min: number; max: number; absoluteMax?: number; generic: boolean } {
  if (inverter.pvElectricalSpecs) return { min: inverter.pvElectricalSpecs.mpptMinV, max: inverter.pvElectricalSpecs.mpptMaxV, absoluteMax: inverter.pvElectricalSpecs.maxDcVoltageV, generic: false };
  if (inverter.brand === "Deye") {
    return inverter.batteryClass === "LV"
      ? { min: 150, max: 425, generic: true }
      : { min: 150, max: 850, generic: true };
  }
  if (inverter.architecture === "grid-tied") return { min: 80, max: 1000, generic: true };
  return inverter.batteryClass === "LV"
    ? { min: 90, max: 435, generic: true }
    : { min: 150, max: 850, generic: true };
}

export function assessBatteryPerformance(request: SizingRequest, battery: BuildableSystem["battery"], pvKwp: number): BatteryPerformance {
  const installed = battery.product !== null && battery.nameplateKwh > 0;
  const powerSufficient = request.essentialLoadKw <= 0 || (installed && battery.maxPowerKw + 0.001 >= request.essentialLoadKw);
  const autonomySufficient = request.backupHours <= 0 || request.essentialLoadKw <= 0 || (installed && (battery.backupHoursAtEndOfLife ?? 0) + 0.001 >= request.backupHours);
  const assessed = request.solarHours !== undefined && request.daytimeLoadKw !== undefined;
  const solarSurplus = assessed ? Math.max(0, pvKwp * (request.pvOutputFrac ?? 0.8) - request.daytimeLoadKw!) : null;
  const availableChargingKw = installed && solarSurplus !== null ? Math.min(solarSurplus, battery.maxChargePowerKw ?? battery.maxPowerKw) : null;
  const rechargeHours = availableChargingKw !== null && availableChargingKw > 0 ? battery.usableKwh / Math.sqrt(battery.product?.roundTripEfficiencyFrac ?? SIZING_ROUND_TRIP_EFF) / availableChargingKw : null;
  const ratedCycles = request.batteryRatedCycles;
  const calendarYears = request.batteryCalendarYears;
  const cyclesPerDay = request.batteryCyclesPerDay;
  const serviceLifeYears = installed && ratedCycles !== undefined && calendarYears !== undefined && cyclesPerDay !== undefined
    ? Math.min(calendarYears, cyclesPerDay === 0 ? calendarYears : ratedCycles / (365 * cyclesPerDay)) : null;
  return {
    powerSufficient, autonomySufficient,
    solarHours: request.solarHours ?? null, daytimeLoadKw: request.daytimeLoadKw ?? null,
    availableChargingKw: availableChargingKw === null ? null : round(availableChargingKw),
    rechargeHours: rechargeHours === null ? null : round(rechargeHours),
    rechargeStatus: !installed ? "not-applicable" : !assessed ? "not-assessed" : !availableChargingKw ? "no-surplus" : rechargeHours! > request.solarHours! ? "insufficient" : "sufficient",
    serviceLifeYears: serviceLifeYears === null ? null : round(serviceLifeYears),
    replacementYear: serviceLifeYears === null ? null : Math.max(1, Math.ceil(serviceLifeYears)),
  };
}

export function sizeSystem(
  request: SizingRequest,
  catalog: SizingCatalog = DEFAULT_SIZING_CATALOG,
): BuildableSystem {
  for (const [name, value, min, max] of [
    ["solarHours", request.solarHours, 0, 24],
    ["daytimeLoadKw", request.daytimeLoadKw, 0, 100_000],
    ["pvOutputFrac", request.pvOutputFrac, 0.01, 1],
    ["batteryCyclesPerDay", request.batteryCyclesPerDay, 0, 10],
    ["batteryRatedCycles", request.batteryRatedCycles, 1, 100_000],
    ["batteryCalendarYears", request.batteryCalendarYears, 1, 50],
    ["quotationVatFrac", request.quotationVatFrac, 0, 1],
    ["siteMaxPvKwp", request.siteMaxPvKwp, 0.01, 1_000_000],
    ["specificYieldKwhPerKwpDay", request.specificYieldKwhPerKwpDay, 0.01, 12],
    ["designSpecificYieldKwhPerKwpDay", request.designSpecificYieldKwhPerKwpDay, 0.01, 12],
    ["evDaytimeKwh", request.evDaytimeKwh, 0, 10_000_000],
    ["evNightKwh", request.evNightKwh, 0, 10_000_000],
    ["maxWastedFrac", request.maxWastedFrac, 0, 0.9],
  ] as const) {
    if (value !== undefined && (!Number.isFinite(value) || value < min || value > max)) throw new Error(`Invalid ${name}.`);
  }
  if (request.solarKwPerKwpByMonthHour && (request.solarKwPerKwpByMonthHour.length !== 12 || request.solarKwPerKwpByMonthHour.some(row => row.length !== 24 || row.some(value => !Number.isFinite(value) || value < 0)))) throw new Error("Invalid solarKwPerKwpByMonthHour.");
  if (request.loadKwByHour && (request.loadKwByHour.length !== 24 || request.loadKwByHour.some(value => !Number.isFinite(value) || value < 0))) throw new Error("Invalid loadKwByHour.");
  const extras = request.quotationExtras ?? [];
  if (extras.length > 30 || new Set(extras.map(e => e.id)).size !== extras.length) throw new Error("Quotation items must have unique IDs, up to 30 items.");
  for (const extra of extras) {
    if (!extra.id.trim() || !extra.description.trim() || !extra.unit.trim() || !extra.source.trim() ||
        !Number.isFinite(extra.quantity) || extra.quantity < 0 || extra.quantity > 1_000_000 ||
        !Number.isFinite(extra.unitPrice) || extra.unitPrice < 0 || extra.unitPrice > 1_000_000_000 ||
        !["confirmed", "indicative", "estimated"].includes(extra.confidence)) throw new Error("Invalid quotation item.");
  }
  const bos: CostBook = { ...catalog.costBook,
    generatorIntegrationPerSystem: request.includeGeneratorIntegration === false ? 0 : catalog.costBook.generatorIntegrationPerSystem,
    civilWorksPerSystem: request.includeCivilWorks === false ? 0 : catalog.costBook.civilWorksPerSystem,
    vatFrac: request.quotationVatFrac ?? catalog.costBook.vatFrac,
  };
  if (request.installedInverterUnits && !request.selectedInverterId) throw new Error("Select the exact installed inverter model before entering its quantity.");
  if ((request.installedPanelCount || request.installedPanelsPerString) && !request.selectedPanelId) throw new Error("Select the exact installed panel model before entering its layout.");
  if ((request.installedBatteryBanks || request.installedBatteryModulesPerBank) && !request.selectedBatteryId) throw new Error("Select the exact installed battery model before entering its layout.");
  if ([request.installedInverterUnits, request.installedPanelCount, request.installedPanelsPerString, request.installedBatteryBanks, request.installedBatteryModulesPerBank].some(value => value !== undefined && (!Number.isInteger(value) || value <= 0))) throw new Error("Installed equipment quantities must be positive integers.");
  const explicitInverter = request.selectedInverterId ? catalog.inverters.find(item => item.id === request.selectedInverterId) : undefined;
  const architecture = request.architecture === "auto" && explicitInverter ? explicitInverter.architecture : selectArchitecture(request);
  const targetBattery = request.selectedBatteryId ? catalog.batteries.find(item => item.id === request.selectedBatteryId) : undefined;
  let selected = selectInverter(catalog.inverters, request, architecture, targetBattery?.batteryClass);
  // Size the array from daily energy when the solar yield is known and no
  // array size was entered. The battery that can carry evening energy
  // depends on the inverter, so a first pass finds it; the inverter is then
  // re-selected so it can take the energy-sized array at the DC/AC ratio.
  let energyBasis: PvEnergyBasis | null = null;
  if (!(request.targetPvKwp && request.targetPvKwp > 0) && request.specificYieldKwhPerKwpDay) {
    const preliminaryBattery = configureBattery(catalog.batteries, request, selected.product, selected.units, architecture);
    energyBasis = energyPvTarget(
      request,
      architecture,
      preliminaryBattery.usableKwh,
      preliminaryBattery.product?.roundTripEfficiencyFrac ?? SIZING_ROUND_TRIP_EFF,
      preliminaryBattery.product ? preliminaryBattery.maxChargePowerKw ?? preliminaryBattery.maxPowerKw : 0,
    );
    if (energyBasis) {
      selected = selectInverter(catalog.inverters, { ...request, targetPvKwp: energyBasis.targetKwp }, architecture, targetBattery?.batteryClass);
    }
  }
  const { product: inverter, units } = selected;
  const acKw = inverter.ratedAcKw * units;
  const maxPvKwp = inverter.maxPvKwp * units;
  const panel = request.selectedPanelId ? catalog.panels.find(item => item.id === request.selectedPanelId) : selectPanel(catalog.panels.filter(item => !item.profile && item.governance?.lifecycleStatus !== "discontinued"), request.panelWatts);
  if (!panel) throw new Error("The selected panel revision is unavailable in this workspace. Select equipment again.");
  const requestedPvKwp = request.targetPvKwp && request.targetPvKwp > 0
    ? request.targetPvKwp
    : energyBasis
      ? energyBasis.targetKwp
      : acKw * request.dcAcRatio;
  const siteLimitKwp = request.siteMaxPvKwp ?? Number.POSITIVE_INFINITY;
  const targetPvKwp = Math.min(requestedPvKwp, maxPvKwp, siteLimitKwp);
  const leastWaste = energyBasis?.goal === "least-waste";
  // The least-waste goal rounds down, since one more panel would exceed the
  // waste limit; it cannot go below the shortest string the inverter accepts.
  const shortestStringPanels = Math.max(1, Math.ceil(pvWindow(inverter).min / panel.vmpV));
  const desiredPanelCount = leastWaste
    ? Math.max(shortestStringPanels, Math.floor((targetPvKwp * 1000) / panel.watts + 1e-9))
    : Math.max(1, Math.ceil((targetPvKwp * 1000) / panel.watts));
  const leastWasteBelowString = leastWaste && Math.floor((targetPvKwp * 1000) / panel.watts + 1e-9) < shortestStringPanels;
  const maximumPanelCount = Math.max(1, Math.floor((Math.min(maxPvKwp, siteLimitKwp) * 1000) / panel.watts));
  const requestedPanelCount = request.installedPanelCount ?? Math.min(desiredPanelCount, maximumPanelCount);

  const window = pvWindow(inverter);
  const coldVoc = panel.vocV * (1 + Math.max(0, 25 - request.minimumAmbientC) * -(panel.vocTemperatureCoeffFracPerC ?? -0.0029));
  const maxPanelsPerString = Math.max(1, Math.min(Math.floor((window.absoluteMax ?? window.max) / coldVoc), Math.floor(window.max / panel.vmpV)));
  const minPanelsPerString = Math.max(1, Math.ceil(window.min / panel.vmpV));
  const mpptInputs = units * inverter.mpptCount;
  const defaultPanelsPerString = request.installedPanelsPerString ?? Math.max(
    minPanelsPerString,
    Math.min(maxPanelsPerString, Math.ceil(requestedPanelCount / mpptInputs)),
  );
  // Strings that share an MPPT must be the same length. A shorter last
  // string is sound only when every string has an MPPT to itself and the short
  // one still reaches the MPPT voltage window.
  const unevenLayoutIsSound = (count: number, perString: number) => {
    const strings = Math.ceil(count / perString);
    const shortString = count - (strings - 1) * perString;
    return shortString === perString || (strings <= mpptInputs && shortString >= minPanelsPerString);
  };
  // An automatic array that would need unequal strings on a shared MPPT is
  // rebuilt from equal, full strings. Every string length the inverter accepts
  // is tried and the one needing the fewest extra panels wins (longer strings
  // on a tie, for fewer cable runs), so the energy target is still met. Where
  // the inverter, the site area or the least-waste goal leaves no room, the
  // count rounds down instead. Anything the user typed is kept and checked.
  const { panelsPerString, panelCount } = (() => {
    const asRequested = { panelsPerString: defaultPanelsPerString, panelCount: requestedPanelCount };
    if (request.installedPanelCount || request.installedPanelsPerString || unevenLayoutIsSound(requestedPanelCount, defaultPanelsPerString)) return asRequested;
    let best: { panelsPerString: number; panelCount: number } | null = null;
    for (let perString = maxPanelsPerString; perString >= minPanelsPerString; perString -= 1) {
      const roundedUp = Math.ceil(requestedPanelCount / perString) * perString;
      const roundedDown = Math.floor(requestedPanelCount / perString) * perString;
      const count = !leastWaste && roundedUp <= maximumPanelCount ? roundedUp : roundedDown;
      if (count <= 0) continue;
      if (!best || Math.abs(count - requestedPanelCount) < Math.abs(best.panelCount - requestedPanelCount)) best = { panelsPerString: perString, panelCount: count };
    }
    return best ?? asRequested;
  })();
  const actualKwp = (panelCount * panel.watts) / 1000;
  const stringCount = Math.ceil(panelCount / panelsPerString);
  const stringVoltageV = panelsPerString * panel.vmpV;

  const battery = configureBattery(catalog.batteries, request, inverter, units, architecture);
  const derating = deratingFactor(request);
  const pvStringCurrentA = panel.iscA * 1.25;
  const dcMainCurrentA = ((actualKwp / units) * 1000 / stringVoltageV) * 1.25;
  const systemVoltageV = inverter.phase === "3P" ? 400 : 230;
  const acCurrentA = inverter.phase === "3P"
    ? (inverter.ratedAcKw * 1000) / (Math.sqrt(3) * systemVoltageV * 0.95)
    : (inverter.ratedAcKw * 1000) / (systemVoltageV * 0.95);
  const batteryCurrentA = battery.product ? inverter.maxBatteryCurrentA : 0;

  const cables = {
    pvString: sizeCable(catalog.cables, pvStringCurrentA, stringVoltageV, request.pvStringRunM, 0.01, derating, false),
    dcMain: sizeCable(catalog.cables, dcMainCurrentA, stringVoltageV, request.dcMainRunM, 0.01, derating, false),
    acOutput: sizeCable(catalog.cables, acCurrentA, systemVoltageV, request.acRunM, 0.025, derating, true),
    battery: battery.product
      ? sizeCable(catalog.cables, batteryCurrentA, Math.max(48, battery.bankVoltageV), request.batteryRunM, 0.01, derating, false, 120)
      : null,
  };

  const panelCost = panelCount * panel.price;
  const inverterCost = units * inverter.price;
  const batteryCost = battery.product
    ? battery.modules * battery.product.price + battery.banks * battery.product.bduPrice
    : 0;

  let evChargerSelection: { product: EvChargerProduct; count: number } | undefined;
  let evChargerCost = 0;
  if (request.evChargerCount && request.evChargerCount > 0 && request.evChargerPowerKw && request.evChargerPowerKw > 0) {
    const count = request.evChargerCount;
    const targetKw = request.evChargerPowerKw;
    const chargers = catalog.evChargers || [];
    const requiredType = targetKw >= 30 ? "DC" : "AC";
    let best = [...chargers].filter(c => c.type === requiredType && c.ratedKw >= targetKw).sort((a,b) => a.ratedKw - b.ratedKw)[0];
    if (!best && chargers.length > 0) {
      best = [...chargers].sort((a,b) => Math.abs(a.ratedKw - targetKw) - Math.abs(b.ratedKw - targetKw))[0];
    }
    if (best) {
      evChargerSelection = { product: best, count };
      evChargerCost = best.price * count;
    }
  }

  const extrasCost = extras.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  const equipment = panelCost + inverterCost + batteryCost + evChargerCost;
  const batteryCableCost = cables.battery
    ? battery.banks * request.batteryRunM * 2 * cables.battery.parallelRuns * cables.battery.pricePerMeter
    : 0;
  const cableCost =
    stringCount * request.pvStringRunM * 2 * cables.pvString.pricePerMeter +
    units * request.dcMainRunM * 2 * cables.dcMain.parallelRuns * cables.dcMain.pricePerMeter +
    units * request.acRunM * cables.acOutput.parallelRuns * cables.acOutput.pricePerMeter +
    batteryCableCost;
  // The cost book prices its system lots (distribution board, MCCBs, AC surge
  // protection, earthing, containment) for a commercial site of about 20 kW
  // AC. A smaller site gets smaller versions of the same items, so those lots
  // scale with the AC size, down to 35% of the book price. A DC combiner is
  // only needed when an inverter takes more strings than its own two inputs.
  const lotScale = Math.min(1, Math.max(FIXED_LOT_MIN_SCALE, acKw / FIXED_LOT_REFERENCE_AC_KW));
  const combinerUnits = stringCount > units * 2 ? units : 0;
  const acDistributionBoard = bos.acDistributionBoard * lotScale;
  const mccbPerInverter = bos.mccbPerInverter * lotScale;
  const acSpd = bos.acSpd * lotScale;
  const earthing = bos.earthing * lotScale;
  const containment = bos.containment * lotScale;
  const lotSpec = lotScale < 1 ? `Scaled to ${round(lotScale * 100, 0)}% of the ${FIXED_LOT_REFERENCE_AC_KW} kW system allowance` : "System allowance";
  const bosCost =
    actualKwp * bos.mountingPerKwp +
    actualKwp * bos.mc4PerKwp +
    combinerUnits * bos.dcCombinerPerInverter +
    units * bos.dcSpdPerInverter +
    units * bos.dcIsolatorPerInverter +
    acDistributionBoard +
    units * mccbPerInverter +
    acSpd +
    earthing +
    containment +
    battery.banks * bos.batteryRackPerBank +
    battery.banks * bos.batteryFusePerBank +
    battery.banks * bos.batteryConnectorPerBank +
    units * bos.monitoringDonglePerInverter +
    bos.transport +
    bos.permittingPerSystem +
    bos.fireAndSafetyPerSystem +
    bos.civilWorksPerSystem +
    bos.generatorIntegrationPerSystem +
    bos.commissioningPerSystem +
    cableCost + extrasCost;
  const installation = (equipment + bosCost - extrasCost) * bos.installationFrac;
  const preVat = equipment + bosCost + installation;
  const vat = preVat * bos.vatFrac;

  const bomLineItems: BomLineItem[] = [
    { category: "equipment", itemId: panel.id, description: "Solar module", specification: `${panel.brand} ${panel.model} (${panel.watts} W)`, quantity: panelCount, unit: "module", unitPrice: panel.price, total: panelCost, source: catalog.source, confidence: panel.confidence },
    { category: "equipment", itemId: inverter.id, description: "Inverter", specification: `${inverter.brand} ${inverter.model} (${inverter.ratedAcKw} kW AC, ${inverter.phase})`, quantity: units, unit: "unit", unitPrice: inverter.price, total: inverterCost, source: catalog.source, confidence: inverter.confidence },
    ...(battery.product ? [
      { category: "equipment" as const, itemId: battery.product.id, description: "Battery module", specification: `${battery.product.brand} ${battery.product.model} (${battery.product.moduleKwh} kWh)`, quantity: battery.modules, unit: "module", unitPrice: battery.product.price, total: battery.modules * battery.product.price, source: catalog.source, confidence: battery.product.confidence },
      ...(battery.product.bduPrice > 0 ? [{ category: "equipment" as const, itemId: `${battery.product.id}-bdu`, description: "Battery disconnect and management unit", specification: `${battery.product.batteryClass} battery bank controller`, quantity: battery.banks, unit: "unit", unitPrice: battery.product.bduPrice, total: battery.banks * battery.product.bduPrice, source: catalog.source, confidence: battery.product.confidence }] : []),
    ] : []),
    ...(evChargerSelection ? [
      { category: "equipment" as const, itemId: evChargerSelection.product.id, description: "EV Charger", specification: `${evChargerSelection.product.brand} ${evChargerSelection.product.model} (${evChargerSelection.product.ratedKw} kW ${evChargerSelection.product.type})`, quantity: evChargerSelection.count, unit: "unit", unitPrice: evChargerSelection.product.price, total: evChargerCost, source: catalog.source, confidence: evChargerSelection.product.confidence },
    ] : []),
    { category: "cable", itemId: `pv-cable-${cables.pvString.sizeMm2}`, description: "PV string cable", specification: `${cables.pvString.sizeMm2} mm² copper`, quantity: stringCount * request.pvStringRunM * 2, unit: "m", unitPrice: cables.pvString.pricePerMeter, total: stringCount * request.pvStringRunM * 2 * cables.pvString.pricePerMeter, source: catalog.source, confidence: "indicative" },
    { category: "cable", itemId: `dc-cable-${cables.dcMain.sizeMm2}`, description: "DC main cable", specification: `${cables.dcMain.sizeMm2} mm² copper, ${cables.dcMain.parallelRuns} parallel run(s)`, quantity: units * request.dcMainRunM * 2 * cables.dcMain.parallelRuns, unit: "m", unitPrice: cables.dcMain.pricePerMeter, total: units * request.dcMainRunM * 2 * cables.dcMain.parallelRuns * cables.dcMain.pricePerMeter, source: catalog.source, confidence: "indicative" },
    { category: "cable", itemId: `ac-cable-${cables.acOutput.sizeMm2}`, description: "AC output cable", specification: `${cables.acOutput.sizeMm2} mm² copper, ${cables.acOutput.parallelRuns} parallel run(s)`, quantity: units * request.acRunM * cables.acOutput.parallelRuns, unit: "m", unitPrice: cables.acOutput.pricePerMeter, total: units * request.acRunM * cables.acOutput.parallelRuns * cables.acOutput.pricePerMeter, source: catalog.source, confidence: "indicative" },
    ...(cables.battery ? [{ category: "cable" as const, itemId: `battery-cable-${cables.battery.sizeMm2}`, description: "Battery interconnect cable", specification: `${cables.battery.sizeMm2} mm² copper, ${cables.battery.parallelRuns} parallel run(s)`, quantity: battery.banks * request.batteryRunM * 2 * cables.battery.parallelRuns, unit: "m", unitPrice: cables.battery.pricePerMeter, total: batteryCableCost, source: catalog.source, confidence: "indicative" as const }] : []),
    { category: "balance-of-system", itemId: "mounting", description: "PV mounting structure", specification: "Regional cost-book allowance", quantity: actualKwp, unit: "kWp", unitPrice: bos.mountingPerKwp, total: actualKwp * bos.mountingPerKwp, source: bos.source, confidence: "indicative" },
    { category: "balance-of-system", itemId: "mc4", description: "PV connectors", specification: "MC4 connector allowance", quantity: actualKwp, unit: "kWp", unitPrice: bos.mc4PerKwp, total: actualKwp * bos.mc4PerKwp, source: bos.source, confidence: "indicative" },
    { category: "balance-of-system", itemId: "dc-combiner", description: "DC combiner", specification: "Per-inverter allowance, when an inverter takes more than two strings", quantity: combinerUnits, unit: "unit", unitPrice: bos.dcCombinerPerInverter, total: combinerUnits * bos.dcCombinerPerInverter, source: bos.source, confidence: "indicative" },
    { category: "balance-of-system", itemId: "dc-spd", description: "DC surge protection", specification: "Per-inverter allowance", quantity: units, unit: "unit", unitPrice: bos.dcSpdPerInverter, total: units * bos.dcSpdPerInverter, source: bos.source, confidence: "indicative" },
    { category: "balance-of-system", itemId: "dc-isolator", description: "DC isolator switch", specification: "Suntree 4P 32A 1000VDC per inverter unit", quantity: units, unit: "unit", unitPrice: bos.dcIsolatorPerInverter, total: units * bos.dcIsolatorPerInverter, source: bos.source, confidence: "confirmed" },
    { category: "balance-of-system", itemId: "monitoring", description: "Wi-Fi monitoring dongle", specification: "Remote monitoring per inverter", quantity: units, unit: "unit", unitPrice: bos.monitoringDonglePerInverter, total: units * bos.monitoringDonglePerInverter, source: bos.source, confidence: "confirmed" },
    { category: "balance-of-system", itemId: "ac-db", description: "AC distribution board", specification: lotSpec, quantity: 1, unit: "lot", unitPrice: acDistributionBoard, total: acDistributionBoard, source: bos.source, confidence: "indicative" },
    { category: "balance-of-system", itemId: "mccb", description: "Inverter MCCB protection", specification: lotScale < 1 ? lotSpec : "Per-inverter allowance", quantity: units, unit: "unit", unitPrice: mccbPerInverter, total: units * mccbPerInverter, source: bos.source, confidence: "indicative" },
    { category: "balance-of-system", itemId: "ac-spd", description: "AC surge protection", specification: lotSpec, quantity: 1, unit: "lot", unitPrice: acSpd, total: acSpd, source: bos.source, confidence: "indicative" },
    { category: "balance-of-system", itemId: "earthing", description: "Earthing and bonding", specification: lotSpec, quantity: 1, unit: "lot", unitPrice: earthing, total: earthing, source: bos.source, confidence: "indicative" },
    { category: "balance-of-system", itemId: "containment", description: "Cable containment", specification: lotSpec, quantity: 1, unit: "lot", unitPrice: containment, total: containment, source: bos.source, confidence: "indicative" },
    ...(battery.banks > 0 ? [
      { category: "balance-of-system" as const, itemId: "battery-rack", description: "Battery rack or cabinet", specification: "Per-bank allowance", quantity: battery.banks, unit: "unit", unitPrice: bos.batteryRackPerBank, total: battery.banks * bos.batteryRackPerBank, source: bos.source, confidence: "indicative" as const },
      { category: "balance-of-system" as const, itemId: "battery-fuse", description: "Battery main fuse", specification: "Per-bank protection fuse", quantity: battery.banks, unit: "unit", unitPrice: bos.batteryFusePerBank, total: battery.banks * bos.batteryFusePerBank, source: bos.source, confidence: "confirmed" as const },
      { category: "balance-of-system" as const, itemId: "battery-connector", description: "Battery main connector", specification: "Per-bank interconnection pair", quantity: battery.banks, unit: "pair", unitPrice: bos.batteryConnectorPerBank, total: battery.banks * bos.batteryConnectorPerBank, source: bos.source, confidence: "confirmed" as const },
    ] : []),
    { category: "balance-of-system", itemId: "transport", description: "Transport and delivery", specification: "Project allowance", quantity: 1, unit: "lot", unitPrice: bos.transport, total: bos.transport, source: bos.source, confidence: "indicative" },
    { category: "service", itemId: "permitting", description: "Permitting & licensing", specification: "EPRA and utility approvals", quantity: 1, unit: "lot", unitPrice: bos.permittingPerSystem, total: bos.permittingPerSystem, source: bos.source, confidence: "indicative" },
    { category: "balance-of-system", itemId: "fire-safety", description: "Fire & safety equipment", specification: "Extinguishers and signage", quantity: 1, unit: "lot", unitPrice: bos.fireAndSafetyPerSystem, total: bos.fireAndSafetyPerSystem, source: bos.source, confidence: "indicative" },
    { category: "service", itemId: "civil-works", description: "Civil & structural works", specification: "Plinths and trenching", quantity: 1, unit: "lot", unitPrice: bos.civilWorksPerSystem, total: bos.civilWorksPerSystem, source: bos.source, confidence: "indicative" },
    { category: "balance-of-system", itemId: "generator-integration", description: "Generator integration", specification: "ATS and control logic", quantity: 1, unit: "lot", unitPrice: bos.generatorIntegrationPerSystem, total: bos.generatorIntegrationPerSystem, source: bos.source, confidence: "indicative" },
    { category: "service", itemId: "commissioning", description: "Commissioning & handover", specification: "Engineering sign-off", quantity: 1, unit: "lot", unitPrice: bos.commissioningPerSystem, total: bos.commissioningPerSystem, source: bos.source, confidence: "indicative" },
    { category: "service", itemId: "installation", description: "Installation and labour", specification: `${round(bos.installationFrac * 100, 0)}% of equipment and BOS`, quantity: 1, unit: "lot", unitPrice: installation, total: installation, source: bos.source, confidence: "indicative" },
  ];

  for (const item of bomLineItems) item.effectiveFrom = catalog.governance.effectiveFrom;
  bomLineItems.push(...extras.filter(e => e.quantity > 0).map(e => ({
    category: "service" as const, itemId: `extra-${e.id}`, description: e.description,
    specification: "Additional scope; confirm it is not already covered by an allowance",
    quantity: e.quantity, unit: e.unit, unitPrice: e.unitPrice, total: e.quantity * e.unitPrice,
    source: e.source, confidence: e.confidence, effectiveFrom: e.effectiveFrom,
  })));
  const batteryPerformance = assessBatteryPerformance(request, battery, actualKwp);
  const constraints = [
    architecture === "grid-tied" && requestedPvKwp > 0 && (energyBasis || (request.targetPvKwp ?? 0) > 0)
      ? `Grid-tied inverter sized to the ${round(requestedPvKwp)} kWp array at up to a ${round(request.dcAcRatio)} DC/AC ratio; the grid supplies the ${round(request.peakLoadKw + request.evConcurrentKw)} kW peak demand.`
      : `Inverter capacity includes a 25% margin above ${round(request.peakLoadKw + request.evConcurrentKw)} kW peak demand.`,
    request.backupHours > 0 && battery.product
      ? `Battery evaluated against ${round(request.backupHours)} h of ${round(request.essentialLoadKw)} kW essential load at end of life: ${round(Math.min(request.batteryDodFrac, battery.product.usableFraction ?? 1) * 100, 0)}% depth of discharge, ${round(request.batteryEndOfLifeFrac * 100, 0)}% end-of-life capacity and ${round((battery.product.roundTripEfficiencyFrac ?? SIZING_ROUND_TRIP_EFF) * 100, 0)}% round-trip efficiency applied, so usable ${round(battery.designUsableKwh)} kWh is below the ${round(battery.nameplateKwh)} kWh nameplate.`
      : "No outage autonomy target was requested.",
    `PV uses a ${round(actualKwp / acKw)} DC/AC ratio${actualKwp <= maxPvKwp ? " within" : " exceeding"} the selected inverter input limit.`,
    cables.pvString.compliant && cables.dcMain.compliant && cables.acOutput.compliant && (!cables.battery || cables.battery.compliant)
      ? `Cable sizes satisfy ampacity and voltage-drop checks after a ${round(derating * 100, 0)}% derating factor.`
      : `At least one cable circuit fails ampacity or voltage-drop checks after a ${round(derating * 100, 0)}% derating factor.`,
  ];
  const equipmentCompatibility: NonNullable<BuildableSystem["equipmentCompatibility"]> = [];
  const check = (status: "pass" | "fail" | "not-assessed", message: string) => equipmentCompatibility.push({ status, message });
  if (actualKwp > maxPvKwp) check("fail", "Installed PV capacity exceeds the selected inverter PV rating.");
  if (actualKwp > siteLimitKwp + 1e-6) check("fail", `Installed PV capacity (${round(actualKwp, 1)} kWp) exceeds the outlined site area limit (${round(siteLimitKwp, 1)} kWp).`);
  if (panelsPerString > panelCount || !unevenLayoutIsSound(panelCount, panelsPerString)) check(request.installedPanelsPerString ? "fail" : "not-assessed", "The panel count does not form equal full strings, and the strings cannot each have their own MPPT. Confirm the actual wiring and each MPPT layout with an installer.");
  if (inverter.pvElectricalSpecs && panel.vocTemperatureCoeffFracPerC !== undefined) {
    check(panelsPerString * coldVoc <= inverter.pvElectricalSpecs.maxDcVoltageV && stringVoltageV >= window.min && stringVoltageV <= window.max && panelsPerString <= panelCount ? "pass" : "fail", "Full PV string voltage at STC and cold open-circuit voltage against exact inverter limits. Hot operating voltage still needs installer confirmation.");
  } else check("not-assessed", "Exact PV voltage compatibility needs inverter limits and the panel Voc temperature coefficient.");
  const parallelStringsPerMppt = Math.ceil(stringCount / mpptInputs);
  if (inverter.maxMpptInputCurrentA && inverter.maxMpptShortCircuitCurrentA && panel.impA) {
    check(parallelStringsPerMppt * panel.impA <= inverter.maxMpptInputCurrentA && parallelStringsPerMppt * panel.iscA * 1.25 <= inverter.maxMpptShortCircuitCurrentA ? "pass" : "fail", "PV current per MPPT against operating and short-circuit limits (1.25 × Isc); assumes even string distribution.");
  } else check("not-assessed", "MPPT current compatibility needs panel Imp and both inverter current limits.");
  if (battery.product && battery.modules > 0) {
    if (inverter.batteryVoltageMinV === null || inverter.batteryVoltageMaxV === null) {
      check("not-assessed", "Battery bank voltage needs the inverter's declared battery voltage window.");
    } else if (battery.product.batteryClass === "HV" && (battery.bankVoltageV * HV_BANK_EMPTY_VOLTAGE_FRAC < inverter.batteryVoltageMinV || battery.bankVoltageV * HV_BANK_FULL_VOLTAGE_FRAC > inverter.batteryVoltageMaxV)) {
      check("not-assessed", `The ${battery.bankVoltageV} V battery bank is inside the inverter's ${inverter.batteryVoltageMinV} to ${inverter.batteryVoltageMaxV} V window at nominal voltage, but may leave it when nearly empty or fully charged. Confirm the bank's operating voltage range on the datasheet, or change the modules per bank.`);
    } else {
      check("pass", "Battery bank voltage against the declared inverter voltage window, at nominal voltage and across the charge range. Confirm charge and discharge voltage limits during commissioning.");
    }
    if (inverter.supportedBmsProtocols && battery.product.bmsProtocol) check(inverter.supportedBmsProtocols.includes(battery.product.bmsProtocol) ? "pass" : "fail", "Battery BMS protocol against the declared inverter protocols; confirm the manufacturer's approved model list and firmware.");
    else check("not-assessed", "Battery communications compatibility needs the exact BMS protocol and approved inverter protocols.");
  }
  const warnings: string[] = equipmentCompatibility.filter(item => item.status !== "pass").map(item => `${item.status === "fail" ? "Compatibility failed" : "Not assessed"}: ${item.message}`);
  for (const product of [panel, inverter, battery.product]) if (product?.profile) warnings.push(`${product.brand} ${product.model}: user-supplied specifications, revision ${product.profile.revision}, effective ${product.profile.effectiveFrom}. Datasheet: ${product.profile.datasheetUrl ?? "private scanned attachment"}. Monitoring integration must be configured separately.`);

  if (architecture !== "grid-tied" && acKw < request.peakLoadKw + request.evConcurrentKw) warnings.push("Installed inverter AC power is below peak demand; review grid support and load shedding.");
  if (!batteryPerformance.powerSufficient) warnings.push("Battery/inverter discharge power cannot meet the essential load. Add compatible battery power, change equipment or reduce the backup load.");
  if (!batteryPerformance.autonomySufficient) warnings.push("Installed battery cannot meet the requested backup duration at design end of life.");
  if (["no-surplus", "insufficient"].includes(batteryPerformance.rechargeStatus)) warnings.push("Solar remaining after daytime loads cannot refill the usable battery within the assessed sun hours. Review PV capacity, load timing or grid/generator charging.");
  if (battery.product && battery.modules > 0 && batteryPerformance.rechargeStatus === "not-assessed") warnings.push("Battery solar recharge has not been assessed; supply site sun hours and daytime load.");
  if (request.siteEnvironment === "coastal") warnings.push("Coastal site: confirm corrosion-rated mounting, marine-grade fasteners and suitable enclosures. No corrosion premium is included without a supplier quote.");
  if (extras.length) warnings.push("Additional quotation scope must be checked against existing BOS allowances to avoid double-counting.");
  if (!(request.targetPvKwp && request.targetPvKwp > 0) && !energyBasis) {
    warnings.push("Not assessed: the array follows the inverter rating and DC/AC ratio because no solar yield was supplied, so it is not sized from the site's daily energy.");
  }
  if (leastWasteBelowString && !request.installedPanelCount) {
    warnings.push(`The least-waste array (${round(targetPvKwp, 2)} kWp) is smaller than the shortest string this inverter accepts (${shortestStringPanels} panels), so the array built will waste more than the limit. Allowing export or adding storage would use the surplus.`);
  }
  if (energyBasis?.assumedFlatProfile) {
    warnings.push("Not assessed: no hourly load profile was supplied, so half of the daily energy was assumed to fall in sun hours when sizing the array.");
  }
  if (requestedPvKwp > maxPvKwp) {
    warnings.push(`PV was limited to ${round(maxPvKwp)} kWp by the selected inverter input rating.`);
  }
  for (const product of [panel, inverter, battery.product]) {
    if (product && !product.profile && !product.governance?.referenceUrl) {
      warnings.push(`Not assessed: no manufacturer datasheet is recorded for the ${product.brand} ${product.model}. Obtain the official datasheet and confirm ratings before procurement.`);
    }
  }
  if (bos.currency === "KES" && request.quotationVatFrac === undefined) {
    warnings.push("Not assessed: the quote applies 16% VAT to every item. Kenya's VAT treatment of solar panels and lithium batteries has changed in recent Finance Acts; confirm the current treatment with the supplier or KRA and set the quotation VAT if it differs.");
  }
  if (inverter.confidence !== "confirmed") {
    warnings.push(`The ${inverter.model} price is ${inverter.confidence} and needs a supplier quote.`);
  }
  if (window.generic) {
    warnings.push("The PV voltage window is a family-level estimate; exact model MPPT and absolute DC limits require datasheet confirmation.");
  }
  if (panel.vocTemperatureCoeffFracPerC === undefined) warnings.push("Cold panel voltage uses an assumed temperature coefficient; confirm the exact panel datasheet coefficient.");
  if (panelsPerString > maxPanelsPerString) {
    warnings.push("The selected panel count cannot fit the available cold-voltage window.");
  }
  if (cables.pvString.actualDropPct > 1 || cables.dcMain.actualDropPct > 1) {
    warnings.push("A PV cable run exceeds the 1% voltage-drop target and needs an engineering review.");
  }
  if (cables.acOutput.actualDropPct > 2.5) {
    warnings.push("The AC cable run exceeds the 2.5% voltage-drop target and needs an engineering review.");
  }
  if (cables.battery && cables.battery.actualDropPct > 1) {
    warnings.push("The battery cable run exceeds the 1% voltage-drop target and needs an engineering review.");
  }
  for (const [name, cable] of Object.entries(cables)) {
    if (cable && !cable.ampacityCompliant) {
      warnings.push(`${name} cable ampacity is insufficient after derating; no compliant catalog conductor was found.`);
    }
  }
  if (!request.selectedInverterId && request.preferredBrand !== "auto" && inverter.brand !== request.preferredBrand) {
    warnings.push(`No ${request.preferredBrand} model matched the requested architecture, so the closest catalog alternative was selected.`);
  }
  if (request.phase !== "auto" && inverter.phase !== request.phase) {
    warnings.push(`No ${request.phase} inverter matched the requested architecture and capacity; ${inverter.phase} equipment was selected and requires electrical compatibility review.`);
  }

  return {
    batteryPerformance,
    equipmentCompatibility,
    catalogVersion: catalog.version,
    catalogSource: catalog.source,
    currency: bos.currency,
    architecture,
    phase: inverter.phase,
    inverter: { product: inverter, units, acKw: round(acKw), maxPvKwp: round(maxPvKwp) },
    pv: {
      panel,
      targetKwp: round(targetPvKwp),
      actualKwp: round(actualKwp),
      panelCount,
      panelsPerString,
      stringCount,
      dcAcRatio: round(actualKwp / acKw),
      ...(energyBasis ? { energyBasis } : {}),
    },
    battery,
    cables,
    evCharger: evChargerSelection,
    cost: {
      currency: bos.currency,
      equipment: round(equipment, 0),
      bos: round(bosCost, 0),
      installation: round(installation, 0),
      preVat: round(preVat, 0),
      vat: round(vat, 0),
      total: round(preVat + vat, 0),
    },
    bom: {
      version: catalog.version,
      source: catalog.source,
      reviewStatus: catalog.governance.reviewStatus,
      effectiveFrom: catalog.governance.effectiveFrom,
      sourceUrl: catalog.governance.sourceUrl,
      currency: bos.currency,
      lineItems: bomLineItems
        .filter((item) => item.total > 0)
        .map((item) => ({ ...item, quantity: round(item.quantity, 2), unitPrice: round(item.unitPrice, 2), total: round(item.total, 2) })),
      subtotal: round(bomLineItems.reduce((sum, item) => sum + item.total, 0), 0),
    },
    constraints,
    warnings,
    recommendations: [
      {
        title: `${architecture} ${inverter.phase} architecture`,
        why: gridAvailableNarrative(request, architecture),
        bindingConstraint: `${round(request.peakLoadKw + request.evConcurrentKw)} kW coincident site and EV demand`,
        confirmation: "Confirm the site supply phase, export permission, and outage requirements before procurement.",
      },
      {
        title: `${round(actualKwp)} kWp PV array`,
        why: energyBasis
          ? `${panelCount} × ${panel.watts} W modules are sized to supply ${round(energyBasis.dailyKwhToSupply, 1)} kWh/day at ${round(energyBasis.yieldKwhPerKwpDay, 2)} kWh per kWp per day: ${energyBasis.basis}. The site uses ${round(request.dailyLoadKwh + (request.evDaytimeKwh ?? 0) + (request.evNightKwh ?? 0), 1)} kWh/day.`
          : request.targetPvKwp && request.targetPvKwp > 0
            ? `${panelCount} × ${panel.watts} W modules meet the requested ${round(request.targetPvKwp)} kWp array.`
            : `${panelCount} × ${panel.watts} W modules follow the inverter rating at a ${round(actualKwp / acKw)} DC/AC ratio. No solar yield was supplied, so the array is not sized from the site's daily energy.`,
        bindingConstraint: siteLimitKwp < Math.min(requestedPvKwp, maxPvKwp) ? `${round(siteLimitKwp)} kWp usable site area limit` : requestedPvKwp > maxPvKwp ? `${round(maxPvKwp)} kWp inverter PV input limit` : `${round(targetPvKwp)} kWp design target`,
        confirmation: "Confirm roof or ground area, shading, orientation, and final string layout on site.",
      },
      {
        title: battery.product ? `${round(battery.usableKwh)} kWh usable storage` : "No battery storage",
        why: battery.product
          ? `${battery.modules} × ${battery.product.moduleKwh} kWh modules at ${round(Math.min(request.batteryDodFrac, battery.product.usableFraction ?? 1) * 100, 0)}% DoD give ${round(battery.usableKwh)} kWh usable. Estimated end-of-life autonomy is ${round(battery.backupHoursAtEndOfLife ?? 0)} h at ${round(request.essentialLoadKw)} kW; check both discharge power and autonomy before relying on backup.`
          : "No storage autonomy target applies to the selected grid-tied architecture.",
        bindingConstraint: battery.product ? `${round(request.essentialLoadKw)} kW essential load at ${round(request.backupHours)} hours` : "No requested outage autonomy",
        confirmation: battery.product ? "Confirm cabinet layout, ventilation, protection, and manufacturer-approved inverter compatibility." : "Revisit storage if resilience or tariff shifting becomes a project objective.",
      },
    ],
  };
}

function gridAvailableNarrative(request: SizingRequest, architecture: Architecture): string {
  if (!request.gridAvailable) return "The site has no dependable grid connection, so the design must operate as an off-grid system.";
  if (architecture === "hybrid") return "The site has grid supply but also requests essential-load autonomy, so a hybrid power path is required.";
  return "The site has grid supply and no storage autonomy requirement, so grid-tied equipment avoids unnecessary battery cost.";
}

export function analyzeSizingSensitivityReport(
  request: SizingRequest,
  catalog: SizingCatalog = DEFAULT_SIZING_CATALOG,
): SizingSensitivityReport {
  const base = sizeSystem(request, catalog);
  const variants: Array<{ id: string; label: string; request: SizingRequest }> = [
    { id: "base", label: "Baseline", request },
    { id: "load-growth", label: "+20% load", request: { ...request, dailyLoadKwh: request.dailyLoadKwh * 1.2, peakLoadKw: request.peakLoadKw * 1.2, essentialLoadKw: request.essentialLoadKw * 1.2 } },
    { id: "longer-backup", label: "+50% backup", request: { ...request, backupHours: request.backupHours * 1.5 } },
    { id: "lower-pv", label: "−10% PV", request: { ...request, targetPvKwp: base.pv.actualKwp * 0.9 } },
    { id: "higher-pv", label: "+10% PV", request: { ...request, targetPvKwp: base.pv.actualKwp * 1.1 } },
  ];
  const cases: SizingSensitivityCase[] = [];
  const excluded: SizingSensitivityExclusion[] = [];

  for (const variant of variants) {
    try {
      const result = sizeSystem(variant.request, catalog);
      cases.push({
        id: variant.id,
        label: variant.label,
        pvKwp: result.pv.actualKwp,
        inverterAcKw: result.inverter.acKw,
        batteryUsableKwh: result.battery.usableKwh,
        capex: result.cost.total,
        currency: result.cost.currency,
        warningCount: result.warnings.length,
      });
    } catch (error) {
      // A variant that no catalog equipment can build is a real finding
      // about the design headroom, so report it instead of quietly
      // shortening the table.
      excluded.push({
        id: variant.id,
        label: variant.label,
        reason:
          error instanceof Error
            ? error.message
            : "This variant could not be sized.",
      });
    }
  }

  return { cases, excluded };
}

/**
 * Backward-compatible view returning only the buildable variants. Prefer
 * `analyzeSizingSensitivityReport` so excluded variants stay visible.
 */
export function analyzeSizingSensitivity(
  request: SizingRequest,
  catalog: SizingCatalog = DEFAULT_SIZING_CATALOG,
): SizingSensitivityCase[] {
  return analyzeSizingSensitivityReport(request, catalog).cases;
}

export const DEFAULT_SIZING_REQUEST: SizingRequest = {
  dailyLoadKwh: 30,
  peakLoadKw: 5,
  essentialLoadKw: 2.5,
  backupHours: 4,
  evConcurrentKw: 0,
  gridAvailable: true,
  exportAllowed: false,
  architecture: "auto",
  preferredBrand: "auto",
  phase: "auto",
  dcAcRatio: 1.3,
  panelWatts: 620,
  batteryDodFrac: 0.9,
  batteryEndOfLifeFrac: 0.8,
  minimumAmbientC: 10,
  installationMethod: "free-air",
  cableAmbientC: 30,
  pvStringRunM: 25,
  dcMainRunM: 8,
  acRunM: 20,
  batteryRunM: 3,
};

export * from "./catalog";
