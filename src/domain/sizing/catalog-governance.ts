import { z } from "zod";
import {
  DEFAULT_SIZING_CATALOG,
  type CatalogGovernance,
  type SizingCatalog,
} from "./catalog";

const finitePositive = z.number().finite().positive();
const finiteNonNegative = z.number().finite().nonnegative();
const nullableUrl = z.url().nullable();

const itemGovernanceSchema = z.object({
  lifecycleStatus: z.enum(["active", "quote-required", "discontinued"]),
  referenceUrl: nullableUrl,
  replacedById: z.string().min(1).nullable(),
}).strict();

/**
 * One recorded catalog mutation. Audit entries live inside the existing
 * governance JSONB document so the trail needs no extra table, and they are
 * optional so catalog rows written before auditing still parse.
 */
export const catalogAuditEntrySchema = z.object({
  at: z.iso.datetime(),
  actor: z.string().trim().min(1).max(320),
  action: z.enum(["upsert", "delete"]),
  entity: z.enum(["inverter", "panel", "battery", "cost-book"]),
  entityId: z.string().trim().min(1).max(120),
  summary: z.string().trim().max(500),
}).strict();

export type CatalogAuditEntry = z.infer<typeof catalogAuditEntrySchema>;

/** Newest-first audit entries retained on a catalog row. */
export const CATALOG_AUDIT_LIMIT = 200;

export const catalogGovernanceSchema = z.object({
  reviewStatus: z.enum(["draft", "reviewed", "superseded"]),
  effectiveFrom: z.iso.date(),
  reviewedAt: z.iso.datetime().nullable(),
  sourceTitle: z.string().trim().min(1).max(240),
  sourceUrl: nullableUrl,
  sourceRevision: z.string().trim().min(1).max(120),
  notes: z.string().trim().max(2_000).nullable(),
  /** Set when an operator edited this row through the admin dashboard. */
  operatorEditedAt: z.iso.datetime().nullable().optional(),
  auditLog: z.array(catalogAuditEntrySchema).max(CATALOG_AUDIT_LIMIT).optional(),
}).strict().superRefine((value, context) => {
  if (value.reviewStatus === "reviewed" && !value.reviewedAt) {
    context.addIssue({
      code: "custom",
      path: ["reviewedAt"],
      message: "A reviewed catalog requires reviewedAt.",
    });
  }
});

export const equipmentProfileRevisionSchema = z.object({
  profileId: z.uuid(), revision: z.number().int().positive(),
  effectiveFrom: z.iso.date(), recordedAt: z.iso.datetime(),
  specificationStatus: z.literal("user-supplied"),
  datasheetUrl: z.url().refine(url => url.startsWith("https://"), "Use an HTTPS datasheet URL.").nullable(),
  datasheetAssetId: z.uuid().nullable().optional(),
}).strict();

export const panelSchema = z.object({
  profile: equipmentProfileRevisionSchema.optional(),
  impA: finitePositive.optional(),
  id: z.string().trim().min(1),
  brand: z.string().trim().min(1),
  model: z.string().trim().min(1),
  watts: finitePositive,
  vmpV: finitePositive,
  vocV: finitePositive,
  iscA: finitePositive,
  gammaFracPerC: z.number().finite().negative(),
  vocTemperatureCoeffFracPerC: z.number().finite().negative().gt(-0.02).optional(),
  price: finiteNonNegative,
  confidence: z.enum(["confirmed", "indicative", "estimated"]),
  governance: itemGovernanceSchema,
}).strict();

