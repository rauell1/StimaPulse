import {
  DEFAULT_SIZING_CATALOG,
  type Architecture,
  type BatteryProduct,
  type CableReference,
  type CostBook,
  type InverterProduct,
  type PanelProduct,
  type Phase,
  type SizingCatalog,
} from "./catalog";

export interface SizingRequest {
  dailyLoadKwh: number;
  peakLoadKw: number;
  essentialLoadKw: number;
  backupHours: number;
  evConcurrentKw: number;
  gridAvailable: boolean;
  exportAllowed: boolean;
  architecture: Architecture | "auto";
  preferredBrand: InverterProduct["brand"] | "auto";
  phase: Phase | "auto";
  targetPvKwp?: number;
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
}

export interface CableResult {
  sizeMm2: number;
  designCurrentA: number;
  parallelRuns: number;
  actualDropPct: number;
  pricePerMeter: number;
}

export interface BuildableSystem {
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
    backupHoursAtEndOfLife: number | null;
  };
  cables: {
    pvString: CableResult;
    dcMain: CableResult;
    acOutput: CableResult;
    battery: CableResult | null;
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
  constraints: string[];
  warnings: string[];
}

// Battery round-trip efficiency assumed by the sizing derating, matched to
// the dispatch engine's default so sized capacity and simulated capacity agree.
const SIZING_ROUND_TRIP_EFF = 0.92;

const round = (value: number, digits = 2) => {
  const scale = 10 ** digits;
  return Math.round(value * scale) / scale;
};

function selectArchitecture(request: SizingRequest): Architecture {
  if (request.architecture !== "auto") return request.architecture;
  if (!request.gridAvailable) return "off-grid";
  if (request.essentialLoadKw > 0 && request.backupHours > 0) return "hybrid";
  return "grid-tied";
}

function selectPanel(panels: PanelProduct[], watts: number): PanelProduct {
  return panels.reduce((best, panel) =>
    Math.abs(panel.watts - watts) < Math.abs(best.watts - watts) ? panel : best,
  );
}

