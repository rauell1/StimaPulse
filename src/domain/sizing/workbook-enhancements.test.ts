import { describe, it, expect } from "vitest";
import { sizeSystem, DEFAULT_SIZING_REQUEST } from ".";
import { DEFAULT_SIZING_CATALOG } from "./catalog";
import { sizeMicroinverterSystem, type MicroinverterRequest } from "./microinverter";
import { defaultDraft, draftToSizingRequest, planDraftSchema } from "@/features/workspace/plan-draft";

describe("workbook battery and quotation enhancements", () => {
  it("keeps recharge unassessed without daytime load", () => {
    expect(sizeSystem(DEFAULT_SIZING_REQUEST).batteryPerformance?.rechargeStatus).toBe("not-assessed");
  });
  it("accounts for daytime load and conversion loss rather than claiming no-load recharge", () => {
    const clear = sizeSystem({ ...DEFAULT_SIZING_REQUEST, solarHours: 5, daytimeLoadKw: 0 });
    const busy = sizeSystem({ ...DEFAULT_SIZING_REQUEST, solarHours: 5, daytimeLoadKw: 100 });
    expect(clear.batteryPerformance?.rechargeHours).toBeGreaterThan(0);
    expect(busy.batteryPerformance?.rechargeStatus).toBe("no-surplus");
    expect(busy.batteryPerformance?.rechargeHours).toBeNull();
    expect(busy.warnings.some(w => w.includes("cannot refill"))).toBe(true);
  });
  it("accepts a zero-sun month and reports insufficient recharge", () => {
    const result = sizeSystem({ ...DEFAULT_SIZING_REQUEST, solarHours: 0, daytimeLoadKw: 0 });
    expect(result.batteryPerformance?.rechargeStatus).toBe("insufficient");
  });
  it("flags battery power independently of capacity and respects calendar life for zero cycling", () => {
    const catalog = structuredClone(DEFAULT_SIZING_CATALOG);
    catalog.batteries.forEach(b => { b.maxContinuousC = 0.001; });
    const result = sizeSystem({ ...DEFAULT_SIZING_REQUEST, batteryRatedCycles: 6000, batteryCyclesPerDay: 0, batteryCalendarYears: 10 }, catalog);
    expect(result.batteryPerformance?.autonomySufficient).toBe(true);
    expect(result.batteryPerformance?.powerSufficient).toBe(false);
    expect(result.batteryPerformance?.replacementYear).toBe(10);
  });
  it("grid-tied backup requests remain visibly unmet", () => {
    const result = sizeSystem({ ...DEFAULT_SIZING_REQUEST, architecture: "grid-tied" });
    expect(result.batteryPerformance?.powerSufficient).toBe(false);
    expect(result.batteryPerformance?.autonomySufficient).toBe(false);
    expect(result.batteryPerformance?.rechargeStatus).toBe("not-applicable");
  });
  it("prices installed additional scope exactly once and excludes optional allowances", () => {
    const base = sizeSystem({ ...DEFAULT_SIZING_REQUEST, quotationVatFrac: 0 });
    const result = sizeSystem({ ...DEFAULT_SIZING_REQUEST, quotationVatFrac: 0, quotationExtras: [{ id: "fence", description: "Fence", quantity: 2, unit: "m", unitPrice: 500, source: "Supplier quote", confidence: "confirmed", effectiveFrom: "2026-10-11" }] });
    expect(result.cost.total - base.cost.total).toBe(1000);
    expect(result.bom.lineItems.reduce((sum, item) => sum + item.total, 0)).toBeCloseTo(result.bom.subtotal, 0);
    expect(result.bom.lineItems.find(i => i.itemId === "extra-fence")?.effectiveFrom).toBe("2026-10-11");
    const catalog = structuredClone(DEFAULT_SIZING_CATALOG);
    catalog.costBook.generatorIntegrationPerSystem = 10000;
    catalog.costBook.civilWorksPerSystem = 20000;
    const omitted = sizeSystem({ ...DEFAULT_SIZING_REQUEST, includeGeneratorIntegration: false, includeCivilWorks: false }, catalog);
    const included = sizeSystem(DEFAULT_SIZING_REQUEST, catalog);
    expect(included.cost.total - omitted.cost.total).toBeCloseTo(30000 * (1 + catalog.costBook.installationFrac) * (1 + catalog.costBook.vatFrac), 0);
    expect(omitted.bom.lineItems.find(i => i.itemId === "generator-integration")).toBeUndefined();
  });
  it("preserves options through validation and uses the least sunny month", () => {
    const draft = planDraftSchema.parse({ ...defaultDraft(), daytimeLoadKw: 3, siteEnvironment: "coastal", monthlyPeakSunHours: [2,3,4,5,6,5,4,3,4,5,6,7] });
    const request = draftToSizingRequest(draft);
    expect(request.solarHours).toBe(2);
    expect(request.daytimeLoadKw).toBe(3);
    expect(sizeSystem(request).warnings.some(w => w.includes("Coastal"))).toBe(true);
  });
  it("rejects nonfinite inputs and malformed additional scope", () => {
    expect(() => sizeSystem({ ...DEFAULT_SIZING_REQUEST, daytimeLoadKw: NaN })).toThrow("Invalid");
    expect(() => sizeSystem({ ...DEFAULT_SIZING_REQUEST, quotationVatFrac: 2 })).toThrow("Invalid");
  });
  it("uses exact absolute voltage separately from MPPT voltage when provided", () => {
    const catalog = structuredClone(DEFAULT_SIZING_CATALOG);
    catalog.inverters.forEach(i => { i.pvElectricalSpecs = { mpptMinV: 90, mpptMaxV: 425, maxDcVoltageV: 500, sourceUrl: "https://example.com/datasheet" }; });
    catalog.panels.forEach(p => { p.vocTemperatureCoeffFracPerC = -0.0029; });
    const result = sizeSystem(DEFAULT_SIZING_REQUEST, catalog);
    expect(result.warnings.some(w => w.includes("family-level"))).toBe(false);
    expect(result.pv.panelsPerString * result.pv.panel.vmpV).toBeLessThanOrEqual(425);
  });
});
const micro: MicroinverterRequest = { targetAcKw: 5.1, model: "Verified model", acWattsPerUnit: 1000, panelsPerUnit: 2, maxUnitsPerBranch: 5, panelWatts: 450, panelVocV: 40, panelVmpV: 33, panelIscA: 10, maxDcVoltageV: 60, mpptMinV: 25, mpptMaxV: 55, maxInputCurrentA: 15, maxPanelWatts: 700, minimumAmbientC: 10, vocTemperatureCoeffFracPerC: -0.0029, panelPrice: 9000, inverterPrice: 24000, installationAndBos: 10000, vatFrac: 0.16 };
describe("separate microinverter architecture", () => {
  it("rounds units/branches and calculates one independent quotation", () => {
    const result = sizeMicroinverterSystem(micro);
    expect(result.units).toBe(6); expect(result.panels).toBe(12); expect(result.branches).toBe(2);
    expect(result.total).toBe((12*9000+6*24000+10000)*1.16);
    expect(result.electricalStatus).toBe("screening-passed");
    expect(result.lineItems).toHaveLength(3);
  });
  it("does not present missing specifications as compatible", () => {
    expect(sizeMicroinverterSystem({ ...micro, maxDcVoltageV: null }).electricalStatus).toBe("not-assessed");
  });
  it("rejects excessive quotation amounts and impractical equipment counts", () => {
    expect(() => sizeMicroinverterSystem({ ...micro, inverterPrice: 1e100 })).toThrow();
    expect(() => sizeMicroinverterSystem({ ...micro, acWattsPerUnit: 1, targetAcKw: 1000 })).toThrow();
  });
  it("flags cold Voc and per-input current violations", () => {
    const result = sizeMicroinverterSystem({ ...micro, maxDcVoltageV: 41, maxInputCurrentA: 5 });
    expect(result.electricalStatus).toBe("review-required"); expect(result.warnings).toHaveLength(2);
  });
});
