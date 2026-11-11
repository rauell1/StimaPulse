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

export interface CatalogAuditEntry {
  at: string;
  actor: string;
  action: "upsert" | "delete";
  entity: "inverter" | "panel" | "battery" | "cost-book" | "ev-charger";
  entityId: string;
  summary: string;
}

export interface CatalogGovernance {
  reviewStatus: "draft" | "reviewed" | "superseded";
  effectiveFrom: string;
  reviewedAt: string | null;
  sourceTitle: string;
  sourceUrl: string | null;
  sourceRevision: string;
  notes: string | null;
  /** Set when an operator edited this row through the admin dashboard. */
  operatorEditedAt?: string | null;
  /** Newest-first trail of admin dashboard edits to this catalog row. */
  auditLog?: CatalogAuditEntry[];
}

export interface EquipmentProfileRevision {
  profileId: string;
  revision: number;
  effectiveFrom: string;
  recordedAt: string;
  specificationStatus: "user-supplied";
  datasheetUrl: string | null;
  datasheetAssetId?: string | null;
}

export interface PanelProduct {
  profile?: EquipmentProfileRevision;
  impA?: number;
  id: string;
  brand: string;
  model: string;
  watts: number;
  vmpV: number;
  vocV: number;
  iscA: number;
  gammaFracPerC: number;
  vocTemperatureCoeffFracPerC?: number;
  /** Unit price, in the catalog cost book's currency. */
  price: number;
  confidence: DataConfidence;
  governance?: CatalogItemGovernance;
}

export interface InverterProduct {
  profile?: EquipmentProfileRevision;
  maxMpptInputCurrentA?: number;
  maxMpptShortCircuitCurrentA?: number;
  maxChargeCurrentA?: number;
  supportedBmsProtocols?: string[];
  id: string;
  brand: string;
  model: string;
  architecture: Architecture;
  phase: Phase;
  batteryClass: BatteryClass;
  ratedAcKw: number;
  maxPvKwp: number;
  pvElectricalSpecs?: { mpptMinV: number; mpptMaxV: number; maxDcVoltageV: number; sourceUrl?: string };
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
  profile?: EquipmentProfileRevision;
  chemistry?: string;
  bmsProtocol?: string;
  usableFraction?: number;
  maxChargeCurrentA?: number;
  maxDischargeCurrentA?: number;
  roundTripEfficiencyFrac?: number;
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

export interface EvChargerProduct {
  id: string;
  brand: string;
  model: string;
  type: "AC" | "DC";
  ratedKw: number;
  ports: number;
  price: number;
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
  batteryFusePerBank: number;
  batteryConnectorPerBank: number;
  dcIsolatorPerInverter: number;
  monitoringDonglePerInverter: number;
  transport: number;
  permittingPerSystem: number;
  fireAndSafetyPerSystem: number;
  civilWorksPerSystem: number;
  generatorIntegrationPerSystem: number;
  commissioningPerSystem: number;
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
  evChargers: EvChargerProduct[];
  costBook: CostBook;
}

export const CATALOG_VERSION = "sizing-catalog-2026-08-23-r6";
export const CATALOG_SOURCE = "solar_sizing_calculator_Final.xlsx";

export const SEED_EV_CHARGERS: EvChargerProduct[] = [
  // Portable AC
  { id: "supa-ac-3.5-t1", brand: "SupaChaja", model: "SPAC3.5-T1 (Portable 3.5kW)", type: "AC", ratedKw: 3.5, ports: 1, price: 17500, confidence: "confirmed" },
  { id: "supa-ac-3.5-t2", brand: "SupaChaja", model: "SPAC3.5-T2 (Portable 3.5kW)", type: "AC", ratedKw: 3.5, ports: 1, price: 18500, confidence: "confirmed" },
  
  // Standalone DC Fast Chargers
  { id: "supa-dc-30-s", brand: "SupaChaja", model: "SGDC30-S (Standalone 30kW DC)", type: "DC", ratedKw: 30, ports: 1, price: 435000, confidence: "confirmed" },
  { id: "supa-dc-60-d-gbt", brand: "SupaChaja", model: "SGDC60-D (Standalone 60kW DC CCS2+GBT)", type: "DC", ratedKw: 60, ports: 2, price: 1350000, confidence: "confirmed" },
  { id: "supa-dc-60-d-chademo", brand: "SupaChaja", model: "SEDC60-D (Standalone 60kW DC CCS2+ChaDeMo)", type: "DC", ratedKw: 60, ports: 2, price: 825000, confidence: "confirmed" },
  { id: "supa-dc-120-d", brand: "SupaChaja", model: "SEDC120-D (Standalone 120kW DC)", type: "DC", ratedKw: 120, ports: 2, price: 1825000, confidence: "confirmed" },
  { id: "supa-dc-240-d", brand: "SupaChaja", model: "SEDC240-D (Standalone 240kW DC)", type: "DC", ratedKw: 240, ports: 2, price: 2550000, confidence: "confirmed" },
  
  // Advertising DC Fast Chargers
  { id: "supa-adv-dc-60-d", brand: "SupaChaja", model: "SADC60-D (Advertising 60kW DC)", type: "DC", ratedKw: 60, ports: 2, price: 2175000, confidence: "confirmed" },
  { id: "supa-adv-dc-120-d", brand: "SupaChaja", model: "SADC120-D (Advertising 120kW DC)", type: "DC", ratedKw: 120, ports: 2, price: 2550000, confidence: "confirmed" },
  
  // Liquid Cooled Ultra Fast Chargers
  { id: "supa-ldc-240-d", brand: "SupaChaja", model: "SLDC240-D (Liquid Cooled 240kW DC)", type: "DC", ratedKw: 240, ports: 2, price: 3650000, confidence: "confirmed" },
  { id: "supa-ldc-280-d", brand: "SupaChaja", model: "SLDC280-D (Liquid Cooled 360kW DC)", type: "DC", ratedKw: 360, ports: 2, price: 4050000, confidence: "confirmed" },
  { id: "supa-ldc-320-d", brand: "SupaChaja", model: "SLDC320-D (Liquid Cooled 320kW DC)", type: "DC", ratedKw: 320, ports: 2, price: 4300000, confidence: "confirmed" },
  { id: "supa-ldc-360-d", brand: "SupaChaja", model: "SLDC360-D (Liquid Cooled 360kW DC)", type: "DC", ratedKw: 360, ports: 2, price: 4550000, confidence: "confirmed" },

  // Standalone AC Chargers
  { id: "supa-ac-7-s", brand: "SupaChaja", model: "SBAC7-S (Standalone 7kW AC)", type: "AC", ratedKw: 7, ports: 1, price: 85000, confidence: "confirmed" },
  { id: "supa-ac-14-s", brand: "SupaChaja", model: "SBAC14-S (Standalone 14kW AC)", type: "AC", ratedKw: 14, ports: 1, price: 100000, confidence: "confirmed" },

  // Advertising AC Chargers
  { id: "supa-adv-ac-28-d-single", brand: "SupaChaja", model: "SAAC28-D (Advertising 28kW AC Single Screen)", type: "AC", ratedKw: 28, ports: 2, price: 750000, confidence: "confirmed" },
  { id: "supa-adv-ac-28-d-dual", brand: "SupaChaja", model: "SAAC28-D (Advertising 28kW AC Dual Screen)", type: "AC", ratedKw: 28, ports: 2, price: 1050000, confidence: "confirmed" },

  // AC Adaptors
  { id: "supa-adapt-t2-t1", brand: "SupaChaja", model: "SPACT2T1 (Type 2 to Type 1 AC)", type: "AC", ratedKw: 22, ports: 2, price: 8500, confidence: "confirmed" },
  { id: "supa-adapt-t2-gbt1", brand: "SupaChaja", model: "SPACT2GB1 (Type 2 to GBT 1-Phase AC)", type: "AC", ratedKw: 22, ports: 2, price: 11250, confidence: "confirmed" },
  { id: "supa-adapt-t2-gbt3", brand: "SupaChaja", model: "SPACT2GB3 (Type 2 to GBT 3-Phase AC)", type: "AC", ratedKw: 22, ports: 2, price: 11250, confidence: "confirmed" },
  { id: "supa-adapt-t2-tesla", brand: "SupaChaja", model: "SPACT2TS (Type 2 to Tesla AC)", type: "AC", ratedKw: 22, ports: 2, price: 11500, confidence: "confirmed" },
  
  // DC Adaptors
  { id: "supa-adapt-ccs2-ccs1", brand: "SupaChaja", model: "SPDC2C1 (CCS2 to CCS1 DC)", type: "DC", ratedKw: 250, ports: 2, price: 25500, confidence: "confirmed" },
  { id: "supa-adapt-ccs2-tesla", brand: "SupaChaja", model: "SPDC2TS (CCS2 to Tesla DC)", type: "DC", ratedKw: 250, ports: 2, price: 13250, confidence: "confirmed" },
  { id: "supa-adapt-ccs2-chademo", brand: "SupaChaja", model: "SPDC2CD (CCS2 to ChaDeMo DC)", type: "DC", ratedKw: 150, ports: 2, price: 145000, confidence: "confirmed" },
  { id: "supa-adapt-ccs2-gbt", brand: "SupaChaja", model: "SPDC2GB (CCS2 to GBT DC)", type: "DC", ratedKw: 250, ports: 2, price: 120000, confidence: "confirmed" },
];

export const SEED_PANELS: PanelProduct[] = [
  { id: "jinko-450", brand: "Jinko", model: "450W Mono PERC", watts: 450, vmpV: 33.21, vocV: 39.07, iscA: 14, gammaFracPerC: -0.0035, price: 9200, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: null, replacedById: "jinko-580" } },
  { id: "jinko-580", brand: "Jinko", model: "580W N-Type TOPCon", watts: 580, vmpV: 42.59, vocV: 50.11, iscA: 14.37, gammaFracPerC: -0.0029, price: 10500, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: null, replacedById: null } },
  { id: "jinko-615", brand: "Jinko", model: "615W Bifacial TOPCon", watts: 615, vmpV: 45.79, vocV: 53.87, iscA: 14.14, gammaFracPerC: -0.0029, price: 14391, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: null, replacedById: null } },
  { id: "jinko-620", brand: "Jinko", model: "620W Bifacial TOPCon", watts: 620, vmpV: 45.79, vocV: 53.87, iscA: 14.25, gammaFracPerC: -0.0029, price: 11900, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: null, replacedById: null } },
  { id: "jinko-625", brand: "Jinko", model: "625W Bifacial TOPCon", watts: 625, vmpV: 45.79, vocV: 53.87, iscA: 14.37, gammaFracPerC: -0.0029, price: 14625, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: null, replacedById: null } },
];