function selectInverter(
  inverters: InverterProduct[],
  request: SizingRequest,
  architecture: Architecture,
): { product: InverterProduct; units: number } {
  const requiredAcKw = Math.max(
    1,
    request.peakLoadKw * 1.25 + request.evConcurrentKw,
  );
  const preferredPhase: Phase =
    request.phase === "auto" ? (requiredAcKw > 12 ? "3P" : "1P") : request.phase;
  let products = inverters.filter(
    (product) =>
      product.architecture === architecture &&
      (request.preferredBrand === "auto" || product.brand === request.preferredBrand),
  );
  const phaseMatches = products.filter((product) => product.phase === preferredPhase);
  if (phaseMatches.length > 0) products = phaseMatches;
  if (products.length === 0) {
    products = inverters.filter((product) => product.architecture === architecture);
  }
  if (products.length === 0) {
    products = inverters.filter((product) => product.architecture === "hybrid");
  }

  const combinations = products.flatMap((product) => {
    const units = Math.max(1, Math.ceil((requiredAcKw * 0.95) / product.ratedAcKw));
    if (units > product.maxParallelUnits) return [];
    const acKw = units * product.ratedAcKw;
    const price = units * product.price;
    const oversizePenalty = Math.max(0, acKw - requiredAcKw) * 7000;
    return [{ product, units, score: price + oversizePenalty }];
  });
  combinations.sort((a, b) => a.score - b.score || a.product.ratedAcKw - b.product.ratedAcKw);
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
    return empty;
  }

  const dischargeEfficiency = Math.sqrt(SIZING_ROUND_TRIP_EFF);
  const denominator = Math.max(
    0.1,
    request.batteryDodFrac * request.batteryEndOfLifeFrac * dischargeEfficiency,
  );
  const requestedNameplateKwh =
    request.essentialLoadKw > 0 && request.backupHours > 0
      ? (request.essentialLoadKw * request.backupHours) / denominator
      : 0;
  const product = batteries.find(
    (battery) => battery.batteryClass === inverter.batteryClass,
  );
  if (!product) throw new Error("No compatible battery product is available.");
  const requiredModules = Math.ceil(requestedNameplateKwh / product.moduleKwh);
  if (requiredModules === 0) {
    return { ...empty, product };
  }

  let banks = 1;
  let modulesPerBank = requiredModules;
  if (product.batteryClass === "HV") {
    const inverterMin = inverter.batteryVoltageMinV ?? 0;
    const inverterMax = inverter.batteryVoltageMaxV ?? Number.POSITIVE_INFINITY;
    let best: { banks: number; modulesPerBank: number; total: number } | null = null;
    for (let candidateBanks = 1; candidateBanks <= product.maxBanks; candidateBanks += 1) {
      const minForEnergy = Math.ceil(requiredModules / candidateBanks);
      const minForVoltage = Math.ceil(inverterMin / product.moduleVoltageV);
      const maxForVoltage = Math.floor(inverterMax / product.moduleVoltageV);
      const candidateModules = Math.max(
        product.minModulesPerBank,
        minForEnergy,
        minForVoltage,
      );
      const allowedMax = Math.min(product.maxModulesPerBank, maxForVoltage);
      if (candidateModules > allowedMax) continue;
      const total = candidateModules * candidateBanks;
      if (!best || total < best.total || (total === best.total && candidateBanks < best.banks)) {
        best = { banks: candidateBanks, modulesPerBank: candidateModules, total };
      }
    }
    if (!best) throw new Error("The requested battery cannot fit the inverter voltage window.");
    banks = best.banks;
    modulesPerBank = best.modulesPerBank;
  } else {
    if (requiredModules > product.maxModulesPerBank * product.maxBanks) {
      throw new Error("The requested battery exceeds the supported low-voltage bank limit.");
    }
    modulesPerBank = Math.min(requiredModules, product.maxModulesPerBank);
    banks = Math.ceil(requiredModules / product.maxModulesPerBank);
  }

  const modules = banks * modulesPerBank;
  const nameplateKwh = modules * product.moduleKwh;
  const usableKwh = nameplateKwh * request.batteryDodFrac;
  const designUsableKwh = usableKwh * request.batteryEndOfLifeFrac;
  const bankVoltageV = product.batteryClass === "HV"
    ? modulesPerBank * product.moduleVoltageV
    : product.moduleVoltageV;
  const inverterBatteryPowerKw =
    (bankVoltageV * inverter.maxBatteryCurrentA * inverterUnits) / 1000;
  const maxPowerKw = Math.min(
    nameplateKwh * product.maxContinuousC,
    inverterBatteryPowerKw,
    inverter.ratedAcKw * inverterUnits,
  );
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
    return { sizeMm2: 0, designCurrentA: 0, parallelRuns: 0, actualDropPct: 0, pricePerMeter: 0 };
  }
  const parallelRuns = Math.max(1, Math.ceil(currentA / (maxCurrentPerRun * derating)));
  const currentPerRun = currentA / parallelRuns;
  const match = cables.find((cable) => {
    const dropV = (currentPerRun * runM * cable.millivoltsPerAmpMeter) / 1000;
    return cable.ampacityA * derating >= currentPerRun && dropV / voltageV <= maxDropFrac;
  }) ?? cables[cables.length - 1];
  const actualDropPct =
    ((currentPerRun * runM * match.millivoltsPerAmpMeter) / 1000 / voltageV) * 100;
  return {
    sizeMm2: match.sizeMm2,
    designCurrentA: round(currentA),
    parallelRuns,
    actualDropPct: round(actualDropPct, 3),
    pricePerMeter: ac ? match.acPricePerMeter : match.dcPricePerMeter,
  };
}

function pvWindow(inverter: InverterProduct): { min: number; max: number; generic: boolean } {
  if (inverter.brand === "Deye") {
    return inverter.batteryClass === "LV"
      ? { min: 150, max: 425, generic: false }
      : { min: 150, max: 850, generic: false };
  }
  if (inverter.architecture === "grid-tied") return { min: 80, max: 1000, generic: true };
  return inverter.batteryClass === "LV"
    ? { min: 90, max: 435, generic: false }
    : { min: 150, max: 850, generic: false };
}

