/**
 * Sizing component catalog - TYPES and the canonical SEED data.
 *
 * The engine (index.ts) never imports the arrays below directly; it takes a
 * `SizingCatalog` as a parameter so component data and the regional cost
 * book arrive as data (from the database in production; from
 * `DEFAULT_SIZING_CATALOG` in tests). Money fields carry no currency in
 * their name - the `CostBook.currency` says what they are denominated in,
 * so the engine holds no currency constant.
 */

export type Phase = "1P" | "3P";
export type Architecture = "hybrid" | "grid-tied" | "off-grid";
export type BatteryClass = "LV" | "HV" | "none";
export type DataConfidence = "confirmed" | "indicative" | "estimated";
export type CatalogLifecycleStatus =
  | "active"
  | "quote-required"
  | "discontinued";

export interface CatalogItemGovernance {
  lifecycleStatus: CatalogLifecycleStatus;
  /** A public manufacturer or distributor reference, when one exists. */
  referenceUrl: string | null;
  /** Catalog item that supersedes this item, when known. */
  replacedById: string | null;
}

export interface CatalogGovernance {
  reviewStatus: "draft" | "reviewed" | "superseded";
  effectiveFrom: string;
  reviewedAt: string | null;
  sourceTitle: string;
  sourceUrl: string | null;
  sourceRevision: string;
  notes: string | null;
}

export interface PanelProduct {
  id: string;
  brand: string;
  model: string;
  watts: number;
  vmpV: number;
  vocV: number;
  iscA: number;
  gammaFracPerC: number;
  /** Unit price, in the catalog cost book's currency. */
  price: number;
  confidence: DataConfidence;
  governance?: CatalogItemGovernance;
}

export interface InverterProduct {
  id: string;
  brand: "Deye" | "Solis" | "Jinko";
  model: string;
  architecture: Architecture;
  phase: Phase;
  batteryClass: BatteryClass;
  ratedAcKw: number;
  maxPvKwp: number;
  mpptCount: number;
  maxBatteryCurrentA: number;
  batteryVoltageMinV: number | null;
  batteryVoltageMaxV: number | null;
  maxParallelUnits: number;
  efficiencyFrac: number;
  price: number;
  confidence: DataConfidence;
  governance?: CatalogItemGovernance;
}

export interface BatteryProduct {
  id: string;
  brand: string;
  model: string;
  batteryClass: Exclude<BatteryClass, "none">;
  moduleKwh: number;
  moduleVoltageV: number;
  minModulesPerBank: number;
  maxModulesPerBank: number;
  maxBanks: number;
  maxContinuousC: number;
  price: number;
  /** Battery-disconnect / management unit price per bank. */
  bduPrice: number;
  confidence: DataConfidence;
  governance?: CatalogItemGovernance;
}

export interface CableReference {
  sizeMm2: number;
  ampacityA: number;
  /** Loop-inclusive mV per amp per metre of run (BS 7671 single-phase). */
  millivoltsPerAmpMeter: number;
  dcPricePerMeter: number;
  acPricePerMeter: number;
}

/**
 * Balance-of-system rates and taxes for one market, in `currency`. This is
 * the regional cost data the engine must never hardcode.
 */
export interface CostBook {
  currency: string;
  region: string;
  source: string;
  mountingPerKwp: number;
  mc4PerKwp: number;
  dcCombinerPerInverter: number;
  dcSpdPerInverter: number;
  acDistributionBoard: number;
  mccbPerInverter: number;
  acSpd: number;
  earthing: number;
  containment: number;
  batteryRackPerBank: number;
  transport: number;
  installationFrac: number;
  vatFrac: number;
}

export interface SizingCatalog {
  version: string;
  source: string;
  governance: CatalogGovernance;
  panels: PanelProduct[];
  inverters: InverterProduct[];
  batteries: BatteryProduct[];
  cables: CableReference[];
  costBook: CostBook;
}

export const CATALOG_VERSION = "sizing-catalog-2026-08-21";
export const CATALOG_SOURCE = "solar_sizing_calculator_Final.xlsx";

