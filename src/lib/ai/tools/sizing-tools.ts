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

const catalogPricingInputSchema = z.object({
  category: z.enum(["inverter", "battery", "panel", "protection"]),
  minCapacity: z.number().nonnegative().max(1_000_000).default(0),
  preferredBrand: z.string().trim().min(1).max(80).optional(),
  marketCode: z.string().trim().regex(/^[A-Z]{2}$/).default("KE"),
}).strict();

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
    // Only pin a specific battery ID when the user explicitly requested a brand;
    // otherwise let the deterministic sizing engine select the best-fit battery/rack.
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