export const inverterSchema = z.object({
  profile: equipmentProfileRevisionSchema.optional(),
  maxMpptInputCurrentA: finitePositive.optional(),
  maxMpptShortCircuitCurrentA: finitePositive.optional(),
  maxChargeCurrentA: finiteNonNegative.optional(),
  supportedBmsProtocols: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
  id: z.string().trim().min(1),
  brand: z.string().trim().min(1).max(100),
  model: z.string().trim().min(1),
  architecture: z.enum(["hybrid", "grid-tied", "off-grid"]),
  phase: z.enum(["1P", "3P"]),
  batteryClass: z.enum(["LV", "HV", "none"]),
  ratedAcKw: finitePositive,
  maxPvKwp: finitePositive,
  pvElectricalSpecs: z.object({ mpptMinV: finitePositive, mpptMaxV: finitePositive, maxDcVoltageV: finitePositive, sourceUrl: z.url().optional() }).strict().refine(s => s.mpptMinV < s.mpptMaxV && s.mpptMaxV <= s.maxDcVoltageV, "PV voltage limits are inconsistent").optional(),
  mpptCount: z.number().int().positive(),
  maxBatteryCurrentA: finiteNonNegative,
  batteryVoltageMinV: finitePositive.nullable(),
  batteryVoltageMaxV: finitePositive.nullable(),
  maxParallelUnits: z.number().int().positive(),
  efficiencyFrac: z.number().finite().gt(0).lte(1),
  price: finiteNonNegative,
  confidence: z.enum(["confirmed", "indicative", "estimated"]),
  governance: itemGovernanceSchema,
}).strict();

export const batterySchema = z.object({
  profile: equipmentProfileRevisionSchema.optional(),
  chemistry: z.string().trim().min(1).max(80).optional(),
  bmsProtocol: z.string().trim().min(1).max(80).optional(),
  usableFraction: z.number().gt(0).lte(1).optional(),
  maxChargeCurrentA: finitePositive.optional(),
  maxDischargeCurrentA: finitePositive.optional(),
  roundTripEfficiencyFrac: z.number().gt(0).lte(1).optional(),
  id: z.string().trim().min(1),
  brand: z.string().trim().min(1),
  model: z.string().trim().min(1),
  batteryClass: z.enum(["LV", "HV"]),
  moduleKwh: finitePositive,
  moduleVoltageV: finitePositive,
  minModulesPerBank: z.number().int().positive(),
  maxModulesPerBank: z.number().int().positive(),
  maxBanks: z.number().int().positive(),
  maxContinuousC: finitePositive,
  price: finiteNonNegative,
  bduPrice: finiteNonNegative,
  confidence: z.enum(["confirmed", "indicative", "estimated"]),
  governance: itemGovernanceSchema,
}).strict();

export const cableSchema = z.object({
  sizeMm2: finitePositive,
  ampacityA: finitePositive,
  millivoltsPerAmpMeter: finitePositive,
  dcPricePerMeter: finiteNonNegative,
  acPricePerMeter: finiteNonNegative,
}).strict();

export const evChargerSchema = z.object({
  id: z.string().trim().min(1).max(80).regex(/^[a-z0-9.-]+$/),
  brand: z.string().trim().min(1).max(80),
  model: z.string().trim().min(1).max(80),
  type: z.enum(["AC", "DC"]),
  ratedKw: finitePositive,
  ports: finitePositive,
  price: finiteNonNegative,
  confidence: z.enum(["confirmed", "indicative", "estimated"]),
  governance: itemGovernanceSchema.optional(),
}).strict();

export const costBookSchema = z.object({
  currency: z.string().trim().regex(/^[A-Z]{3}$/),
  region: z.string().trim().regex(/^[A-Z]{2}$/),
  source: z.string().trim().min(1),
  mountingPerKwp: finiteNonNegative,
  mc4PerKwp: finiteNonNegative,
  dcCombinerPerInverter: finiteNonNegative,
  dcSpdPerInverter: finiteNonNegative,
  acDistributionBoard: finiteNonNegative,
  mccbPerInverter: finiteNonNegative,
  acSpd: finiteNonNegative,
  earthing: finiteNonNegative,
  containment: finiteNonNegative,
  batteryRackPerBank: finiteNonNegative,
  batteryFusePerBank: finiteNonNegative,
  batteryConnectorPerBank: finiteNonNegative,
  dcIsolatorPerInverter: finiteNonNegative,
  monitoringDonglePerInverter: finiteNonNegative,
  transport: finiteNonNegative,
  permittingPerSystem: finiteNonNegative,
  fireAndSafetyPerSystem: finiteNonNegative,
  civilWorksPerSystem: finiteNonNegative,
  generatorIntegrationPerSystem: finiteNonNegative,
  commissioningPerSystem: finiteNonNegative,
  installationFrac: z.number().finite().min(0).max(1),
  vatFrac: z.number().finite().min(0).max(1),
}).strict();