export const SEED_PANELS: PanelProduct[] = [
  { id: "jinko-450", brand: "Jinko", model: "450W Mono PERC", watts: 450, vmpV: 33.21, vocV: 39.07, iscA: 14, gammaFracPerC: -0.0035, price: 9200, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: "https://www.jinkosolar.com/en/site/product/detail/1755", replacedById: "jinko-580" } },
  { id: "jinko-580", brand: "Jinko", model: "580W N-Type TOPCon", watts: 580, vmpV: 42.59, vocV: 50.11, iscA: 14.37, gammaFracPerC: -0.0029, price: 10500, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: "https://www.jinkosolar.com/en/site/product/detail/1834", replacedById: null } },
  { id: "jinko-615", brand: "Jinko", model: "615W Bifacial TOPCon", watts: 615, vmpV: 45.79, vocV: 53.87, iscA: 14.14, gammaFracPerC: -0.0029, price: 14391, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: "https://www.jinkosolar.com/en/site/product/detail/1884", replacedById: null } },
  { id: "jinko-620", brand: "Jinko", model: "620W Bifacial TOPCon", watts: 620, vmpV: 45.79, vocV: 53.87, iscA: 14.25, gammaFracPerC: -0.0029, price: 11900, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: "https://www.jinkosolar.com/en/site/product/detail/1884", replacedById: null } },
  { id: "jinko-625", brand: "Jinko", model: "625W Bifacial TOPCon", watts: 625, vmpV: 45.79, vocV: 53.87, iscA: 14.37, gammaFracPerC: -0.0029, price: 14625, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: "https://www.jinkosolar.com/en/site/product/detail/1884", replacedById: null } },
];