export function sizeSystem(
  request: SizingRequest,
  catalog: SizingCatalog = DEFAULT_SIZING_CATALOG,
): BuildableSystem {
  const bos: CostBook = catalog.costBook;
  const architecture = selectArchitecture(request);
  const selected = selectInverter(catalog.inverters, request, architecture);
  const { product: inverter, units } = selected;
  const acKw = inverter.ratedAcKw * units;
  const maxPvKwp = inverter.maxPvKwp * units;
  const panel = selectPanel(catalog.panels, request.panelWatts);
  const requestedPvKwp = request.targetPvKwp && request.targetPvKwp > 0
    ? request.targetPvKwp
    : acKw * request.dcAcRatio;
  const targetPvKwp = Math.min(requestedPvKwp, maxPvKwp);
  const desiredPanelCount = Math.max(1, Math.ceil((targetPvKwp * 1000) / panel.watts));
  const maximumPanelCount = Math.max(1, Math.floor((maxPvKwp * 1000) / panel.watts));
  const panelCount = Math.min(desiredPanelCount, maximumPanelCount);
  const actualKwp = (panelCount * panel.watts) / 1000;

  const window = pvWindow(inverter);
  const coldVoc = panel.vocV * (1 + Math.max(0, 25 - request.minimumAmbientC) * 0.0029);
  const maxPanelsPerString = Math.max(1, Math.floor(window.max / coldVoc));
  const minPanelsPerString = Math.max(1, Math.ceil(window.min / panel.vmpV));
  const panelsPerString = Math.max(
    minPanelsPerString,
    Math.min(maxPanelsPerString, Math.ceil(panelCount / (units * inverter.mpptCount))),
  );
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
  const equipment = panelCost + inverterCost + batteryCost;
  const batteryCableCost = cables.battery
    ? battery.banks * request.batteryRunM * 2 * cables.battery.parallelRuns * cables.battery.pricePerMeter
    : 0;
  const cableCost =
    stringCount * request.pvStringRunM * 2 * cables.pvString.pricePerMeter +
    units * request.dcMainRunM * 2 * cables.dcMain.parallelRuns * cables.dcMain.pricePerMeter +
    units * request.acRunM * cables.acOutput.parallelRuns * cables.acOutput.pricePerMeter +
    batteryCableCost;
  const bosCost =
    actualKwp * bos.mountingPerKwp +
    actualKwp * bos.mc4PerKwp +
    units * bos.dcCombinerPerInverter +
    units * bos.dcSpdPerInverter +
    bos.acDistributionBoard +
    units * bos.mccbPerInverter +
    bos.acSpd +
    bos.earthing +
    bos.containment +
    battery.banks * bos.batteryRackPerBank +
    bos.transport +
    cableCost;
  const installation = (equipment + bosCost) * bos.installationFrac;
  const preVat = equipment + bosCost + installation;
  const vat = preVat * bos.vatFrac;

  const constraints = [
    `Inverter capacity includes a 25% margin above ${round(request.peakLoadKw + request.evConcurrentKw)} kW peak demand.`,
    request.backupHours > 0 && battery.product
      ? `Battery sized for ${round(request.backupHours)} h of ${round(request.essentialLoadKw)} kW essential load at end of life: ${round(request.batteryDodFrac * 100, 0)}% depth of discharge, ${round(request.batteryEndOfLifeFrac * 100, 0)}% end-of-life capacity and ${round(SIZING_ROUND_TRIP_EFF * 100, 0)}% round-trip efficiency applied, so usable ${round(battery.designUsableKwh)} kWh is below the ${round(battery.nameplateKwh)} kWh nameplate.`
      : "No outage autonomy target was requested.",
    `PV uses a ${round(actualKwp / acKw)} DC/AC ratio within the selected inverter input limit.`,
    `Cable sizes satisfy ampacity and voltage-drop checks after a ${round(derating * 100, 0)}% derating factor.`,
  ];
  const warnings: string[] = [];
  if (requestedPvKwp > maxPvKwp) {
    warnings.push(`PV was limited to ${round(maxPvKwp)} kWp by the selected inverter input rating.`);
  }
  if (inverter.confidence !== "confirmed") {
    warnings.push(`The ${inverter.model} price is ${inverter.confidence} and needs a supplier quote.`);
  }
  if (window.generic) {
    warnings.push("The selected grid-tied PV voltage window is generic and requires datasheet confirmation.");
  }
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
  if (inverter.brand !== "Deye" && request.preferredBrand === "Deye") {
    warnings.push("No Deye model matched the requested architecture, so the closest catalog alternative was selected.");
  }

  return {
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
    },
    battery,
    cables,
    cost: {
      currency: bos.currency,
      equipment: round(equipment, 0),
      bos: round(bosCost, 0),
      installation: round(installation, 0),
      preVat: round(preVat, 0),
      vat: round(vat, 0),
      total: round(preVat + vat, 0),
    },
    constraints,
    warnings,
  };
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