// ─── Deye LV Hybrid ────────────────────────────────────────────────────────
const DEYE_LV_REF = "https://www.deyeinverter.com/product/hybrid-inverter-1phase/";
const DEYE_LV_REF_3P = "https://www.deyeinverter.com/product/hybrid-inverter-3phase/";
const DEYE_HV_REF = "https://www.deyeinverter.com/product/hybrid-inverter-3phase/";

// ─── Solis refs ────────────────────────────────────────────────────────────
const SOLIS_REF = "https://www.soliscloud.com/#/product/series";

// ─── GoodWe refs ───────────────────────────────────────────────────────────
const GOODWE_HT_REF = "https://en.goodwe.com/commercial-inverter";

// ─── Huawei refs ───────────────────────────────────────────────────────────
const HUAWEI_HV_REF = "https://solar.huawei.com/commercial/inverters";

export const SEED_INVERTERS: InverterProduct[] = [

  // ── Deye LV Hybrid 1-Phase ─────────────────────────────────────────────
  { id: "deye-lv-5-1p",  brand: "Deye", model: "SUN-5K-SG04LP1-EU",  architecture: "hybrid", phase: "1P", batteryClass: "LV", ratedAcKw: 5,  maxPvKwp: 6.5, mpptCount: 2, maxBatteryCurrentA: 120, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6,  efficiencyFrac: 0.97, price: 110000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: DEYE_LV_REF,    replacedById: null } },
  { id: "deye-lv-8-1p",  brand: "Deye", model: "SUN-8K-SG01LP1-EU",  architecture: "hybrid", phase: "1P", batteryClass: "LV", ratedAcKw: 8,  maxPvKwp: 12,  mpptCount: 2, maxBatteryCurrentA: 185, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6,  efficiencyFrac: 0.97, price: 162900, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: DEYE_LV_REF,    replacedById: null } },
  { id: "deye-lv-12-1p", brand: "Deye", model: "SUN-12K-SG01LP1-EU", architecture: "hybrid", phase: "1P", batteryClass: "LV", ratedAcKw: 12, maxPvKwp: 18,  mpptCount: 3, maxBatteryCurrentA: 240, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6,  efficiencyFrac: 0.97, price: 235000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: DEYE_LV_REF,    replacedById: null } },
  { id: "deye-lv-16-1p", brand: "Deye", model: "SUN-16K-SG04LP1-EU", architecture: "hybrid", phase: "1P", batteryClass: "LV", ratedAcKw: 16, maxPvKwp: 24,  mpptCount: 3, maxBatteryCurrentA: 240, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6,  efficiencyFrac: 0.97, price: 295000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: DEYE_LV_REF,    replacedById: null } },

  // ── Deye LV Hybrid 3-Phase ─────────────────────────────────────────────
  { id: "deye-lv-5-3p",  brand: "Deye", model: "SUN-5K-SG04LP3-EU",  architecture: "hybrid", phase: "3P", batteryClass: "LV", ratedAcKw: 5,  maxPvKwp: 6.5,  mpptCount: 2, maxBatteryCurrentA: 120, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.97, price: 145300, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: DEYE_LV_REF_3P, replacedById: null } },
  { id: "deye-lv-6-3p",  brand: "Deye", model: "SUN-6K-SG04LP3-EU",  architecture: "hybrid", phase: "3P", batteryClass: "LV", ratedAcKw: 6,  maxPvKwp: 7.8,  mpptCount: 2, maxBatteryCurrentA: 120, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.97, price: 158000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: DEYE_LV_REF_3P, replacedById: null } },
  { id: "deye-lv-8-3p",  brand: "Deye", model: "SUN-8K-SG04LP3-EU",  architecture: "hybrid", phase: "3P", batteryClass: "LV", ratedAcKw: 8,  maxPvKwp: 10.4, mpptCount: 2, maxBatteryCurrentA: 160, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.97, price: 185000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: DEYE_LV_REF_3P, replacedById: null } },
  { id: "deye-lv-10-3p", brand: "Deye", model: "SUN-10K-SG04LP3-EU", architecture: "hybrid", phase: "3P", batteryClass: "LV", ratedAcKw: 10, maxPvKwp: 13,   mpptCount: 2, maxBatteryCurrentA: 200, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.97, price: 210000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: DEYE_LV_REF_3P, replacedById: null } },
  { id: "deye-lv-12-3p", brand: "Deye", model: "SUN-12K-SG04LP3-EU", architecture: "hybrid", phase: "3P", batteryClass: "LV", ratedAcKw: 12, maxPvKwp: 15.6, mpptCount: 2, maxBatteryCurrentA: 240, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.97, price: 240000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: DEYE_LV_REF_3P, replacedById: null } },

  // ── Deye HV Hybrid 3-Phase ─────────────────────────────────────────────
  { id: "deye-hv-5",  brand: "Deye", model: "SUN-5K-SG01HP3-EU-AM2",  architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 5,  maxPvKwp: 7.5,  mpptCount: 2, maxBatteryCurrentA: 30,  batteryVoltageMinV: 160, batteryVoltageMaxV: 700, maxParallelUnits: 10, efficiencyFrac: 0.98, price: 175000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: DEYE_HV_REF, replacedById: null } },
  { id: "deye-hv-8",  brand: "Deye", model: "SUN-8K-SG01HP3-EU-AM2",  architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 8,  maxPvKwp: 12,   mpptCount: 2, maxBatteryCurrentA: 37,  batteryVoltageMinV: 160, batteryVoltageMaxV: 700, maxParallelUnits: 10, efficiencyFrac: 0.98, price: 230000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: DEYE_HV_REF, replacedById: null } },
  { id: "deye-hv-10", brand: "Deye", model: "SUN-10K-SG01HP3-EU-AM2", architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 10, maxPvKwp: 15,   mpptCount: 2, maxBatteryCurrentA: 37,  batteryVoltageMinV: 160, batteryVoltageMaxV: 700, maxParallelUnits: 10, efficiencyFrac: 0.98, price: 265000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: DEYE_HV_REF, replacedById: null } },
  { id: "deye-hv-12", brand: "Deye", model: "SUN-12K-SG01HP3-EU-AM2", architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 12, maxPvKwp: 18,   mpptCount: 2, maxBatteryCurrentA: 37,  batteryVoltageMinV: 160, batteryVoltageMaxV: 700, maxParallelUnits: 10, efficiencyFrac: 0.98, price: 295000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: DEYE_HV_REF, replacedById: null } },
  { id: "deye-hv-15", brand: "Deye", model: "SUN-15K-SG01HP3-EU-AM2", architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 15, maxPvKwp: 19.5, mpptCount: 2, maxBatteryCurrentA: 37,  batteryVoltageMinV: 160, batteryVoltageMaxV: 700, maxParallelUnits: 10, efficiencyFrac: 0.98, price: 345000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: DEYE_HV_REF, replacedById: null } },
  { id: "deye-hv-20", brand: "Deye", model: "SUN-20K-SG01HP3-EU-AM2", architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 20, maxPvKwp: 30,   mpptCount: 2, maxBatteryCurrentA: 50,  batteryVoltageMinV: 160, batteryVoltageMaxV: 700, maxParallelUnits: 10, efficiencyFrac: 0.98, price: 410000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: DEYE_HV_REF, replacedById: null } },
  { id: "deye-hv-25", brand: "Deye", model: "SUN-25K-SG01HP3-EU-AM2", architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 25, maxPvKwp: 37.5, mpptCount: 2, maxBatteryCurrentA: 50,  batteryVoltageMinV: 160, batteryVoltageMaxV: 700, maxParallelUnits: 10, efficiencyFrac: 0.98, price: 480000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: DEYE_HV_REF, replacedById: null } },
  { id: "deye-hv-30", brand: "Deye", model: "SUN-30K-SG01HP3-EU-BM3", architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 30, maxPvKwp: 45,   mpptCount: 2, maxBatteryCurrentA: 75,  batteryVoltageMinV: 160, batteryVoltageMaxV: 800, maxParallelUnits: 10, efficiencyFrac: 0.98, price: 560000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: DEYE_HV_REF, replacedById: null } },
  { id: "deye-hv-40", brand: "Deye", model: "SUN-40K-SG01HP3-EU-BM4", architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 40, maxPvKwp: 60,   mpptCount: 2, maxBatteryCurrentA: 100, batteryVoltageMinV: 160, batteryVoltageMaxV: 800, maxParallelUnits: 10, efficiencyFrac: 0.98, price: 700000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: DEYE_HV_REF, replacedById: null } },
  { id: "deye-hv-50",  brand: "Deye", model: "SUN-50K-SG01HP3-EU-BM4", architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 50,  maxPvKwp: 75,  mpptCount: 2, maxBatteryCurrentA: 100, batteryVoltageMinV: 160, batteryVoltageMaxV: 800, maxParallelUnits: 10, efficiencyFrac: 0.98,  price: 850000,  confidence: "confirmed",  governance: { lifecycleStatus: "active", referenceUrl: DEYE_HV_REF, replacedById: null } },
  { id: "deye-hv-60",  brand: "Deye", model: "SUN-60K-SG01HP3-EU-BM4", architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 60,  maxPvKwp: 90,  mpptCount: 4, maxBatteryCurrentA: 120, batteryVoltageMinV: 160, batteryVoltageMaxV: 800, maxParallelUnits: 10, efficiencyFrac: 0.98,  price: 1050000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: DEYE_HV_REF, replacedById: null } },
  { id: "deye-hv-80",  brand: "Deye", model: "SUN-80K-SG01HP3-EU-BM4", architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 80,  maxPvKwp: 120, mpptCount: 4, maxBatteryCurrentA: 150, batteryVoltageMinV: 160, batteryVoltageMaxV: 800, maxParallelUnits: 10, efficiencyFrac: 0.985, price: 1380000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: DEYE_HV_REF, replacedById: null } },
  { id: "deye-hv-100", brand: "Deye", model: "SUN-100K-SG01HP3-EU",    architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 100, maxPvKwp: 150, mpptCount: 4, maxBatteryCurrentA: 200, batteryVoltageMinV: 200, batteryVoltageMaxV: 800, maxParallelUnits: 10, efficiencyFrac: 0.985, price: 1700000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: DEYE_HV_REF, replacedById: null } },

  // ── Solis S6-EH Hybrid LV 1-Phase ──────────────────────────────────────
  { id: "solis-eh-lv-5-1p",  brand: "Solis", model: "S6-EH1P5K-L-PLUS",          architecture: "hybrid", phase: "1P", batteryClass: "LV", ratedAcKw: 5,  maxPvKwp: 8,    mpptCount: 2, maxBatteryCurrentA: 105, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.97, price: 120000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: SOLIS_REF, replacedById: null } },
  { id: "solis-eh-lv-6-1p",  brand: "Solis", model: "S6-EH1P6K-L-PLUS",          architecture: "hybrid", phase: "1P", batteryClass: "LV", ratedAcKw: 6,  maxPvKwp: 9.6,  mpptCount: 2, maxBatteryCurrentA: 120, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.97, price: 145000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: SOLIS_REF, replacedById: null } },
  { id: "solis-eh-lv-8-1p",  brand: "Solis", model: "S6-EH1P8K-L-PLUS",          architecture: "hybrid", phase: "1P", batteryClass: "LV", ratedAcKw: 8,  maxPvKwp: 12.8, mpptCount: 2, maxBatteryCurrentA: 150, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.97, price: 168000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: SOLIS_REF, replacedById: null } },
  { id: "solis-eh-lv-10-1p", brand: "Solis", model: "S6-EH1P10K-L-PLUS",         architecture: "hybrid", phase: "1P", batteryClass: "LV", ratedAcKw: 10, maxPvKwp: 16,   mpptCount: 4, maxBatteryCurrentA: 200, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.97, price: 204000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: SOLIS_REF, replacedById: null } },
  { id: "solis-eh-lv-12-1p", brand: "Solis", model: "S6-EH1P12K03-NV-YD-L",      architecture: "hybrid", phase: "1P", batteryClass: "LV", ratedAcKw: 12, maxPvKwp: 19.2, mpptCount: 4, maxBatteryCurrentA: 240, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.97, price: 276000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: SOLIS_REF, replacedById: null } },
  { id: "solis-eh-lv-16-1p", brand: "Solis", model: "S6-EH1P16K03-NV-YD-L",      architecture: "hybrid", phase: "1P", batteryClass: "LV", ratedAcKw: 16, maxPvKwp: 25.6, mpptCount: 4, maxBatteryCurrentA: 240, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.97, price: 318000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: SOLIS_REF, replacedById: null } },

  // ── Solis S6-EH Hybrid LV 3-Phase ──────────────────────────────────────
  { id: "solis-eh-lv-10-3p", brand: "Solis", model: "S6-EH3P10K02-NV-YD-L", architecture: "hybrid", phase: "3P", batteryClass: "LV", ratedAcKw: 10, maxPvKwp: 16,   mpptCount: 4, maxBatteryCurrentA: 200, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.97, price: 282000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: SOLIS_REF, replacedById: null } },
  { id: "solis-eh-lv-12-3p", brand: "Solis", model: "S6-EH3P12K02-NV-YD-L", architecture: "hybrid", phase: "3P", batteryClass: "LV", ratedAcKw: 12, maxPvKwp: 19.2, mpptCount: 4, maxBatteryCurrentA: 240, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.97, price: 294000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: SOLIS_REF, replacedById: null } },
  { id: "solis-eh-lv-15-3p", brand: "Solis", model: "S6-EH3P15K02-NV-YD-L", architecture: "hybrid", phase: "3P", batteryClass: "LV", ratedAcKw: 15, maxPvKwp: 24,   mpptCount: 4, maxBatteryCurrentA: 240, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.97, price: 308400, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: SOLIS_REF, replacedById: null } },

  // ── Solis S6-EH Hybrid HV 1-Phase ──────────────────────────────────────
  { id: "solis-eh-hv-5-1p",    brand: "Solis", model: "S6-EH1P5K-H",    architecture: "hybrid", phase: "1P", batteryClass: "HV", ratedAcKw: 5,    maxPvKwp: 7.5,  mpptCount: 3, maxBatteryCurrentA: 25, batteryVoltageMinV: 150, batteryVoltageMaxV: 850, maxParallelUnits: 6, efficiencyFrac: 0.98, price: 180000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: SOLIS_REF, replacedById: null } },
  { id: "solis-eh-hv-7.6-1p",  brand: "Solis", model: "S6-EH1P7.6K-H",  architecture: "hybrid", phase: "1P", batteryClass: "HV", ratedAcKw: 7.6,  maxPvKwp: 11.4, mpptCount: 3, maxBatteryCurrentA: 25, batteryVoltageMinV: 150, batteryVoltageMaxV: 850, maxParallelUnits: 6, efficiencyFrac: 0.98, price: 215000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: SOLIS_REF, replacedById: null } },
  { id: "solis-eh-hv-10-1p",   brand: "Solis", model: "S6-EH1P10K-H",   architecture: "hybrid", phase: "1P", batteryClass: "HV", ratedAcKw: 10,   maxPvKwp: 15,   mpptCount: 4, maxBatteryCurrentA: 35, batteryVoltageMinV: 150, batteryVoltageMaxV: 850, maxParallelUnits: 6, efficiencyFrac: 0.98, price: 260000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: SOLIS_REF, replacedById: null } },
  { id: "solis-eh-hv-11.4-1p", brand: "Solis", model: "S6-EH1P11.4K-H", architecture: "hybrid", phase: "1P", batteryClass: "HV", ratedAcKw: 11.4, maxPvKwp: 17.1, mpptCount: 4, maxBatteryCurrentA: 35, batteryVoltageMinV: 150, batteryVoltageMaxV: 850, maxParallelUnits: 6, efficiencyFrac: 0.98, price: 280000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: SOLIS_REF, replacedById: null } },

  // ── Solis S6-EH Hybrid HV 3-Phase ──────────────────────────────────────
  { id: "solis-eh-hv-5-3p",    brand: "Solis", model: "S6-EH3P5K-H",    architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 5,    maxPvKwp: 10,   mpptCount: 3, maxBatteryCurrentA: 25, batteryVoltageMinV: 150, batteryVoltageMaxV: 850, maxParallelUnits: 10, efficiencyFrac: 0.98, price: 195000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: SOLIS_REF, replacedById: null } },
  { id: "solis-eh-hv-8-3p",    brand: "Solis", model: "S6-EH3P8K-H",    architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 8,    maxPvKwp: 16,   mpptCount: 4, maxBatteryCurrentA: 35, batteryVoltageMinV: 150, batteryVoltageMaxV: 850, maxParallelUnits: 10, efficiencyFrac: 0.98, price: 245000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: SOLIS_REF, replacedById: null } },
  { id: "solis-eh-hv-10-3p",   brand: "Solis", model: "S6-EH3P10K-H",   architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 10,   maxPvKwp: 20,   mpptCount: 4, maxBatteryCurrentA: 35, batteryVoltageMinV: 150, batteryVoltageMaxV: 850, maxParallelUnits: 10, efficiencyFrac: 0.98, price: 204000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: SOLIS_REF, replacedById: null } },
  { id: "solis-eh-hv-15-3p",   brand: "Solis", model: "S6-EH3P15K-H",   architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 15,   maxPvKwp: 30,   mpptCount: 4, maxBatteryCurrentA: 50, batteryVoltageMinV: 150, batteryVoltageMaxV: 850, maxParallelUnits: 10, efficiencyFrac: 0.98, price: 246000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: SOLIS_REF, replacedById: null } },
  { id: "solis-eh-hv-20-3p",   brand: "Solis", model: "S6-EH3P20K-H",   architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 20,   maxPvKwp: 40,   mpptCount: 4, maxBatteryCurrentA: 50, batteryVoltageMinV: 150, batteryVoltageMaxV: 850, maxParallelUnits: 10, efficiencyFrac: 0.98, price: 294000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: SOLIS_REF, replacedById: null } },
  { id: "solis-eh-hv-29.9-3p", brand: "Solis", model: "S6-EH3P29.9K-H", architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 29.9, maxPvKwp: 59.8, mpptCount: 4, maxBatteryCurrentA: 70, batteryVoltageMinV: 150, batteryVoltageMaxV: 850, maxParallelUnits: 10, efficiencyFrac: 0.98, price: 480000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: SOLIS_REF, replacedById: null } },
  { id: "solis-eh-hv-30-3p",   brand: "Solis", model: "S6-EH3P30K-H",   architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 30,   maxPvKwp: 60,   mpptCount: 4, maxBatteryCurrentA: 70, batteryVoltageMinV: 150, batteryVoltageMaxV: 850, maxParallelUnits: 10, efficiencyFrac: 0.98, price: 552000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: SOLIS_REF, replacedById: null } },
  { id: "solis-eh-hv-40-3p",   brand: "Solis", model: "S6-EH3P40K-H",   architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 40,   maxPvKwp: 80,   mpptCount: 4, maxBatteryCurrentA: 70, batteryVoltageMinV: 150, batteryVoltageMaxV: 850, maxParallelUnits: 10, efficiencyFrac: 0.98, price: 560000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: SOLIS_REF, replacedById: null } },
  { id: "solis-eh-hv-50-3p",   brand: "Solis", model: "S6-EH3P50K-H",   architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 50,  maxPvKwp: 100, mpptCount: 4,  maxBatteryCurrentA: 70,  batteryVoltageMinV: 150, batteryVoltageMaxV: 850, maxParallelUnits: 10, efficiencyFrac: 0.98,  price: 708000,  confidence: "confirmed",  governance: { lifecycleStatus: "active", referenceUrl: SOLIS_REF, replacedById: null } },
  { id: "solis-eh-hv-60-3p",   brand: "Solis", model: "S6-EH3P60K-H",   architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 60,  maxPvKwp: 120, mpptCount: 6,  maxBatteryCurrentA: 100, batteryVoltageMinV: 150, batteryVoltageMaxV: 850, maxParallelUnits: 10, efficiencyFrac: 0.98,  price: 850000,  confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: SOLIS_REF, replacedById: null } },
  { id: "solis-eh-hv-80-3p",   brand: "Solis", model: "S6-EH3P80K-H",   architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 80,  maxPvKwp: 160, mpptCount: 8,  maxBatteryCurrentA: 130, batteryVoltageMinV: 150, batteryVoltageMaxV: 850, maxParallelUnits: 10, efficiencyFrac: 0.985, price: 1100000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: SOLIS_REF, replacedById: null } },
  { id: "solis-eh-hv-100-3p",  brand: "Solis", model: "S6-EH3P100K-H",  architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 100, maxPvKwp: 200, mpptCount: 10, maxBatteryCurrentA: 150, batteryVoltageMinV: 150, batteryVoltageMaxV: 850, maxParallelUnits: 10, efficiencyFrac: 0.985, price: 1400000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: SOLIS_REF, replacedById: null } },

  // ── Jinko Hybrid LV 1-Phase ─────────────────────────────────────────────
  { id: "jinko-lv-3.6-1p", brand: "Jinko", model: "JKS-3.6K-SG03LP1-EU",  architecture: "hybrid", phase: "1P", batteryClass: "LV", ratedAcKw: 3.6, maxPvKwp: 5.4, mpptCount: 2, maxBatteryCurrentA: 80,  batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.97, price: 87000,  confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: null, replacedById: null } },
  { id: "jinko-lv-5-1p",   brand: "Jinko", model: "JKS-5K-SG03LP1-EU",    architecture: "hybrid", phase: "1P", batteryClass: "LV", ratedAcKw: 5,   maxPvKwp: 7.5, mpptCount: 2, maxBatteryCurrentA: 110, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.97, price: 149500, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: null, replacedById: null } },
  { id: "jinko-lv-8-1p",   brand: "Jinko", model: "Jinko 8K SP Hybrid LV", architecture: "hybrid", phase: "1P", batteryClass: "LV", ratedAcKw: 8,   maxPvKwp: 12,  mpptCount: 2, maxBatteryCurrentA: 160, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.97, price: 180000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: null, replacedById: null } },

  // ── Jinko Hybrid LV 3-Phase ─────────────────────────────────────────────
  { id: "jinko-lv-8-3p",  brand: "Jinko", model: "Jinko 8K TP Hybrid LV",  architecture: "hybrid", phase: "3P", batteryClass: "LV", ratedAcKw: 8,  maxPvKwp: 12, mpptCount: 2, maxBatteryCurrentA: 160, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.97, price: 276000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: null, replacedById: null } },
  { id: "jinko-lv-10-3p", brand: "Jinko", model: "Jinko 10K TP Hybrid LV", architecture: "hybrid", phase: "3P", batteryClass: "LV", ratedAcKw: 10, maxPvKwp: 15, mpptCount: 2, maxBatteryCurrentA: 200, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.97, price: 260000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: null, replacedById: null } },
  { id: "jinko-lv-12-3p", brand: "Jinko", model: "Jinko 12K TP Hybrid LV", architecture: "hybrid", phase: "3P", batteryClass: "LV", ratedAcKw: 12, maxPvKwp: 18, mpptCount: 2, maxBatteryCurrentA: 240, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.97, price: 310500, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: null, replacedById: null } },

  // ── GoodWe HT Commercial HV Hybrid 3-Phase ─────────────────────────────
  // HT = High-power Three-phase; battery port 200-1000 V (compatible with
  // Dyness Stack100 / STACK280 at 4-15 modules per bank).
  { id: "goodwe-hv-50",  brand: "GoodWe", model: "GW50K-HT",  architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 50,  maxPvKwp: 75,  mpptCount: 4,  maxBatteryCurrentA: 100, batteryVoltageMinV: 200, batteryVoltageMaxV: 1000, maxParallelUnits: 10, efficiencyFrac: 0.985, price: 950000,  confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: GOODWE_HT_REF, replacedById: null } },
  { id: "goodwe-hv-60",  brand: "GoodWe", model: "GW60K-HT",  architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 60,  maxPvKwp: 90,  mpptCount: 5,  maxBatteryCurrentA: 120, batteryVoltageMinV: 200, batteryVoltageMaxV: 1000, maxParallelUnits: 10, efficiencyFrac: 0.985, price: 1100000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: GOODWE_HT_REF, replacedById: null } },
  { id: "goodwe-hv-80",  brand: "GoodWe", model: "GW80K-HT",  architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 80,  maxPvKwp: 120, mpptCount: 6,  maxBatteryCurrentA: 150, batteryVoltageMinV: 200, batteryVoltageMaxV: 1000, maxParallelUnits: 10, efficiencyFrac: 0.985, price: 1350000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: GOODWE_HT_REF, replacedById: null } },
  { id: "goodwe-hv-100", brand: "GoodWe", model: "GW100K-HT", architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 100, maxPvKwp: 150, mpptCount: 8,  maxBatteryCurrentA: 200, batteryVoltageMinV: 200, batteryVoltageMaxV: 1000, maxParallelUnits: 10, efficiencyFrac: 0.985, price: 1650000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: GOODWE_HT_REF, replacedById: null } },

  // ── Huawei SUN2000-H3 Commercial HV Hybrid 3-Phase ──────────────────────
  // H3 = three-phase hybrid with battery port; pairs with LUNA2000 or
  // compatible third-party HV batteries in the 200-1000 V window.
  { id: "huawei-hv-50",  brand: "Huawei", model: "SUN2000-50KTL-H3",  architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 50,  maxPvKwp: 100, mpptCount: 6,  maxBatteryCurrentA: 100, batteryVoltageMinV: 200, batteryVoltageMaxV: 1000, maxParallelUnits: 10, efficiencyFrac: 0.989, price: 1100000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: HUAWEI_HV_REF, replacedById: null } },
  { id: "huawei-hv-60",  brand: "Huawei", model: "SUN2000-60KTL-H3",  architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 60,  maxPvKwp: 120, mpptCount: 8,  maxBatteryCurrentA: 120, batteryVoltageMinV: 200, batteryVoltageMaxV: 1000, maxParallelUnits: 10, efficiencyFrac: 0.989, price: 1320000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: HUAWEI_HV_REF, replacedById: null } },
  { id: "huawei-hv-80",  brand: "Huawei", model: "SUN2000-80KTL-H3",  architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 80,  maxPvKwp: 160, mpptCount: 10, maxBatteryCurrentA: 160, batteryVoltageMinV: 200, batteryVoltageMaxV: 1000, maxParallelUnits: 10, efficiencyFrac: 0.989, price: 1760000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: HUAWEI_HV_REF, replacedById: null } },
  { id: "huawei-hv-100", brand: "Huawei", model: "SUN2000-100KTL-H3", architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 100, maxPvKwp: 200, mpptCount: 12, maxBatteryCurrentA: 200, batteryVoltageMinV: 200, batteryVoltageMaxV: 1000, maxParallelUnits: 10, efficiencyFrac: 0.989, price: 2200000, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: HUAWEI_HV_REF, replacedById: null } },

  // ── Solis Grid-Tied (small, S5/S6-GR) ──────────────────────────────────
  { id: "solis-grid-5",  brand: "Solis", model: "S5-GR3P5K",  architecture: "grid-tied", phase: "3P", batteryClass: "none", ratedAcKw: 5,  maxPvKwp: 6.5, mpptCount: 2, maxBatteryCurrentA: 0, batteryVoltageMinV: null, batteryVoltageMaxV: null, maxParallelUnits: 20, efficiencyFrac: 0.98, price: 60000,  confidence: "estimated", governance: { lifecycleStatus: "quote-required", referenceUrl: SOLIS_REF, replacedById: null } },
  { id: "solis-grid-10", brand: "Solis", model: "S5-GR3P10K", architecture: "grid-tied", phase: "3P", batteryClass: "none", ratedAcKw: 10, maxPvKwp: 13,  mpptCount: 2, maxBatteryCurrentA: 0, batteryVoltageMinV: null, batteryVoltageMaxV: null, maxParallelUnits: 20, efficiencyFrac: 0.98, price: 120000, confidence: "estimated", governance: { lifecycleStatus: "quote-required", referenceUrl: SOLIS_REF, replacedById: null } },

  // ── Solis Grid-Tied (large, S6-GC commercial string inverters) ─────────
  // maxParallelUnits sized so N × ratedAcKw ≥ 1 MW is achievable.
  { id: "solis-gc-25",  brand: "Solis", model: "S6-GC25K",  architecture: "grid-tied", phase: "3P", batteryClass: "none", ratedAcKw: 25,  maxPvKwp: 37.5, mpptCount: 3,  maxBatteryCurrentA: 0, batteryVoltageMinV: null, batteryVoltageMaxV: null, maxParallelUnits: 20, efficiencyFrac: 0.98, price: 260000,  confidence: "estimated", governance: { lifecycleStatus: "quote-required", referenceUrl: SOLIS_REF, replacedById: null } },
  { id: "solis-gc-36",  brand: "Solis", model: "S6-GC36K",  architecture: "grid-tied", phase: "3P", batteryClass: "none", ratedAcKw: 36,  maxPvKwp: 54,   mpptCount: 4,  maxBatteryCurrentA: 0, batteryVoltageMinV: null, batteryVoltageMaxV: null, maxParallelUnits: 20, efficiencyFrac: 0.98, price: 360000,  confidence: "estimated", governance: { lifecycleStatus: "quote-required", referenceUrl: SOLIS_REF, replacedById: null } },
  { id: "solis-gc-50",  brand: "Solis", model: "S6-GC50K",  architecture: "grid-tied", phase: "3P", batteryClass: "none", ratedAcKw: 50,  maxPvKwp: 75,   mpptCount: 4,  maxBatteryCurrentA: 0, batteryVoltageMinV: null, batteryVoltageMaxV: null, maxParallelUnits: 20, efficiencyFrac: 0.98, price: 519000,  confidence: "estimated", governance: { lifecycleStatus: "quote-required", referenceUrl: SOLIS_REF, replacedById: null } },
  { id: "solis-gc-60",  brand: "Solis", model: "S6-GC60K",  architecture: "grid-tied", phase: "3P", batteryClass: "none", ratedAcKw: 60,  maxPvKwp: 90,   mpptCount: 6,  maxBatteryCurrentA: 0, batteryVoltageMinV: null, batteryVoltageMaxV: null, maxParallelUnits: 17, efficiencyFrac: 0.98, price: 600000,  confidence: "estimated", governance: { lifecycleStatus: "quote-required", referenceUrl: SOLIS_REF, replacedById: null } },
  { id: "solis-gc-80",  brand: "Solis", model: "S6-GC80K",  architecture: "grid-tied", phase: "3P", batteryClass: "none", ratedAcKw: 80,  maxPvKwp: 120,  mpptCount: 8,  maxBatteryCurrentA: 0, batteryVoltageMinV: null, batteryVoltageMaxV: null, maxParallelUnits: 13, efficiencyFrac: 0.98, price: 800000,  confidence: "estimated", governance: { lifecycleStatus: "quote-required", referenceUrl: SOLIS_REF, replacedById: null } },
  { id: "solis-gc-100", brand: "Solis", model: "S6-GC100K", architecture: "grid-tied", phase: "3P", batteryClass: "none", ratedAcKw: 100, maxPvKwp: 150,  mpptCount: 10, maxBatteryCurrentA: 0, batteryVoltageMinV: null, batteryVoltageMaxV: null, maxParallelUnits: 10, efficiencyFrac: 0.98, price: 1000000, confidence: "estimated", governance: { lifecycleStatus: "quote-required", referenceUrl: SOLIS_REF, replacedById: null } },
  { id: "solis-gc-110", brand: "Solis", model: "S6-GC110K", architecture: "grid-tied", phase: "3P", batteryClass: "none", ratedAcKw: 110, maxPvKwp: 165,  mpptCount: 10, maxBatteryCurrentA: 0, batteryVoltageMinV: null, batteryVoltageMaxV: null, maxParallelUnits: 10, efficiencyFrac: 0.98, price: 1100000, confidence: "estimated", governance: { lifecycleStatus: "quote-required", referenceUrl: SOLIS_REF, replacedById: null } },
  { id: "solis-gc-125", brand: "Solis", model: "S6-GC125K", architecture: "grid-tied", phase: "3P", batteryClass: "none", ratedAcKw: 125, maxPvKwp: 187.5, mpptCount: 12, maxBatteryCurrentA: 0, batteryVoltageMinV: null, batteryVoltageMaxV: null, maxParallelUnits: 8, efficiencyFrac: 0.98, price: 1250000, confidence: "estimated", governance: { lifecycleStatus: "quote-required", referenceUrl: SOLIS_REF, replacedById: null } },
  { id: "solis-gc-136", brand: "Solis", model: "S6-GC136K", architecture: "grid-tied", phase: "3P", batteryClass: "none", ratedAcKw: 136, maxPvKwp: 204,  mpptCount: 12, maxBatteryCurrentA: 0, batteryVoltageMinV: null, batteryVoltageMaxV: null, maxParallelUnits: 8, efficiencyFrac: 0.98, price: 1360000, confidence: "estimated", governance: { lifecycleStatus: "quote-required", referenceUrl: SOLIS_REF, replacedById: null } },
  { id: "solis-gc-150", brand: "Solis", model: "S6-GC150K", architecture: "grid-tied", phase: "3P", batteryClass: "none", ratedAcKw: 150, maxPvKwp: 225,  mpptCount: 12, maxBatteryCurrentA: 0, batteryVoltageMinV: null, batteryVoltageMaxV: null, maxParallelUnits: 7, efficiencyFrac: 0.98, price: 1500000, confidence: "estimated", governance: { lifecycleStatus: "quote-required", referenceUrl: SOLIS_REF, replacedById: null } },
  { id: "solis-gc-255", brand: "Solis", model: "S6-GC255K", architecture: "grid-tied", phase: "3P", batteryClass: "none", ratedAcKw: 255, maxPvKwp: 382.5, mpptCount: 16, maxBatteryCurrentA: 0, batteryVoltageMinV: null, batteryVoltageMaxV: null, maxParallelUnits: 4, efficiencyFrac: 0.98, price: 2550000, confidence: "estimated", governance: { lifecycleStatus: "quote-required", referenceUrl: SOLIS_REF, replacedById: null } },
  { id: "solis-gc-350", brand: "Solis", model: "S6-GC350K", architecture: "grid-tied", phase: "3P", batteryClass: "none", ratedAcKw: 350, maxPvKwp: 525,  mpptCount: 16, maxBatteryCurrentA: 0, batteryVoltageMinV: null, batteryVoltageMaxV: null, maxParallelUnits: 3, efficiencyFrac: 0.98, price: 3500000, confidence: "estimated", governance: { lifecycleStatus: "quote-required", referenceUrl: SOLIS_REF, replacedById: null } },

  // ── Solis Off-Grid ──────────────────────────────────────────────────────
  { id: "solis-offgrid-4", brand: "Solis", model: "S6-EO1P4K-48", architecture: "off-grid", phase: "1P", batteryClass: "LV", ratedAcKw: 4, maxPvKwp: 4.8, mpptCount: 2, maxBatteryCurrentA: 83,  batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.95, price: 88500,  confidence: "confirmed",  governance: { lifecycleStatus: "active",        referenceUrl: SOLIS_REF, replacedById: null } },
  { id: "solis-offgrid-5", brand: "Solis", model: "S6-EO1P5K-48", architecture: "off-grid", phase: "1P", batteryClass: "LV", ratedAcKw: 5, maxPvKwp: 6,   mpptCount: 2, maxBatteryCurrentA: 104, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.95, price: 60000,  confidence: "confirmed",  governance: { lifecycleStatus: "active",        referenceUrl: SOLIS_REF, replacedById: null } },
  { id: "solis-offgrid-6", brand: "Solis", model: "S6-EO1P6K-48", architecture: "off-grid", phase: "1P", batteryClass: "LV", ratedAcKw: 6, maxPvKwp: 7.2, mpptCount: 2, maxBatteryCurrentA: 125, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.95, price: 122000, confidence: "confirmed",  governance: { lifecycleStatus: "active",        referenceUrl: SOLIS_REF, replacedById: null } },
];