export const SEED_INVERTERS: InverterProduct[] = [
  { id: "deye-lv-5-1p", brand: "Deye", model: "SUN-5K-SG04LP1-EU", architecture: "hybrid", phase: "1P", batteryClass: "LV", ratedAcKw: 5, maxPvKwp: 6.5, mpptCount: 2, maxBatteryCurrentA: 120, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.97, price: 110000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: "https://www.deyeinverter.com/product/hybrid-inverter-1phase/sun-3-6k-sg04lp1-eu.html", replacedById: null } },
  { id: "deye-lv-8-1p", brand: "Deye", model: "SUN-8K-SG01LP1-EU", architecture: "hybrid", phase: "1P", batteryClass: "LV", ratedAcKw: 8, maxPvKwp: 12, mpptCount: 2, maxBatteryCurrentA: 185, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.97, price: 162900, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: "https://www.deyeinverter.com/product/hybrid-inverter-1phase/sun-5-8k-sg01lp1-eu.html", replacedById: null } },
  { id: "deye-lv-12-1p", brand: "Deye", model: "SUN-12K-SG01LP1-EU", architecture: "hybrid", phase: "1P", batteryClass: "LV", ratedAcKw: 12, maxPvKwp: 18, mpptCount: 3, maxBatteryCurrentA: 240, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.97, price: 235000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: "https://www.deyeinverter.com/product/hybrid-inverter-1phase/sun-10-12k-sg01lp1-eu.html", replacedById: null } },
  { id: "deye-lv-8-3p", brand: "Deye", model: "SUN-8K-SG04LP3-EU", architecture: "hybrid", phase: "3P", batteryClass: "LV", ratedAcKw: 8, maxPvKwp: 10.4, mpptCount: 2, maxBatteryCurrentA: 160, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.97, price: 185000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: "https://www.deyeinverter.com/product/hybrid-inverter-3phase/sun-5-12k-sg04lp3-eu.html", replacedById: null } },
  { id: "deye-lv-10-3p", brand: "Deye", model: "SUN-10K-SG04LP3-EU", architecture: "hybrid", phase: "3P", batteryClass: "LV", ratedAcKw: 10, maxPvKwp: 13, mpptCount: 2, maxBatteryCurrentA: 200, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.97, price: 210000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: "https://www.deyeinverter.com/product/hybrid-inverter-3phase/sun-5-12k-sg04lp3-eu.html", replacedById: null } },
  { id: "deye-lv-12-3p", brand: "Deye", model: "SUN-12K-SG04LP3-EU", architecture: "hybrid", phase: "3P", batteryClass: "LV", ratedAcKw: 12, maxPvKwp: 15.6, mpptCount: 2, maxBatteryCurrentA: 240, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.97, price: 240000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: "https://www.deyeinverter.com/product/hybrid-inverter-3phase/sun-5-12k-sg04lp3-eu.html", replacedById: null } },
  { id: "deye-hv-10", brand: "Deye", model: "SUN-10K-SG01HP3-EU-AM2", architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 10, maxPvKwp: 15, mpptCount: 2, maxBatteryCurrentA: 37, batteryVoltageMinV: 160, batteryVoltageMaxV: 700, maxParallelUnits: 10, efficiencyFrac: 0.98, price: 265000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: "https://www.deyeinverter.com/product/hybrid-inverter-3phase/sun-10-12k-sg01hp3-eu.html", replacedById: null } },
  { id: "deye-hv-15", brand: "Deye", model: "SUN-15K-SG01HP3-EU-AM2", architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 15, maxPvKwp: 19.5, mpptCount: 2, maxBatteryCurrentA: 37, batteryVoltageMinV: 160, batteryVoltageMaxV: 700, maxParallelUnits: 10, efficiencyFrac: 0.98, price: 345000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: "https://www.deyeinverter.com/product/hybrid-inverter-3phase/sun-15-20k-sg01hp3-eu.html", replacedById: null } },
  { id: "deye-hv-20", brand: "Deye", model: "SUN-20K-SG01HP3-EU-AM2", architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 20, maxPvKwp: 30, mpptCount: 2, maxBatteryCurrentA: 50, batteryVoltageMinV: 160, batteryVoltageMaxV: 700, maxParallelUnits: 10, efficiencyFrac: 0.98, price: 410000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: "https://www.deyeinverter.com/product/hybrid-inverter-3phase/sun-15-20k-sg01hp3-eu.html", replacedById: null } },
  { id: "deye-hv-25", brand: "Deye", model: "SUN-25K-SG01HP3-EU-AM2", architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 25, maxPvKwp: 37.5, mpptCount: 2, maxBatteryCurrentA: 50, batteryVoltageMinV: 160, batteryVoltageMaxV: 700, maxParallelUnits: 10, efficiencyFrac: 0.98, price: 480000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: "https://www.deyeinverter.com/product/hybrid-inverter-3phase/sun-25-30k-sg01hp3-eu.html", replacedById: null } },
  { id: "deye-hv-30", brand: "Deye", model: "SUN-30K-SG01HP3-EU-BM3", architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 30, maxPvKwp: 45, mpptCount: 2, maxBatteryCurrentA: 75, batteryVoltageMinV: 160, batteryVoltageMaxV: 800, maxParallelUnits: 10, efficiencyFrac: 0.98, price: 560000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: "https://www.deyeinverter.com/product/hybrid-inverter-3phase/sun-25-30k-sg01hp3-eu.html", replacedById: null } },
  { id: "deye-hv-40", brand: "Deye", model: "SUN-40K-SG01HP3-EU-BM4", architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 40, maxPvKwp: 60, mpptCount: 2, maxBatteryCurrentA: 100, batteryVoltageMinV: 160, batteryVoltageMaxV: 800, maxParallelUnits: 10, efficiencyFrac: 0.98, price: 700000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: "https://www.deyeinverter.com/product/hybrid-inverter-3phase/sun-40-50k-sg01hp3-eu.html", replacedById: null } },
  { id: "deye-hv-50", brand: "Deye", model: "SUN-50K-SG01HP3-EU-BM4", architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 50, maxPvKwp: 75, mpptCount: 2, maxBatteryCurrentA: 100, batteryVoltageMinV: 160, batteryVoltageMaxV: 800, maxParallelUnits: 10, efficiencyFrac: 0.98, price: 850000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: "https://www.deyeinverter.com/product/hybrid-inverter-3phase/sun-40-50k-sg01hp3-eu.html", replacedById: null } },
  { id: "solis-grid-5", brand: "Solis", model: "S5-GR3P5K", architecture: "grid-tied", phase: "3P", batteryClass: "none", ratedAcKw: 5, maxPvKwp: 6.5, mpptCount: 2, maxBatteryCurrentA: 0, batteryVoltageMinV: null, batteryVoltageMaxV: null, maxParallelUnits: 20, efficiencyFrac: 0.98, price: 60000, confidence: "estimated", governance: { lifecycleStatus: "quote-required", referenceUrl: "https://www.soliscloud.com/#/product/series", replacedById: null } },
  { id: "solis-grid-10", brand: "Solis", model: "S5-GR3P10K", architecture: "grid-tied", phase: "3P", batteryClass: "none", ratedAcKw: 10, maxPvKwp: 13, mpptCount: 2, maxBatteryCurrentA: 0, batteryVoltageMinV: null, batteryVoltageMaxV: null, maxParallelUnits: 20, efficiencyFrac: 0.98, price: 120000, confidence: "estimated", governance: { lifecycleStatus: "quote-required", referenceUrl: "https://www.soliscloud.com/#/product/series", replacedById: null } },
  { id: "solis-grid-25", brand: "Solis", model: "S6-GC25K-US", architecture: "grid-tied", phase: "3P", batteryClass: "none", ratedAcKw: 25, maxPvKwp: 37.5, mpptCount: 3, maxBatteryCurrentA: 0, batteryVoltageMinV: null, batteryVoltageMaxV: null, maxParallelUnits: 20, efficiencyFrac: 0.98, price: 260000, confidence: "estimated", governance: { lifecycleStatus: "quote-required", referenceUrl: "https://www.soliscloud.com/#/product/series", replacedById: null } },
  { id: "solis-grid-50", brand: "Solis", model: "S6-GC50K-US", architecture: "grid-tied", phase: "3P", batteryClass: "none", ratedAcKw: 50, maxPvKwp: 75, mpptCount: 4, maxBatteryCurrentA: 0, batteryVoltageMinV: null, batteryVoltageMaxV: null, maxParallelUnits: 20, efficiencyFrac: 0.98, price: 519000, confidence: "estimated", governance: { lifecycleStatus: "quote-required", referenceUrl: "https://www.soliscloud.com/#/product/series", replacedById: null } },
  { id: "solis-offgrid-5", brand: "Solis", model: "S6-EO1P5K-48", architecture: "off-grid", phase: "1P", batteryClass: "LV", ratedAcKw: 5, maxPvKwp: 6, mpptCount: 2, maxBatteryCurrentA: 104, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.95, price: 60000, confidence: "indicative", governance: { lifecycleStatus: "quote-required", referenceUrl: "https://www.soliscloud.com/#/product/series", replacedById: null } },
  { id: "solis-offgrid-6", brand: "Solis", model: "S6-EO1P6K-48", architecture: "off-grid", phase: "1P", batteryClass: "LV", ratedAcKw: 6, maxPvKwp: 7.2, mpptCount: 2, maxBatteryCurrentA: 125, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.95, price: 122000, confidence: "indicative", governance: { lifecycleStatus: "quote-required", referenceUrl: "https://www.soliscloud.com/#/product/series", replacedById: null } },
];

