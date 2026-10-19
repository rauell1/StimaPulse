import { describe, expect, it } from "vitest";
import { DEFAULT_SIZING_CATALOG as catalog, sizeSystem } from "@/domain/sizing";
import { draftToSizingRequest } from "./plan-draft";
import { classOptions, defaultQuickInputs, estimateInputs, groupQuotation, inverterOptions, questionsFromQuery, quickDraft, quickSavings, reconcileEquipment, runQuickSizing, storageCost } from "./quick-sizing";

describe("quick sizing", () => {
  it("reproduces the sizing workbook's financial case", () => {
    // Workbook defaults: 6.2 kWp, KSh 1,517,321.52 incl. VAT, storage subtotal
    // KSh 162,688.90, battery replaced in year 11, 4.3 kWh/kWp/day, 85%
    // self-consumption, KSh 22.0867/kWh rising 6% a year.
    const result = quickSavings({ pvKwp: 6.2, capex: 1_517_321.5164, storageCost: 162_688.9, replacementYear: 11, yieldKwhPerKwpDay: 4.3, selfUseFrac: 0.85, tariffMajor: 22.0867, escalationFrac: 0.06 });
    expect(result.year1).toBeCloseTo(159_925.13, 1);
    expect(result.paybackYears).toBeCloseTo(7.831, 3);
    expect(result.irr).toBeCloseTo(0.146, 3);
    expect(result.netSavings).toBeCloseTo(8_121_954.79, 0);
  });

  it("reports no payback when savings never repay the cost", () => {
    const result = quickSavings({ pvKwp: 1, capex: 5_000_000, storageCost: 0, replacementYear: null, yieldKwhPerKwpDay: 4.3, selfUseFrac: 0.85, tariffMajor: 20, escalationFrac: 0 });
    expect(result.paybackYears).toBeNull();
  });

  it("sizes a direct-entry system with the chosen inverter, panel and battery", () => {
    const inputs = defaultQuickInputs(catalog, 22);
    const inverter = inverterOptions(catalog, inputs.brand, inputs.inverterClass).find(item => item.ratedAcKw === 5 && item.phase === "1P")!;
    const draft = quickDraft({ ...inputs, inverterId: inverter.id, targetKw: 10 }, catalog);
    const sizing = sizeSystem(draftToSizingRequest(draft), catalog);
    expect(sizing.inverter.product.id).toBe(inverter.id);
    expect(sizing.inverter.units).toBe(2);
    expect(sizing.pv.panel.id).toBe("jinko-620");
    expect(sizing.battery.product?.batteryClass).toBe("LV");
    expect(storageCost(sizing)).toBeGreaterThan(sizing.battery.modules * sizing.battery.product!.price - 1);
    expect(draft.offPeakPriceMajor).toBe(22);
  });

  it("builds grid-tied systems without a battery", () => {
    const inputs = reconcileEquipment({ ...defaultQuickInputs(catalog), brand: "Solis", inverterClass: "Grid-Tied" }, catalog);
    expect(inputs.batteryId).toBeNull();
    const sizing = sizeSystem(draftToSizingRequest(quickDraft(inputs, catalog)), catalog);
    expect(sizing.architecture).toBe("grid-tied");
    expect(sizing.battery.product).toBeNull();
    expect(storageCost(sizing)).toBe(0);
  });

  it("keeps choices on valid catalog items when the brand changes", () => {
    const inputs = reconcileEquipment({ ...defaultQuickInputs(catalog), brand: "Jinko", inverterClass: "HV" }, catalog);
    expect(classOptions(catalog, "Jinko")).toContain(inputs.inverterClass);
    expect(inverterOptions(catalog, "Jinko", inputs.inverterClass).map(item => item.id)).toContain(inputs.inverterId);
  });

  it("gives Home and the full page the same system for the three answers", () => {
    const answers = { kw: 20, backupHours: 4, tariffMajor: 22 };
    const inputs = estimateInputs(catalog, answers);
    const result = runQuickSizing(inputs, catalog);
    if (!("sizing" in result)) throw new Error(result.error);
    expect(result.sizing.inverter.acKw).toBeGreaterThanOrEqual(20);
    expect(result.sizing.inverter.product.id).toBe(inputs.inverterId);
    expect(result.sizing.battery.nameplateKwh).toBeGreaterThan(0);
    expect(result.savings?.paybackYears).toBeGreaterThan(0);
    expect(runQuickSizing(estimateInputs(catalog, answers), catalog)).toEqual(result);
  });

  it("drops the battery when no backup is needed", () => {
    const result = runQuickSizing(estimateInputs(catalog, { kw: 10, backupHours: 0, tariffMajor: 0 }), catalog);
    if (!("sizing" in result)) throw new Error(result.error);
    expect(result.sizing.battery.nameplateKwh).toBe(0);
    expect(result.savings).toBeNull();
  });

  it("only accepts sensible answers from the address bar", () => {
    expect(questionsFromQuery({ kw: "12", backup: "4", tariff: "22.5" })).toEqual({ kw: 12, backupHours: 4, tariffMajor: 22.5 });
    expect(questionsFromQuery({ kw: "12" })).toEqual({ kw: 12, backupHours: 0, tariffMajor: 0 });
    for (const query of [{}, { kw: "0" }, { kw: "abc" }, { kw: "5000" }, { kw: "5", backup: "-1" }, { kw: "5", tariff: "x" }]) expect(questionsFromQuery(query)).toBeNull();
  });

  it("groups the quotation into summary lines that exactly match the total cost", () => {
    const inputs = estimateInputs(catalog, { kw: 10, backupHours: 4, tariffMajor: 22 });
    const result = runQuickSizing(inputs, catalog);
    if (!("sizing" in result)) throw new Error(result.error);
    const groups = groupQuotation(result.sizing);
    expect(groups).toHaveLength(7);
    const sum = groups.reduce((acc, g) => acc + g.amount, 0);
    expect(sum).toBeCloseTo(result.sizing.cost.total, 0);
  });
});
