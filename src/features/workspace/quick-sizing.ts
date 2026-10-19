import { irrFrac } from "@/domain/engine/financial";
import type { BatteryProduct, BuildableSystem, InverterProduct, SizingCatalog } from "@/domain/sizing";
import { defaultDraft, type PlanDraft } from "./plan-draft";

/**
 * The one-screen installer sizing sheet, laid out like the sizing workbook
 * (solar_sizing_calculator_Final.xlsx): pick a size or a load, the exact
 * equipment, and read the system, checks, quotation and payback at once.
 * The inputs become an ordinary assessment draft, so sizing, prices and
 * the saved assessment all come from the same engine and catalog.
 */
export type InverterClass = "LV" | "HV" | "Grid-Tied";

export interface QuickInputs {
  method: "direct" | "load";
  targetKw: number;
  dailyLoadKwh: number;
  peakLoadKw: number;
  essentialLoadKw: number;
  backupHours: number;
  brand: string;
  inverterClass: InverterClass;
  inverterId: string;
  /** 0 = use the suggested number of units. */
  inverterUnits: number;
  panelId: string;
  dcAcRatio: number;
  /** 0 = let the engine choose panels per string. */
  panelsPerString: number;
  batteryId: string | null;
  batteryDodPct: number;
  daytimeLoadKw: number;
  tariffMajor: number;
  yieldKwhPerKwpDay: number;
  selfUsePct: number;
  escalationPct: number;
  vatPct: number;
  hasGenerator: boolean;
}

/** Inverters an installer can pick: catalog models, not workspace-uploaded profiles or discontinued ones. */
function pickable<T extends InverterProduct | BatteryProduct>(items: T[]): T[] {
  return items.filter(item => !item.profile && item.governance?.lifecycleStatus !== "discontinued");
}

export function inverterClassOf(inverter: InverterProduct): InverterClass {
  return inverter.architecture === "grid-tied" || inverter.batteryClass === "none" ? "Grid-Tied" : inverter.batteryClass;
}

export function inverterOptions(catalog: SizingCatalog, brand: string, inverterClass: InverterClass): InverterProduct[] {
  return pickable(catalog.inverters)
    .filter(item => item.brand === brand && item.architecture !== "off-grid" && inverterClassOf(item) === inverterClass)
    .sort((a, b) => a.ratedAcKw - b.ratedAcKw || a.phase.localeCompare(b.phase) || a.price - b.price);
}

export function brandOptions(catalog: SizingCatalog): string[] {
  return [...new Set(pickable(catalog.inverters).filter(item => item.architecture !== "off-grid").map(item => item.brand))].sort();
}

export function classOptions(catalog: SizingCatalog, brand: string): InverterClass[] {
  return (["LV", "HV", "Grid-Tied"] as const).filter(inverterClass => inverterOptions(catalog, brand, inverterClass).length > 0);
}

export function batteryOptions(catalog: SizingCatalog, inverter: InverterProduct | undefined): BatteryProduct[] {
  if (!inverter || inverterClassOf(inverter) === "Grid-Tied") return [];
  return pickable(catalog.batteries).filter(item => item.batteryClass === inverter.batteryClass);
}

/** Moves the brand, class, model and battery choices onto valid catalog items after one of them changes. */
export function reconcileEquipment(inputs: QuickInputs, catalog: SizingCatalog): QuickInputs {
  const brands = brandOptions(catalog);
  const brand = brands.includes(inputs.brand) ? inputs.brand : brands[0] ?? inputs.brand;
  const classes = classOptions(catalog, brand);
  const inverterClass = classes.includes(inputs.inverterClass) ? inputs.inverterClass : classes[0] ?? inputs.inverterClass;
  const inverters = inverterOptions(catalog, brand, inverterClass);
  const inverter = inverters.find(item => item.id === inputs.inverterId) ?? inverters[0];
  const batteries = batteryOptions(catalog, inverter);
  const batteryId = batteries.some(item => item.id === inputs.batteryId) ? inputs.batteryId : batteries[0]?.id ?? null;
  const panels = catalog.panels.filter(item => !item.profile);
  const panelId = panels.some(item => item.id === inputs.panelId) ? inputs.panelId : panels.find(item => item.watts === 620)?.id ?? panels[0]?.id ?? inputs.panelId;
  return { ...inputs, brand, inverterClass, inverterId: inverter?.id ?? inputs.inverterId, batteryId, panelId };
}

export function defaultQuickInputs(catalog: SizingCatalog, tariffMajor = 0): QuickInputs {
  return reconcileEquipment({
    method: "direct", targetKw: 5, dailyLoadKwh: 30, peakLoadKw: 5, essentialLoadKw: 2.5, backupHours: 4,
    brand: "Deye", inverterClass: "LV", inverterId: "", inverterUnits: 0,
    panelId: "jinko-620", dcAcRatio: 1.3, panelsPerString: 0,
    batteryId: null, batteryDodPct: 90, daytimeLoadKw: 0,
    tariffMajor, yieldKwhPerKwpDay: 4.3, selfUsePct: 85, escalationPct: 6, vatPct: 16, hasGenerator: false,
  }, catalog);
}