export const SEED_BATTERIES: BatteryProduct[] = [
  { id: "dyness-dl5", brand: "Dyness", model: "DL5.0C", batteryClass: "LV", moduleKwh: 5.12, moduleVoltageV: 51.2, minModulesPerBank: 1, maxModulesPerBank: 40, maxBanks: 1, maxContinuousC: 1, price: 115263.9, bduPrice: 0, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: "https://www.dyness-battery.com/products/", replacedById: null } },
  { id: "dyness-stack100", brand: "Dyness", model: "Stack100 S51100", batteryClass: "HV", moduleKwh: 5.12, moduleVoltageV: 51.2, minModulesPerBank: 3, maxModulesPerBank: 15, maxBanks: 12, maxContinuousC: 1, price: 132500, bduPrice: 95000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: "https://www.dyness-battery.com/products/", replacedById: null } },
  { id: "pylontech-us5000", brand: "Pylontech", model: "US5000B", batteryClass: "LV", moduleKwh: 4.8, moduleVoltageV: 48, minModulesPerBank: 1, maxModulesPerBank: 8, maxBanks: 4, maxContinuousC: 1, price: 112000, bduPrice: 0, confidence: "indicative", governance: { lifecycleStatus: "active", referenceUrl: "https://en.pylontech.com.cn/products/home-energy-storage/us5000/", replacedById: null } },
  { id: "pylontech-us3000c", brand: "Pylontech", model: "US3000C", batteryClass: "LV", moduleKwh: 3.55, moduleVoltageV: 48, minModulesPerBank: 1, maxModulesPerBank: 8, maxBanks: 4, maxContinuousC: 0.5, price: 82000, bduPrice: 0, confidence: "indicative", governance: { lifecycleStatus: "active", referenceUrl: "https://en.pylontech.com.cn/products/home-energy-storage/us3000c/", replacedById: "pylontech-us5000" } },
];

