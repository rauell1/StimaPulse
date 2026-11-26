import "server-only";

import { tool } from "ai";
import { z } from "zod";
import { DEFAULT_SIZING_REQUEST, sizeSystem, type SizingRequest } from "@/domain/sizing";
import type { SizingCatalog } from "@/domain/sizing/catalog";
import { loadSizingCatalog } from "@/features/workspace/sizing-catalog-source";
import { engineeringSearchInputSchema, searchEngineeringKnowledge } from "@/lib/ai/rag/retriever";

/** Domain validation error surfaced directly to the assistant UI when inputs are missing or unsupported. */
export class SizingToolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SizingToolError";
  }
}

const NAIROBI_DEFAULT_PSH = 5.2;

export const solarBessInputSchema = z.object({
  dailyLoadKwh: z.number().positive().max(1_000_000),
  peakLoadKw: z.number().positive().max(100_000),
  essentialLoadKw: z.number().nonnegative().max(100_000),
  autonomyHours: z.number().nonnegative().max(240),
  systemVoltageV: z.number().positive().max(1_500),
  location: z.string().trim().min(1).max(120),
  locationPeakSunHours: z.number().positive().max(12).optional(),
  marketCode: z.string().trim().regex(/^[A-Z]{2}$/).default("KE"),
  preferredInverterBrand: z.string().trim().min(1).max(80).optional(),
  preferredBatteryBrand: z.string().trim().min(1).max(80).optional(),
  batteryDod: z.number().gt(0).lte(1).default(0.8),
}).strict();

export type SolarBessInput = z.infer<typeof solarBessInputSchema>;

export const cableSizingInputSchema = z.object({
  currentAmps: z.number().positive().max(5_000),
  lengthMeters: z.number().positive().max(5_000),
  voltageV: z.number().positive().max(1_500),
  systemType: z.enum(["dc", "ac-1p", "ac-3p"]).default("ac-1p"),
  installationMethod: z.enum(["conduit", "buried", "tray"]).default("conduit"),
  ambientTempC: z.number().min(10).max(60).default(30),
  groupedCircuits: z.number().int().min(1).max(12).default(1),
  maxVoltageDropPct: z.number().positive().max(10).optional(),
}).strict();

export type CableSizingInput = z.infer<typeof cableSizingInputSchema>;

const catalogPricingInputSchema = z.object({
  category: z.enum(["inverter", "battery", "panel", "protection"]),
  minCapacity: z.number().nonnegative().max(1_000_000).default(0),
  preferredBrand: z.string().trim().min(1).max(80).optional(),
  marketCode: z.string().trim().regex(/^[A-Z]{2}$/).default("KE"),
}).strict();

// Indicative IEC 60364-5-52 copper XLPE 90C reference ampacities (A) at 30C air / 20C ground.
// Used for preliminary deterministic sizing; licensed-engineer verification is always required.
const IEC_COPPER_AMPACITY: readonly {
  mm2: number;
  conduit: number;
  buried: number;
  tray: number;
}[] = [
  { mm2: 2.5, conduit: 24, buried: 29, tray: 31 },
  { mm2: 4, conduit: 32, buried: 38, tray: 41 },
  { mm2: 6, conduit: 41, buried: 48, tray: 53 },
  { mm2: 10, conduit: 57, buried: 65, tray: 73 },
  { mm2: 16, conduit: 76, buried: 85, tray: 98 },
  { mm2: 25, conduit: 101, buried: 110, tray: 129 },
  { mm2: 35, conduit: 125, buried: 134, tray: 158 },
  { mm2: 50, conduit: 151, buried: 159, tray: 192 },
  { mm2: 70, conduit: 192, buried: 198, tray: 244 },
  { mm2: 95, conduit: 232, buried: 237, tray: 296 },
  { mm2: 120, conduit: 269, buried: 271, tray: 342 },
  { mm2: 150, conduit: 309, buried: 308, tray: 393 },
  { mm2: 185, conduit: 353, buried: 348, tray: 448 },
  { mm2: 240, conduit: 415, buried: 405, tray: 527 },
];

function ambientFactor(ambientTempC: number, method: "conduit" | "buried" | "tray"): number {
  // XLPE 90C thermal correction factor Ca relative to reference temp (20C buried, 30C air).
  const refTemp = method === "buried" ? 20 : 30;
  const maxConductorTemp = 90;
  if (ambientTempC >= maxConductorTemp) return 0.1;
  const factor = Math.sqrt((maxConductorTemp - ambientTempC) / (maxConductorTemp - refTemp));
  return Math.round(Math.min(1.15, Math.max(0.5, factor)) * 100) / 100;
}

function groupingFactor(circuits: number): number {
  const table: Record<number, number> = {
    1: 1.0, 2: 0.8, 3: 0.7, 4: 0.65, 5: 0.6, 6: 0.57,
    7: 0.54, 8: 0.52, 9: 0.5, 10: 0.48, 11: 0.46, 12: 0.45,
  };
  return table[circuits] ?? 0.45;
}

/**
 * Pure O(1) deterministic IEC 60364-5-52 preliminary copper cable sizer (< 0.5ms CPU).
 * Applies thermal derating (Ca), grouping derating (Cg), and voltage drop check.
 */