/** Units the workbook suggests for a directly entered size: enough for 95% of the target. */
export function suggestedUnits(inputs: QuickInputs, inverter: InverterProduct): number {
  const targetKw = inputs.method === "direct" ? inputs.targetKw : inputs.peakLoadKw * 1.25;
  return Math.max(1, Math.ceil((targetKw * 0.95) / inverter.ratedAcKw));
}

/** The assessment draft these inputs describe, on top of the market defaults in `base`. */
export function quickDraft(inputs: QuickInputs, catalog: SizingCatalog, base: PlanDraft = defaultDraft()): PlanDraft {
  const inverter = catalog.inverters.find(item => item.id === inputs.inverterId);
  if (!inverter) throw new Error("Choose an inverter model.");
  const units = inputs.inverterUnits > 0 ? Math.round(inputs.inverterUnits)
    : inputs.method === "direct" ? suggestedUnits(inputs, inverter) : undefined;
  const panel = catalog.panels.find(item => item.id === inputs.panelId);
  const gridTied = inverterClassOf(inverter) === "Grid-Tied";
  return {
    ...base,
    dailyLoadKwh: inputs.dailyLoadKwh,
    peakLoadKw: inputs.peakLoadKw,
    essentialLoadKw: gridTied ? 0 : Math.min(inputs.essentialLoadKw, inputs.peakLoadKw),
    backupHours: gridTied ? 0 : inputs.backupHours,
    gridAvailable: true,
    offPeakPriceMajor: inputs.tariffMajor,
    escalationPct: inputs.escalationPct,
    analysisYears: 25,
    autoSize: true,
    autoCost: true,
    architecture: inverter.architecture,
    preferredBrand: inverter.brand,
    phase: "auto",
    selectedInverterId: inverter.id,
    installedInverterUnits: units,
    selectedPanelId: panel?.id ?? null,
    panelWatts: panel?.watts ?? base.panelWatts,
    installedPanelsPerString: inputs.panelsPerString > 0 ? Math.round(inputs.panelsPerString) : undefined,
    selectedBatteryId: gridTied ? null : inputs.batteryId,
    dcAcRatio: inputs.dcAcRatio,
    batteryDodPct: inputs.batteryDodPct,
    daytimeLoadKw: gridTied ? null : inputs.daytimeLoadKw,
    batteryCyclesPerDay: base.batteryCyclesPerDay ?? 1,
    batteryRatedCycles: base.batteryRatedCycles ?? 6000,
    batteryCalendarYears: base.batteryCalendarYears ?? 10,
    hasGenerator: inputs.hasGenerator,
    quotationVatPct: inputs.vatPct,
  };
}

export interface QuickSavings {
  year1: number;
  /** Years until cumulative savings repay the installed cost; null when it takes longer than the period. */
  paybackYears: number | null;
  netSavings: number;
  irr: number | null;
}

/**
 * The workbook's quick financial case: yearly solar savings from a specific
 * yield and self-consumption share at an escalating tariff, less O&M (1.5%
 * of cost, rising 5% a year) and one battery replacement at 60% of the
 * storage cost. The full assessment replaces this with the hourly model.
 */
export function quickSavings(input: {
  pvKwp: number;
  capex: number;
  storageCost: number;
  replacementYear: number | null;
  yieldKwhPerKwpDay: number;
  selfUseFrac: number;
  tariffMajor: number;
  escalationFrac: number;
  years?: number;
}): QuickSavings {
  const years = input.years ?? 25;
  const flows = [-input.capex];
  let cumulative = -input.capex;
  let paybackYears: number | null = null;
  for (let year = 1; year <= years; year += 1) {
    const savings = input.pvKwp * input.yieldKwhPerKwpDay * 365 * input.selfUseFrac * input.tariffMajor
      * (1 + input.escalationFrac) ** (year - 1) * (1 - 0.005) ** (year - 1);
    const maintenance = 0.015 * input.capex * 1.05 ** (year - 1);
    const replacement = year === input.replacementYear ? 0.6 * input.storageCost : 0;
    const flow = savings - maintenance - replacement;
    if (paybackYears === null && flow > 0 && cumulative + flow >= 0) paybackYears = year - 1 - cumulative / flow;
    cumulative += flow;
    flows.push(flow);
  }
  return { year1: flows[1] ?? 0, paybackYears, netSavings: cumulative + input.capex, irr: irrFrac(flows) };
}

/** Storage equipment and its rack, fuse, connector and cable lines, as the workbook's storage subtotal. */
export function storageCost(sizing: BuildableSystem): number {
  const storageIds = new Set(["battery-rack", "battery-fuse", "battery-connector"]);
  return sizing.bom.lineItems
    .filter(item => (sizing.battery.product && item.itemId.startsWith(sizing.battery.product.id)) || storageIds.has(item.itemId) || item.itemId.startsWith("battery-cable-"))
    .reduce((sum, item) => sum + item.total, 0);
}
