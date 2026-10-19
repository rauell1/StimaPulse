import { irrFrac } from "@/domain/engine/financial";
import { sizeSystem, type BatteryProduct, type BuildableSystem, type InverterProduct, type SizingCatalog } from "@/domain/sizing";
import { defaultDraft, draftToSizingRequest, type PlanDraft } from "./plan-draft";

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

export interface QuickQuestions {
  /** System size, kW AC. */
  kw: number;
  /** Hours the battery should carry half of the system's power; 0 = no battery. */
  backupHours: number;
  tariffMajor: number;
}

/**
 * The three-question estimate on Home: the engine picks the equipment for a
 * system size and backup time, and the full Quick sizing page opens on the
 * same choices, so both screens show the same system and price.
 */
export function estimateInputs(catalog: SizingCatalog, questions: QuickQuestions): QuickInputs {
  const kw = Math.max(1, questions.kw);
  const backupHours = Math.max(0, questions.backupHours);
  const essentialLoadKw = backupHours > 0 ? Math.round(kw * 5) / 10 : 0;
  const peakLoadKw = Math.round((kw / 1.25) * 100) / 100;
  const sizing = sizeSystem(draftToSizingRequest({ ...defaultDraft(), dailyLoadKwh: Math.round(kw * 4.3), peakLoadKw, essentialLoadKw, backupHours }), catalog);
  const inverter = sizing.inverter.product;
  return reconcileEquipment({
    ...defaultQuickInputs(catalog, questions.tariffMajor),
    targetKw: kw, peakLoadKw, dailyLoadKwh: Math.round(kw * 4.3), essentialLoadKw, backupHours,
    brand: inverter.brand, inverterClass: inverterClassOf(inverter), inverterId: inverter.id, inverterUnits: sizing.inverter.units,
    batteryId: sizing.battery.product?.id ?? null,
  }, catalog);
}

/** Reads the three answers from a URL query, or null when they are missing or out of range. */
export function questionsFromQuery(query: { kw?: string; backup?: string; tariff?: string }): QuickQuestions | null {
  const kw = Number(query.kw), backupHours = Number(query.backup ?? 0), tariffMajor = Number(query.tariff ?? 0);
  if (!Number.isFinite(kw) || kw < 1 || kw > 1000) return null;
  if (!Number.isFinite(backupHours) || backupHours < 0 || backupHours > 48) return null;
  if (!Number.isFinite(tariffMajor) || tariffMajor < 0 || tariffMajor > 1000) return null;
  return { kw, backupHours, tariffMajor };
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

export type QuickResult = { draft: PlanDraft; sizing: BuildableSystem; savings: QuickSavings | null } | { error: string };

/** Sizes the inputs and, when a tariff is known, adds the quick savings case. */
export function runQuickSizing(inputs: QuickInputs, catalog: SizingCatalog, base: PlanDraft = defaultDraft()): QuickResult {
  try {
    const draft = quickDraft(inputs, catalog, base);
    const sizing = sizeSystem(draftToSizingRequest(draft), catalog);
    const savings = inputs.tariffMajor > 0 ? quickSavings({
      pvKwp: sizing.pv.actualKwp, capex: sizing.cost.total, storageCost: storageCost(sizing),
      replacementYear: sizing.batteryPerformance?.replacementYear ?? null, yieldKwhPerKwpDay: inputs.yieldKwhPerKwpDay,
      selfUseFrac: inputs.selfUsePct / 100, tariffMajor: inputs.tariffMajor, escalationFrac: inputs.escalationPct / 100,
    }) : null;
    return { draft, sizing, savings };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "This combination cannot be sized." };
  }
}

/** Storage equipment and its rack, fuse, connector and cable lines, as the workbook's storage subtotal. */
export function storageCost(sizing: BuildableSystem): number {
  const storageIds = new Set(["battery-rack", "battery-fuse", "battery-connector"]);
  return sizing.bom.lineItems
    .filter(item => (sizing.battery.product && item.itemId.startsWith(sizing.battery.product.id)) || storageIds.has(item.itemId) || item.itemId.startsWith("battery-cable-"))
    .reduce((sum, item) => sum + item.total, 0);
}

export interface QuotationGroupItem {
  id: string;
  name: string;
  detail: string;
  amount: number;
}

/** Summarizes the itemized BOM and cost components into about 6 grouped quotation lines. */
export function groupQuotation(sizing: BuildableSystem): QuotationGroupItem[] {
  const { bom, pv, inverter, battery, cost } = sizing;

  const panelItem = bom.lineItems.find(i => i.itemId === pv.panel.id);
  const panelCost = panelItem?.total ?? pv.panelCount * pv.panel.price;
  const panelDetail = `${pv.panelCount} × ${pv.panel.brand} ${pv.panel.watts} W`;

  const inverterItem = bom.lineItems.find(i => i.itemId === inverter.product.id);
  const inverterCost = inverterItem?.total ?? inverter.units * inverter.product.price;
  const inverterDetail = `${inverter.units} × ${inverter.product.brand} ${inverter.product.model}`;

  const batteryItems = bom.lineItems.filter(
    i => (battery.product && i.itemId.startsWith(battery.product.id)) || i.itemId === "battery-rack"
  );
  const batteryCost = batteryItems.reduce((sum, i) => sum + i.total, 0);
  const batteryDetail = battery.product
    ? `${battery.modules} module${battery.modules === 1 ? "" : "s"}, ${battery.product.brand}`
    : "None (grid-tied)";

  const mountingCablingItems = bom.lineItems.filter(
    i => i.category === "cable" || i.itemId === "mounting" || i.itemId === "mc4" || i.itemId === "containment"
  );
  const mountingCablingCost = mountingCablingItems.reduce((sum, i) => sum + i.total, 0);

  const accountedIds = new Set([
    pv.panel.id,
    inverter.product.id,
    ...batteryItems.map(i => i.itemId),
    ...mountingCablingItems.map(i => i.itemId),
    "installation",
  ]);
  const protectionItems = bom.lineItems.filter(i => !accountedIds.has(i.itemId));
  const protectionCost = protectionItems.reduce((sum, i) => sum + i.total, 0);

  return [
    { id: "panels", name: "Solar panels", detail: panelDetail, amount: panelCost },
    { id: "inverter", name: "Inverter", detail: inverterDetail, amount: inverterCost },
    { id: "battery", name: "Battery storage", detail: batteryDetail, amount: batteryCost },
    { id: "mounting", name: "Mounting and cabling", detail: "Racking structure, DC/AC cabling and connectors", amount: mountingCablingCost },
    { id: "protection", name: "Protection and switchgear", detail: "Surge arresters, isolators, fuses and switchgear", amount: protectionCost },
    { id: "installation", name: "Installation and labour", detail: "Mechanical, electrical and testing", amount: cost.installation },
    { id: "vat", name: "VAT (16%)", detail: "Statutory tax", amount: cost.vat },
  ];
}