export const SEED_BATTERIES: BatteryProduct[] = [
  // ── Dyness LV (parallel modules at 48V) ────────────────────────────────
  {
    id: "dyness-dl5", brand: "Dyness", model: "DL5.0C / B51100",
    batteryClass: "LV", moduleKwh: 5.12, moduleVoltageV: 51.2,
    minModulesPerBank: 1, maxModulesPerBank: 40, maxBanks: 1,
    maxContinuousC: 1, price: 115263.9, bduPrice: 0,
    confidence: "confirmed",
    governance: { lifecycleStatus: "active", referenceUrl: "https://www.dyness-battery.com/products/", replacedById: null },
  },

  // ── Dyness Stack100 HV (series modules per tower, towers in parallel) ──
  {
    id: "dyness-stack100", brand: "Dyness", model: "Stack100 S51100",
    batteryClass: "HV", moduleKwh: 5.12, moduleVoltageV: 51.2,
    minModulesPerBank: 3, maxModulesPerBank: 15, maxBanks: 12,
    maxContinuousC: 1, price: 132500, bduPrice: 95000,
    confidence: "confirmed",
    governance: { lifecycleStatus: "active", referenceUrl: "https://www.dyness-battery.com/products/", replacedById: null },
  },

  // ── Dyness STACK280 HV (high-capacity series/parallel rack system) ──────
  // Each 280Ah module: 51.2V × 280Ah = 14.34 kWh. Stack 3-16 in series for
  // HV range 153-819V; parallel stacks for higher capacity.
  {
    id: "dyness-stack280-07c", brand: "Dyness", model: "STACK280 HV 0.7C",
    batteryClass: "HV", moduleKwh: 14.3, moduleVoltageV: 51.2,
    minModulesPerBank: 3, maxModulesPerBank: 16, maxBanks: 8,
    maxContinuousC: 0.7, price: 288877, bduPrice: 95000,
    confidence: "confirmed",
    governance: { lifecycleStatus: "active", referenceUrl: "https://www.dyness-battery.com/products/", replacedById: null },
  },
  {
    id: "dyness-stack280-05c", brand: "Dyness", model: "STACK280 HV 0.5C",
    batteryClass: "HV", moduleKwh: 14.3, moduleVoltageV: 51.2,
    minModulesPerBank: 3, maxModulesPerBank: 16, maxBanks: 8,
    maxContinuousC: 0.5, price: 292878, bduPrice: 95000,
    confidence: "confirmed",
    governance: { lifecycleStatus: "active", referenceUrl: "https://www.dyness-battery.com/products/", replacedById: null },
  },
  {
    id: "dyness-stack280-1c", brand: "Dyness", model: "STACK280 HV 1C",
    batteryClass: "HV", moduleKwh: 14.3, moduleVoltageV: 51.2,
    minModulesPerBank: 3, maxModulesPerBank: 16, maxBanks: 8,
    maxContinuousC: 1, price: 270840, bduPrice: 95000,
    confidence: "confirmed",
    governance: { lifecycleStatus: "active", referenceUrl: "https://www.dyness-battery.com/products/", replacedById: null },
  },

  // ── Dyness Tower series (fixed-voltage HV towers, treated as 1 module) ─
  { id: "dyness-tower-t7",  brand: "Dyness", model: "Tower T7",  batteryClass: "HV", moduleKwh: 7.1,   moduleVoltageV: 192, minModulesPerBank: 1, maxModulesPerBank: 1, maxBanks: 8, maxContinuousC: 0.5, price: 350000, bduPrice: 0, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: "https://www.dyness-battery.com/products/", replacedById: null } },
  { id: "dyness-tower-t10", brand: "Dyness", model: "Tower T10", batteryClass: "HV", moduleKwh: 10.66, moduleVoltageV: 288, minModulesPerBank: 1, maxModulesPerBank: 1, maxBanks: 8, maxContinuousC: 0.5, price: 500000, bduPrice: 0, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: "https://www.dyness-battery.com/products/", replacedById: null } },
  { id: "dyness-tower-t14", brand: "Dyness", model: "Tower T14", batteryClass: "HV", moduleKwh: 14.21, moduleVoltageV: 384, minModulesPerBank: 1, maxModulesPerBank: 1, maxBanks: 8, maxContinuousC: 0.5, price: 650000, bduPrice: 0, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: "https://www.dyness-battery.com/products/", replacedById: null } },
  { id: "dyness-tower-t17", brand: "Dyness", model: "Tower T17", batteryClass: "HV", moduleKwh: 17.76, moduleVoltageV: 480, minModulesPerBank: 1, maxModulesPerBank: 1, maxBanks: 8, maxContinuousC: 0.5, price: 800000, bduPrice: 0, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: "https://www.dyness-battery.com/products/", replacedById: null } },
  { id: "dyness-tower-t21", brand: "Dyness", model: "Tower T21", batteryClass: "HV", moduleKwh: 21.31, moduleVoltageV: 576, minModulesPerBank: 1, maxModulesPerBank: 1, maxBanks: 8, maxContinuousC: 0.5, price: 950000, bduPrice: 0, confidence: "confirmed", governance: { lifecycleStatus: "active", referenceUrl: "https://www.dyness-battery.com/products/", replacedById: null } },

  // ── Maqbul LV ──────────────────────────────────────────────────────────
  {
    id: "maqbul-lv-5", brand: "Maqbul", model: "LV 5.12 kWh",
    batteryClass: "LV", moduleKwh: 5.12, moduleVoltageV: 51.2,
    minModulesPerBank: 1, maxModulesPerBank: 24, maxBanks: 1,
    maxContinuousC: 1, price: 111800, bduPrice: 0,
    confidence: "confirmed",
    governance: { lifecycleStatus: "active", referenceUrl: null, replacedById: null },
  },
  {
    id: "maqbul-lv-14", brand: "Maqbul", model: "LV 14.3 kWh",
    batteryClass: "LV", moduleKwh: 14.3, moduleVoltageV: 51.2,
    minModulesPerBank: 1, maxModulesPerBank: 8, maxBanks: 1,
    maxContinuousC: 1, price: 247000, bduPrice: 0,
    confidence: "confirmed",
    governance: { lifecycleStatus: "active", referenceUrl: null, replacedById: null },
  },

  // ── Jinko Battery LV ────────────────────────────────────────────────────
  {
    id: "jinko-batt-4.8", brand: "Jinko", model: "4.8 kWh LV 48V",
    batteryClass: "LV", moduleKwh: 4.8, moduleVoltageV: 48,
    minModulesPerBank: 1, maxModulesPerBank: 8, maxBanks: 4,
    maxContinuousC: 1, price: 141600, bduPrice: 0,
    confidence: "confirmed",
    governance: { lifecycleStatus: "active", referenceUrl: null, replacedById: null },
  },

  // ── Commercial and industrial HV racks ──────────────────────────────────
  // Deliberately last: battery selection walks this list in order, so these
  // are only reached when every named product above is too small to carry
  // the energy target. They model the standard 280 Ah / 51.2 V LFP rack
  // building block that C&I suppliers parallel into a battery room, rather
  // than a specific SKU. The figures are a planning placeholder for
  // multi-hundred-kWh systems and must be replaced by a real quotation
  // before procurement, which is why they are marked quote-required.
  {
    id: "ci-hv-rack-280", brand: "Generic", model: "C&I HV rack, 280 Ah LFP class",
    batteryClass: "HV", moduleKwh: 14.3, moduleVoltageV: 51.2,
    minModulesPerBank: 3, maxModulesPerBank: 16, maxBanks: 40,
    maxContinuousC: 0.5, price: 255000, bduPrice: 180000,
    confidence: "indicative",
    governance: { lifecycleStatus: "quote-required", referenceUrl: null, replacedById: null },
  },
  {
    id: "ci-hv-rack-280-1c", brand: "Generic", model: "C&I HV rack, 280 Ah LFP class, 1C",
    batteryClass: "HV", moduleKwh: 14.3, moduleVoltageV: 51.2,
    minModulesPerBank: 3, maxModulesPerBank: 16, maxBanks: 40,
    maxContinuousC: 1, price: 289000, bduPrice: 180000,
    confidence: "indicative",
    governance: { lifecycleStatus: "quote-required", referenceUrl: null, replacedById: null },
  },
];