export function calculateCableSizingIEC(input: CableSizingInput) {
  const maxDropPct = input.maxVoltageDropPct ?? (input.systemType === "dc" ? 1.5 : 3.0);
  const ca = ambientFactor(input.ambientTempC, input.installationMethod);
  const cg = groupingFactor(input.groupedCircuits);
  const combinedDerating = Math.round(ca * cg * 1000) / 1000;
  const requiredNominalAmpacity = input.currentAmps / combinedDerating;

  // Copper resistivity at operating temp (~70C): 0.0225 Ohm*mm2/m.
  // Phase multiplier b: 2 for DC / 1-phase AC, sqrt(3) for balanced 3-phase AC.
  const rho = 0.0225;
  const phaseFactor = input.systemType === "ac-3p" ? Math.SQRT2 * Math.sqrt(1.5) : 2;
  const minMm2ByVdrop = (phaseFactor * rho * input.lengthMeters * input.currentAmps) / ((maxDropPct / 100) * input.voltageV);

  const selected = IEC_COPPER_AMPACITY.find(
    (entry) => entry[input.installationMethod] >= requiredNominalAmpacity && entry.mm2 >= minMm2ByVdrop,
  );
  if (!selected) {
    throw new SizingToolError(
      `Load (${input.currentAmps} A over ${input.lengthMeters} m) exceeds single-core 240 mm2 copper limit; split into parallel runs and verify with a licensed engineer.`,
    );
  }

  const deratedAmpacityA = Math.round(selected[input.installationMethod] * combinedDerating * 10) / 10;
  const voltageDropV = (phaseFactor * rho * input.lengthMeters * input.currentAmps) / selected.mm2;
  const voltageDropPct = Math.round((voltageDropV / input.voltageV) * 10000) / 100;
  const governingCriterion = minMm2ByVdrop > selected.mm2 * 0.8 && voltageDropPct > maxDropPct * 0.7
    ? "voltage-drop"
    : "ampacity";

  return {
    recommendedCrossSectionMm2: selected.mm2,
    conductorMaterial: "Copper (XLPE 90C)",
    systemType: input.systemType,
    installationMethod: input.installationMethod,
    deratedAmpacityA,
    voltageDropV: Math.round(voltageDropV * 100) / 100,
    voltageDropPct,
    maxAllowedVoltageDropPct: maxDropPct,
    correctionFactors: { ambientCa: ca, groupingCg: cg, combined: combinedDerating },
    governingCriterion,
    disclaimer: "Preliminary copper XLPE sizing reference based on IEC 60364-5-52 principles; final cable schedule and short-circuit protection require sign-off by a licensed electrical engineer.",
  };
}

function priceItemMatchesBrand(item: { brand: string }, preferredBrand?: string) {
  return !preferredBrand || item.brand.toLowerCase() === preferredBrand.toLowerCase();
}

function resolvePeakSunHours(input: SolarBessInput): number {
  if (input.locationPeakSunHours !== undefined) return input.locationPeakSunHours;
  if (/\bnairobi\b/i.test(input.location)) return NAIROBI_DEFAULT_PSH;
  throw new SizingToolError(
    `A site-specific solar yield (locationPeakSunHours in kWh/kWp/day) is required for ${input.location}. The 5.2 kWh/kWp/day default applies only to Nairobi.`,
  );
}

