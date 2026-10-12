import { describe, expect, it } from "vitest";
import { DEFAULT_SIZING_CATALOG, type SizingCatalog } from "@/domain/sizing/catalog";
import { DEFAULT_SIZING_REQUEST, sizeSystem } from "@/domain/sizing";
import { defaultDraft, draftToPreviewInputs, normalizePlanDraft } from "@/features/workspace/plan-draft";
import { runMultiDay } from "@/features/workspace/multi-day";
import { appendEquipmentRevision, equipmentSubmissionSchema, latestProfiles } from "./profiles";
const identity = { id: "private-inverter-1", profileId: "00000000-0000-4000-8000-000000000001", at: "2026-10-12T10:00:00.000Z" };
const inverterProduct = { brand: "DromPower", model: "DP-8 test fixture", architecture: "hybrid", phase: "1P", batteryClass: "LV", ratedAcKw: 8,
  maxPvKwp: 12, mpptCount: 2, maxBatteryCurrentA: 100, maxChargeCurrentA: 40, batteryVoltageMinV: 40, batteryVoltageMaxV: 60,
  maxParallelUnits: 4, efficiencyFrac: 0.91, price: 150000, maxMpptInputCurrentA: 40, maxMpptShortCircuitCurrentA: 50,
  supportedBmsProtocols: ["fixture-can"], pvElectricalSpecs: { mpptMinV: 80, mpptMaxV: 500, maxDcVoltageV: 600, sourceUrl: "https://example.com/inverter.pdf" } };