export const SEED_CABLES: CableReference[] = [
  [1.5, 19.5, 29, 58], [2.5, 27, 18, 88], [4, 36, 11, 95],
  [6, 46, 7.3, 140], [10, 63, 4.4, 268], [16, 85, 2.8, 391],
  [25, 112, 1.75, 754], [35, 138, 1.25, 1508], [50, 168, 0.93, 977],
  [70, 213, 0.63, 1281], [95, 258, 0.46, 1637], [120, 299, 0.37, 1975],
  [150, 344, 0.3, 2363], [185, 392, 0.24, 2797], [240, 461, 0.18, 3448],
  [300, 530, 0.15, 4125],
].map(([sizeMm2, ampacityA, millivoltsPerAmpMeter, dcPricePerMeter]) => ({
  sizeMm2,
  ampacityA,
  millivoltsPerAmpMeter,
  dcPricePerMeter,
  acPricePerMeter: dcPricePerMeter * 1.7,
}));

/**
 * Kenya balance-of-system cost book. Indicative rates from the sizing
 * workbook; VAT 16% and a 10% installation fraction are Kenya-specific.
 * Other markets get their own cost book (seeded per region).
 */
export const KENYA_COST_BOOK: CostBook = {
  currency: "KES",
  region: "KE",
  source: CATALOG_SOURCE,
  mountingPerKwp: 14000,
  mc4PerKwp: 250,
  dcCombinerPerInverter: 75000,
  dcSpdPerInverter: 18000,
  acDistributionBoard: 145000,
  mccbPerInverter: 75000,
  acSpd: 22000,
  earthing: 65000,
  containment: 60000,
  batteryRackPerBank: 45000,
  transport: 45000,
  installationFrac: 0.1,
  vatFrac: 0.16,
};

/** In-code fallback catalog (Kenya). The database is the source of truth. */
export const DEFAULT_SIZING_CATALOG: SizingCatalog = {
  version: CATALOG_VERSION,
  source: CATALOG_SOURCE,
  governance: {
    reviewStatus: "draft",
    effectiveFrom: "2026-07-17",
    reviewedAt: null,
    sourceTitle: CATALOG_SOURCE,
    sourceUrl: null,
    sourceRevision: CATALOG_VERSION,
    notes: "Internal workbook source. Supplier availability and pricing require confirmation before procurement.",
  },
  panels: SEED_PANELS.map((item) => ({
    ...item,
    governance: item.governance ?? {
      lifecycleStatus: item.confidence === "confirmed" ? "active" : "quote-required",
      referenceUrl: null,
      replacedById: null,
    },
  })),
  inverters: SEED_INVERTERS.map((item) => ({
    ...item,
    governance: item.governance ?? {
      lifecycleStatus: item.confidence === "confirmed" ? "active" : "quote-required",
      referenceUrl: null,
      replacedById: null,
    },
  })),
  batteries: SEED_BATTERIES.map((item) => ({
    ...item,
    governance: item.governance ?? {
      lifecycleStatus: item.confidence === "confirmed" ? "active" : "quote-required",
      referenceUrl: null,
      replacedById: null,
    },
  })),
  cables: SEED_CABLES,
  costBook: KENYA_COST_BOOK,
};