export function calculateSolarBess(input: SolarBessInput, catalog: SizingCatalog) {
  const peakSunHours = resolvePeakSunHours(input);
  const expectedClass = input.systemVoltageV <= 100 ? "LV" : "HV";
  const matchingBatteries = catalog.batteries.filter(
    (battery) =>
      battery.batteryClass === expectedClass &&
      priceItemMatchesBrand(battery, input.preferredBatteryBrand),
  );
  if (matchingBatteries.length === 0) {
    throw new SizingToolError(
      `No ${expectedClass === "LV" ? "low-voltage" : "high-voltage"} battery${input.preferredBatteryBrand ? ` from ${input.preferredBatteryBrand}` : ""} is available in the active catalog.`,
    );
  }

  const compatibleCatalog: SizingCatalog = {
    ...catalog,
    inverters: catalog.inverters.filter((inverter) => inverter.batteryClass === expectedClass),
    batteries: matchingBatteries,
  };
  const request: SizingRequest = {
    ...DEFAULT_SIZING_REQUEST,
    dailyLoadKwh: input.dailyLoadKwh,
    peakLoadKw: input.peakLoadKw,
    essentialLoadKw: input.essentialLoadKw,
    backupHours: input.autonomyHours,
    architecture: "hybrid",
    preferredBrand: input.preferredInverterBrand ?? "auto",
    ...(input.preferredBatteryBrand ? { selectedBatteryId: matchingBatteries[0].id } : {}),
    specificYieldKwhPerKwpDay: peakSunHours,
    designSpecificYieldKwhPerKwpDay: peakSunHours,
    batteryDodFrac: input.batteryDod,
    gridAvailable: true,
    exportAllowed: false,
  };
  const sized = sizeSystem(request, compatibleCatalog);

  return {
    location: input.location,
    catalog: { version: sized.catalogVersion, source: sized.catalogSource },
    currency: sized.currency,
    architecture: sized.architecture,
    pv: { capacityKwp: sized.pv.actualKwp, panelCount: sized.pv.panelCount },
    inverter: {
      brand: sized.inverter.product.brand,
      model: sized.inverter.product.model,
      units: sized.inverter.units,
      acCapacityKw: sized.inverter.acKw,
    },
    battery: {
      brand: sized.battery.product?.brand ?? null,
      model: sized.battery.product?.model ?? null,
      modules: sized.battery.modules,
      nameplateKwh: sized.battery.nameplateKwh,
      usableKwh: sized.battery.usableKwh,
      designUsableKwh: sized.battery.designUsableKwh,
      backupHoursAtEndOfLife: sized.battery.backupHoursAtEndOfLife,
    },
    estimatedCost: sized.cost,
    bom: sized.bom.lineItems.map((item) => ({
      category: item.category,
      item: item.description,
      specification: item.specification,
      quantity: item.quantity,
      unit: item.unit,
      unitPrice: item.unitPrice,
      total: item.total,
      confidence: item.confidence,
      source: item.source,
    })),
    warnings: sized.warnings,
    assumptions: [
      `Solar yield: ${peakSunHours} kWh/kWp/day for ${input.location}; confirm against a site-specific source.`,
      `Battery depth of discharge: ${Math.round(input.batteryDod * 100)}%; end-of-life capacity uses the sizing engine's ${Math.round(DEFAULT_SIZING_REQUEST.batteryEndOfLifeFrac * 100)}% assumption.`,
      `PV/DC-AC ratio, panel wattage, cable route lengths, and installation conditions use the StimaPulse sizing-engine defaults.`,
      "Catalog prices are estimates or indicative values, not stock confirmation or a supplier quotation.",
      "Cable results use the catalog's reference method and are not an IEC 60364 compliance certification.",
    ],
  };
}

export function createSizingTools(organizationId: string) {
  return {
    searchEngineeringStandards: tool({
      description: "Search organization-owned, malware-checked and AI-attested indexed engineering sources. Cite the returned source title and page numbers; an empty result means no source is available.",
      inputSchema: engineeringSearchInputSchema,
      execute: async (input) => ({
        results: await searchEngineeringKnowledge(organizationId, input),
      }),
    }),
    calculateSolarBessSystem: tool({
      description: "Run the deterministic StimaPulse hybrid solar and battery sizing engine. Use explicit load and location inputs; disclose all returned assumptions and warnings.",
      inputSchema: solarBessInputSchema,
      execute: async (input) => calculateSolarBess(input, await loadSizingCatalog(organizationId, input.marketCode)),
    }),
    calculateCableSizingIEC: tool({
      description: "Calculate preliminary copper XLPE cable cross-section (mm2), derated ampacity, and voltage drop using IEC 60364-5-52 thermal (Ca) and grouping (Cg) factors.",
      inputSchema: cableSizingInputSchema,
      execute: async (input) => calculateCableSizingIEC(input),
    }),
    queryCatalogPricing: tool({
      description: "Search the active organization sizing catalog. These are catalog figures only, not current stock or live supplier quotes.",
      inputSchema: catalogPricingInputSchema,
      execute: async ({ category, minCapacity, preferredBrand, marketCode }) => {
        const catalog = await loadSizingCatalog(organizationId, marketCode);
        const brandMatches = (item: { brand: string }) => priceItemMatchesBrand(item, preferredBrand);
        const items = category === "inverter"
          ? catalog.inverters.filter((item) => item.ratedAcKw >= minCapacity && brandMatches(item)).map((item) => ({ brand: item.brand, model: item.model, capacity: item.ratedAcKw, unit: "kW AC", price: item.price, confidence: item.confidence }))
          : category === "battery"
            ? catalog.batteries.filter((item) => item.moduleKwh >= minCapacity && brandMatches(item)).map((item) => ({ brand: item.brand, model: item.model, capacity: item.moduleKwh, unit: "kWh/module", price: item.price, confidence: item.confidence }))
            : category === "panel"
              ? catalog.panels.filter((item) => item.watts >= minCapacity && brandMatches(item)).map((item) => ({ brand: item.brand, model: item.model, capacity: item.watts, unit: "W", price: item.price, confidence: item.confidence }))
              : [
                { item: "DC combiner", price: catalog.costBook.dcCombinerPerInverter },
                { item: "DC surge protection", price: catalog.costBook.dcSpdPerInverter },
                { item: "AC distribution board", price: catalog.costBook.acDistributionBoard },
                { item: "MCCB", price: catalog.costBook.mccbPerInverter },
                { item: "AC surge protection", price: catalog.costBook.acSpd },
              ].map((item) => ({ ...item, currency: catalog.costBook.currency, source: catalog.costBook.source, confidence: "indicative" as const }));
        return {
          currency: catalog.costBook.currency,
          source: catalog.source,
          pricesAreLiveQuotes: false,
          items: items.slice(0, 10),
        };
      },
    }),
  };
}