function addInverter(catalog: SizingCatalog = DEFAULT_SIZING_CATALOG) {
  return appendEquipmentRevision(catalog, equipmentSubmissionSchema.parse({ kind: "inverter", expectedCatalogVersion: catalog.version, revisionOf: null,
    effectiveFrom: "2026-10-12", datasheetUrl: "https://example.com/inverter.pdf", product: inverterProduct }), identity, "test-equipment-1");
}
describe("private equipment revisions and calculations", () => {
  it("accepts an arbitrary manufacturer without trusting claimed verification or tenancy", () => {
    const catalog = addInverter();
    const product = catalog.inverters.at(-1)!;
    expect(product.brand).toBe("DromPower"); expect(product.confidence).toBe("estimated"); expect(product.profile?.specificationStatus).toBe("user-supplied");
    expect(equipmentSubmissionSchema.safeParse({ kind: "inverter", product: { ...inverterProduct, confidence: "confirmed" } }).success).toBe(false);
  });
  it("requires real PV/current limits and rejects inconsistent voltage ratings", () => {
    const base = { kind: "inverter", expectedCatalogVersion: "v1", revisionOf: null, effectiveFrom: "2026-10-12", datasheetUrl: "https://example.com/spec.pdf" };
    expect(equipmentSubmissionSchema.safeParse({ ...base, product: { ...inverterProduct, pvElectricalSpecs: undefined } }).success).toBe(false);
    expect(equipmentSubmissionSchema.safeParse({ ...base, product: { ...inverterProduct, batteryVoltageMaxV: 30 } }).success).toBe(false);
    expect(equipmentSubmissionSchema.safeParse({ ...base, product: { ...inverterProduct, maxMpptInputCurrentA: 60 } }).success).toBe(false);
  });
  it("keeps old IDs and specifications when a product is revised", () => {
    const first = addInverter();
    const second = appendEquipmentRevision(first, equipmentSubmissionSchema.parse({ kind: "inverter", expectedCatalogVersion: first.version, revisionOf: identity.id,
      effectiveFrom: "2026-10-12", datasheetUrl: "https://example.com/inverter.pdf", product: { ...inverterProduct, efficiencyFrac: 0.95 } }), { ...identity, id: "private-inverter-2" }, "test-equipment-2");
    expect(second.inverters.find(product => product.id === identity.id)?.efficiencyFrac).toBe(0.91);
    expect(latestProfiles(second.inverters).map(product => product.id)).toEqual(["private-inverter-2"]);
    expect(second.inverters.at(-1)?.profile?.revision).toBe(2);
    const submission = equipmentSubmissionSchema.parse({ kind: "inverter", expectedCatalogVersion: second.version, revisionOf: identity.id, effectiveFrom: "2026-10-12", datasheetUrl: "https://example.com/spec.pdf", product: inverterProduct });
    expect(() => appendEquipmentRevision(second, submission, identity, "v3")).toThrow("newer revision");
  });
  it("rejects stale catalog versions and cross-workspace revision IDs", () => {
    const catalog = addInverter();
    const submission = equipmentSubmissionSchema.parse({ kind: "inverter", expectedCatalogVersion: "other-version", revisionOf: identity.id, effectiveFrom: "2026-10-12", datasheetUrl: "https://example.com/spec.pdf", product: inverterProduct });
    expect(() => appendEquipmentRevision(catalog, submission, identity, "v2")).toThrow("Reload");
    expect(() => appendEquipmentRevision(catalog, { ...submission, expectedCatalogVersion: catalog.version, revisionOf: "other-org" }, identity, "v2")).toThrow("not found");
  });
  it("uses an exact selected model and never falls back for a missing or incompatible one", () => {
    const catalog = addInverter();
    const result = sizeSystem({ ...DEFAULT_SIZING_REQUEST, selectedInverterId: identity.id, phase: "1P" }, catalog);
    expect(result.inverter.product.brand).toBe("DromPower");
    expect(() => sizeSystem({ ...DEFAULT_SIZING_REQUEST, selectedInverterId: "missing" }, catalog)).toThrow("unavailable");
    expect(() => sizeSystem({ ...DEFAULT_SIZING_REQUEST, selectedInverterId: identity.id, phase: "3P" }, catalog)).toThrow("site phase");
    expect(sizeSystem(DEFAULT_SIZING_REQUEST, catalog).inverter.product.profile).toBeUndefined();
  });
  it("passes the workspace catalog through preview and the multi-day engine", () => {
    const catalog = addInverter();
    const draft = { ...defaultDraft(), selectedInverterId: identity.id, phase: "1P" as const };
    const inputs = draftToPreviewInputs(draft, { catalog });
    expect(inputs.inverter.efficiencyFrac).toBe(0.91);
    expect(inputs.engineeringSizing?.inverter.product.profile?.revision).toBe(1);
    expect(inputs.regionalDataVersions.equipmentCatalog).toBe(catalog.version);
    expect(runMultiDay(draft, catalog, 2).days).toBe(2);
    expect(() => draftToPreviewInputs(draft)).toThrow("unavailable");
  });
  it("does not claim a successful MPPT/BMS check with missing specifications", () => {
    const result = sizeSystem(DEFAULT_SIZING_REQUEST);
    expect(result.equipmentCompatibility?.some(check => check.status === "not-assessed" && check.message.includes("MPPT"))).toBe(true);
  });
  it("rejects excessive installed PV and incompatible battery communications before preview", () => {
    const catalog = addInverter();
    const draft = { ...defaultDraft(), selectedInverterId: identity.id, selectedPanelId: catalog.panels[0]!.id, installedPanelCount: 10000 };
    expect(() => draftToPreviewInputs(draft, { catalog })).toThrow("compatibility failed");
    const incompatible = { ...catalog, batteries: catalog.batteries.map(product => ({ ...product, bmsProtocol: "different-can" })) };
    expect(() => draftToPreviewInputs({ ...defaultDraft(), selectedInverterId: identity.id }, { catalog: incompatible })).toThrow("compatibility failed");
  });
  it("preserves exact selections and installed quantities through draft serialization", () => {
    const draft = { ...defaultDraft(), selectedInverterId: identity.id, selectedPanelId: DEFAULT_SIZING_CATALOG.panels[0]!.id, installedInverterUnits: 2, installedPanelCount: 24, installedPanelsPerString: 12 };
    expect(normalizePlanDraft(JSON.parse(JSON.stringify(draft)))).toMatchObject({ selectedInverterId: identity.id, installedPanelCount: 24 });
    const result = sizeSystem({ ...DEFAULT_SIZING_REQUEST, selectedInverterId: identity.id, selectedPanelId: DEFAULT_SIZING_CATALOG.panels[0]!.id, installedInverterUnits: 2, installedPanelCount: 24, installedPanelsPerString: 12 }, addInverter());
    expect(result.inverter.units).toBe(2); expect(result.pv.panelCount).toBe(24); expect(result.pv.panelsPerString).toBe(12);
  });
});
it("uses battery usable capacity, charge/discharge limits and efficiency from the selected profile", () => {
  let catalog = addInverter();
  const battery = equipmentSubmissionSchema.parse({ kind: "battery", expectedCatalogVersion: catalog.version, revisionOf: null, effectiveFrom: "2026-10-12", datasheetUrl: "https://example.com/battery.pdf",
    product: { brand: "Customer battery", model: "LFP fixture", batteryClass: "LV", moduleKwh: 5.12, moduleVoltageV: 51.2, minModulesPerBank: 1, maxModulesPerBank: 8, maxBanks: 2, maxContinuousC: 1, price: 90000, bduPrice: 0,
      chemistry: "LFP", bmsProtocol: "fixture-can", usableFraction: 0.8, maxChargeCurrentA: 20, maxDischargeCurrentA: 10, roundTripEfficiencyFrac: 0.8 } });
  catalog = appendEquipmentRevision(catalog, battery, { ...identity, id: "private-battery-1", profileId: "00000000-0000-4000-8000-000000000002" }, "test-equipment-2");
  const draft = { ...defaultDraft(), selectedInverterId: identity.id, selectedBatteryId: "private-battery-1", installedBatteryBanks: 1, installedBatteryModulesPerBank: 4 };
  const inputs = draftToPreviewInputs(draft, { catalog });
  expect(inputs.battery.usableKwh).toBeCloseTo(20.48 * 0.8, 2);
  expect(inputs.battery.maxChargeKw).toBeCloseTo(51.2 * 20 / 1000, 2);
  expect(inputs.battery.maxDischargeKw).toBeCloseTo(51.2 * 10 / 1000 * Math.sqrt(0.8), 2);
  expect(inputs.battery.roundTripEffFrac).toBe(0.8);
  expect(inputs.engineeringSizing?.equipmentCompatibility?.find(check => check.message.includes("BMS"))?.status).toBe("pass");
  const wrongVoltage = { ...catalog, batteries: catalog.batteries.map(product => product.id === "private-battery-1" ? { ...product, moduleVoltageV: 70 } : product) };
  expect(() => draftToPreviewInputs(draft, { catalog: wrongVoltage })).toThrow("bank limit");
});
it("uses the selected panel coefficient and detects excessive MPPT current", () => {
  let catalog = addInverter();
  const panel = equipmentSubmissionSchema.parse({ kind: "panel", expectedCatalogVersion: catalog.version, revisionOf: null, effectiveFrom: "2026-10-12", datasheetUrl: "https://example.com/panel.pdf",
    product: { brand: "Customer panel", model: "500W fixture", watts: 500, vmpV: 40, vocV: 48, impA: 12.5, iscA: 14, gammaFracPerC: -0.004, vocTemperatureCoeffFracPerC: -0.0028, price: 10000 } });
  catalog = appendEquipmentRevision(catalog, panel, { ...identity, id: "private-panel-1", profileId: "00000000-0000-4000-8000-000000000003" }, "test-equipment-2");
  const draft = { ...defaultDraft(), selectedInverterId: identity.id, selectedPanelId: "private-panel-1", installedPanelCount: 20, installedPanelsPerString: 10 };
  expect(draftToPreviewInputs(draft, { catalog }).pv.gammaFracPerC).toBe(-0.004);
  const limited = { ...catalog, inverters: catalog.inverters.map(product => product.id === identity.id ? { ...product, maxMpptInputCurrentA: 10 } : product) };
  expect(() => draftToPreviewInputs(draft, { catalog: limited })).toThrow("compatibility failed");
});