export const governedSizingCatalogSchema = z.object({
  version: z.string().trim().min(1).max(120),
  source: z.string().trim().min(1).max(240),
  governance: catalogGovernanceSchema,
  panels: z.array(panelSchema).min(1),
  inverters: z.array(inverterSchema).min(1),
  batteries: z.array(batterySchema).min(1),
  cables: z.array(cableSchema).min(1),
  evChargers: z.array(evChargerSchema).default([]),
  costBook: costBookSchema,
}).strict().superRefine((catalog, context) => {
  const ids = [
    ...catalog.panels.map((item) => item.id),
    ...catalog.inverters.map((item) => item.id),
    ...catalog.batteries.map((item) => item.id),
    ...catalog.evChargers.map((item) => item.id),
  ];
  const duplicate = ids.find((id, index) => ids.indexOf(id) !== index);
  if (duplicate) {
    context.addIssue({
      code: "custom",
      path: ["panels"],
      message: `Component id ${duplicate} is duplicated.`,
    });
  }
  if (catalog.governance.sourceRevision !== catalog.version) {
    context.addIssue({
      code: "custom",
      path: ["governance", "sourceRevision"],
      message: "sourceRevision must match catalog version.",
    });
  }
});

export function parseGovernedSizingCatalog(input: unknown): SizingCatalog {
  return governedSizingCatalogSchema.parse(input) as SizingCatalog;
}

/**
 * Reads legacy catalog rows without pretending that they have completed a
 * governance review. New imports must use parseGovernedSizingCatalog instead.
 */
export function normalizeStoredSizingCatalog(input: {
  version: string;
  source: string;
  governance: unknown;
  panels: unknown;
  inverters: unknown;
  batteries: unknown;
  cables: unknown;
  evChargers?: unknown;
  costBook: unknown;
}): SizingCatalog {
  const legacyGovernance: CatalogGovernance = {
    reviewStatus: "draft",
    effectiveFrom: "1970-01-01",
    reviewedAt: null,
    sourceTitle: input.source,
    sourceUrl: null,
    sourceRevision: input.version,
    notes: "Legacy catalog row. Re-import through the governed catalog workflow before procurement.",
  };
  const governance = catalogGovernanceSchema.safeParse(input.governance);
  const itemFallback = {
    lifecycleStatus: "quote-required" as const,
    referenceUrl: null,
    replacedById: null,
  };
  const addGovernance = (items: unknown) =>
    Array.isArray(items)
      ? items.map((item) => ({
          ...(typeof item === "object" && item !== null ? item : {}),
          governance:
            typeof item === "object" && item !== null && "governance" in item
              ? item.governance
              : itemFallback,
        }))
      : items;

  let evChargers = addGovernance(input.evChargers);
  if (input.evChargers === undefined || (Array.isArray(evChargers) && evChargers.length === 0)) {
    evChargers = DEFAULT_SIZING_CATALOG.evChargers;
  }

  return parseGovernedSizingCatalog({
    ...input,
    governance: governance.success ? governance.data : legacyGovernance,
    panels: addGovernance(input.panels),
    inverters: addGovernance(input.inverters),
    batteries: addGovernance(input.batteries),
    evChargers,
  });
}

export function fallbackSizingCatalog(): SizingCatalog {
  return DEFAULT_SIZING_CATALOG;
}

/**
 * Shape an exported catalog snapshot must have before it can be applied
 * over the live row.
 *
 * Deliberately narrower than `governedSizingCatalogSchema`: a snapshot
 * supplies component and cost data only. The row's version, source, and
 * governance describe the catalog the application is serving, not the
 * file being restored, so they are not read from the file.
 */
export const importedSizingCatalogSchema = z.object({
  version: z.string().trim().min(1).optional(),
  panels: z.array(panelSchema).min(1),
  inverters: z.array(inverterSchema).min(1),
  batteries: z.array(batterySchema).min(1),
  cables: z.array(cableSchema).min(1),
  evChargers: z.array(evChargerSchema).default([]),
  costBook: costBookSchema,
});