// The 35 mm² DC price was 1,508 per metre in the source, above the 50 mm²
// price (977) and so not a usable figure. It is interpolated by cross-section
// between 25 mm² (754) and 50 mm² (977) until a supplier quote replaces it.
export const SEED_CABLES: CableReference[] = [
  [1.5, 19.5, 29, 58], [2.5, 27, 18, 88], [4, 36, 11, 95],
  [6, 46, 7.3, 140], [10, 63, 4.4, 268], [16, 85, 2.8, 391],
  [25, 112, 1.75, 754], [35, 138, 1.25, 843], [50, 168, 0.93, 977],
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
 * Kenya balance-of-system cost book. Rates confirmed from Solar Store East
 * Africa / Megawatt Energies Platinum Price Book, May-June 2026.
 * VAT 16% and a 10% installation fraction are Kenya-specific.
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
  batteryFusePerBank: 5397,
  batteryConnectorPerBank: 3480,
  dcIsolatorPerInverter: 4080,
  monitoringDonglePerInverter: 18000,
  transport: 45000,
  permittingPerSystem: 0,
  fireAndSafetyPerSystem: 0,
  civilWorksPerSystem: 0,
  generatorIntegrationPerSystem: 0,
  commissioningPerSystem: 0,
  installationFrac: 0.1,
  vatFrac: 0.16,
};

/** In-code fallback catalog (Kenya). The database is the source of truth. */
export const DEFAULT_SIZING_CATALOG: SizingCatalog = {
  version: CATALOG_VERSION,
  source: CATALOG_SOURCE,
  governance: {
    reviewStatus: "draft",
    effectiveFrom: "2026-08-23",
    reviewedAt: null,
    sourceTitle: CATALOG_SOURCE,
    sourceUrl: null,
    sourceRevision: CATALOG_VERSION,
    notes: "Full equipment database from sizing workbook. Every item price carries an operator confirmation, recorded as confidence 'confirmed'; that is an operator sign-off on the figure held here, not a distributor quotation. Commercial 50kW+ hybrid entries (Deye 60/80kW, Solis 60/80/100kW, GoodWe 50/60kW, Huawei 50/60/80/100kW) and the Solis S6-GC grid-tied range were priced from public list data, so re-quote them with Nairobi distributors before committing a large commercial procurement.",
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
  evChargers: SEED_EV_CHARGERS.map((item) => ({
    ...item,
    governance: item.governance ?? {
      lifecycleStatus: "active",
      referenceUrl: null,
      replacedById: null,
    },
  })),
  costBook: KENYA_COST_BOOK,
};
