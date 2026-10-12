import { z } from "zod";
import { batterySchema, inverterSchema, panelSchema } from "@/domain/sizing/catalog-governance";
import type { BatteryProduct, InverterProduct, PanelProduct, SizingCatalog } from "@/domain/sizing/catalog";

export type EquipmentKind = "inverter" | "panel" | "battery";
export type EquipmentProduct = InverterProduct | PanelProduct | BatteryProduct;
const manufacturer = { brand: z.string().trim().min(1).max(100), model: z.string().trim().min(1).max(200), price: z.number().nonnegative().max(1e12) };
const specification = { profile: true, id: true, confidence: true, governance: true } as const;
const inverter = inverterSchema.omit(specification).extend({
  ...manufacturer, ratedAcKw: z.number().positive().max(100000), maxPvKwp: z.number().positive().max(200000),
  mpptCount: z.number().int().min(1).max(1000), maxParallelUnits: z.number().int().min(1).max(1000),
  pvElectricalSpecs: inverterSchema.shape.pvElectricalSpecs.unwrap(),
  maxMpptInputCurrentA: z.number().positive().max(10000),
  maxMpptShortCircuitCurrentA: z.number().positive().max(10000),
  maxChargeCurrentA: z.number().nonnegative().max(10000),
  supportedBmsProtocols: z.array(z.string().trim().min(1).max(80)).max(20),
}).superRefine((value, ctx) => {
  if (value.maxMpptInputCurrentA > value.maxMpptShortCircuitCurrentA) ctx.addIssue({ code: "custom", path: ["maxMpptShortCircuitCurrentA"], message: "Short-circuit limit must be at least the operating current limit." });
  if (value.batteryClass !== "none" && (!value.batteryVoltageMinV || !value.batteryVoltageMaxV || value.batteryVoltageMinV >= value.batteryVoltageMaxV || value.maxBatteryCurrentA <= 0 || value.maxChargeCurrentA <= 0 || !value.supportedBmsProtocols.length)) ctx.addIssue({ code: "custom", path: ["batteryVoltageMinV"], message: "Battery-capable inverters need a valid voltage window, charge/discharge limits and supported BMS protocols." });
  if (value.architecture === "grid-tied" && value.batteryClass !== "none") ctx.addIssue({ code: "custom", path: ["batteryClass"], message: "Grid-tied profiles must use no battery; use hybrid for storage." });
});
const panel = panelSchema.omit(specification).extend({ ...manufacturer, watts: z.number().positive().max(3000), gammaFracPerC: z.number().negative().gt(-0.02), impA: z.number().positive(), vocTemperatureCoeffFracPerC: panelSchema.shape.vocTemperatureCoeffFracPerC.unwrap() }).superRefine((value, ctx) => {
  if (value.vmpV >= value.vocV || value.impA > value.iscA) ctx.addIssue({ code: "custom", path: ["vmpV"], message: "Vmp must be below Voc and Imp cannot exceed Isc." });
  if (Math.abs(value.vmpV * value.impA - value.watts) > value.watts * 0.1) ctx.addIssue({ code: "custom", path: ["watts"], message: "Watts should agree with Vmp × Imp within 10%. Check the datasheet." });
});
const battery = batterySchema.omit(specification).extend({
  ...manufacturer, minModulesPerBank: z.number().int().min(1).max(1000), maxModulesPerBank: z.number().int().min(1).max(1000),
  maxBanks: z.number().int().min(1).max(1000), maxContinuousC: z.number().positive().max(10),
  chemistry: z.string().trim().min(1).max(80), bmsProtocol: z.string().trim().min(1).max(80),
  usableFraction: z.number().gt(0).lte(1), maxChargeCurrentA: z.number().positive().max(10000),
  maxDischargeCurrentA: z.number().positive().max(10000), roundTripEfficiencyFrac: z.number().gt(0).lte(1),
}).refine(value => value.minModulesPerBank <= value.maxModulesPerBank, { path: ["minModulesPerBank"], message: "Minimum modules cannot exceed maximum modules." });
const envelope = {
  expectedCatalogVersion: z.string().min(1).max(120), revisionOf: z.string().min(1).max(120).nullable(),
  effectiveFrom: z.iso.date(), datasheetUrl: z.union([z.literal(""), z.url().refine(url => url.startsWith("https://"), "Use an HTTPS datasheet URL.")]).default(""),
  datasheetAssetId: z.uuid().nullable().optional(),
};
export const equipmentSubmissionSchema = z.discriminatedUnion("kind", [
  z.object({ ...envelope, kind: z.literal("inverter"), product: inverter }).strict(),
  z.object({ ...envelope, kind: z.literal("panel"), product: panel }).strict(),
  z.object({ ...envelope, kind: z.literal("battery"), product: battery }).strict(),
]).refine(value => Boolean(value.datasheetUrl || value.datasheetAssetId), { path: ["datasheetUrl"], message: "Add a manufacturer datasheet URL or a scanned private attachment." });
export type EquipmentSubmission = z.infer<typeof equipmentSubmissionSchema>;
export function productsFor(catalog: SizingCatalog, kind: EquipmentKind): EquipmentProduct[] {
  return kind === "inverter" ? catalog.inverters : kind === "panel" ? catalog.panels : catalog.batteries;
}
export function latestProfiles(products: EquipmentProduct[]): EquipmentProduct[] {
  return products.filter(product => product.profile && !products.some(other => other.profile?.profileId === product.profile!.profileId && other.profile.revision > product.profile!.revision));
}
/** New IDs preserve exact-model selections and the previous product specifications. */
export function appendEquipmentRevision(catalog: SizingCatalog, submission: EquipmentSubmission, identity: { id: string; profileId: string; at: string }, version: string): SizingCatalog {
  if (submission.expectedCatalogVersion !== catalog.version) throw new Error("Equipment changed. Reload before saving.");
  if (submission.effectiveFrom > identity.at.slice(0, 10)) throw new Error("Future equipment dates are not supported yet. Save when the replacement becomes effective.");
  const products = productsFor(catalog, submission.kind);
  const previous = submission.revisionOf ? products.find(item => item.id === submission.revisionOf) : undefined;
  if (submission.revisionOf && !previous?.profile) throw new Error("That private equipment revision was not found in this workspace.");
  if (previous?.profile && !latestProfiles(products).some(item => item.id === previous.id)) throw new Error("A newer revision exists. Reload and edit the latest revision.");
  if (products.filter(item => item.profile).length >= 500) throw new Error("Equipment revision limit reached. Contact support.");
  const product = { ...submission.product, id: identity.id, confidence: "estimated" as const,
    governance: { lifecycleStatus: "active" as const, referenceUrl: submission.datasheetUrl || null, replacedById: null },
    profile: { profileId: previous?.profile?.profileId ?? identity.profileId, revision: (previous?.profile?.revision ?? 0) + 1,
      effectiveFrom: submission.effectiveFrom, recordedAt: identity.at, specificationStatus: "user-supplied" as const, datasheetUrl: submission.datasheetUrl || null, datasheetAssetId: submission.datasheetAssetId ?? null } };
  return { ...catalog, version, source: "Workspace equipment specifications and catalog budget rates",
    governance: { ...catalog.governance, reviewStatus: "draft", reviewedAt: null, sourceRevision: version, operatorEditedAt: identity.at },
    ...(submission.kind === "inverter" ? { inverters: [...catalog.inverters, product as InverterProduct] } : submission.kind === "panel" ? { panels: [...catalog.panels, product as PanelProduct] } : { batteries: [...catalog.batteries, product as BatteryProduct] }) };
}
