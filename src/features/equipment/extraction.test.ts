import { describe, expect, it } from "vitest";
import { groundEquipmentExtraction, extractionRequestSchema } from "./extraction";
const pages = [{ num: 1, text: "DromPower DP-5. Rated AC power 5000 W. Efficiency 98 %. MPPT minimum 200 V. MPPT maximum 100 V. Other model DP-8." }];
const suggestion = (key: string, value: string, unit: string, quote: string, page = 1) => ({ key, value, unit, quote, page });
const ground = (suggestions: unknown[]) => groundEquipmentExtraction({ suggestions, warnings: [] }, "inverter", "DromPower", "DP-5", pages);
describe("reviewed equipment extraction", () => {
  it("converts explicitly quoted units and retains page evidence", () => {
    const result = ground([suggestion("ratedAcKw", "5000", "W", "Rated AC power 5000 W."), suggestion("efficiencyFrac", "98", "%", "Efficiency 98 %.")]);
    expect(result.suggestions.map(s => s.value)).toEqual(["5", "0.98"]);
    expect(result.suggestions[0].page).toBe(1);
  });
  it("withholds invented quotes, numbers, pages and units", () => {
    expect(ground([suggestion("ratedAcKw", "6000", "W", "Rated AC power 5000 W."), suggestion("mpptCount", "2", "count", "Two MPPTs"), suggestion("efficiencyFrac", "98", "%", "Efficiency 98 %.", 2), suggestion("maxPvKwp", "5000", "kVA", "Rated AC power 5000 W.")]).suggestions).toEqual([]);
  });
  it("withholds mismatched model and manufacturer", () => {
    for (const [brand, model] of [["Solis", "DP-5"], ["DromPower", "Missing-model"]]) expect(groundEquipmentExtraction({ suggestions: [suggestion("ratedAcKw", "5000", "W", "Rated AC power 5000 W.")], warnings: [] }, "inverter", brand, model, pages).suggestions).toEqual([]);
  });
  it("does not suggest prices, identity, BMS compatibility or duplicate/conflicting fields", () => {
    expect(ground([suggestion("price", "5000", "W", "Rated AC power 5000 W."), suggestion("brand", "DromPower", "", "DromPower"), suggestion("supportedBmsProtocols", "CAN", "", "CAN"), suggestion("ratedAcKw", "5000", "W", "Rated AC power 5000 W."), suggestion("ratedAcKw", "5000", "W", "Rated AC power 5000 W."), suggestion("mpptMinV", "200", "V", "MPPT minimum 200 V."), suggestion("mpptMaxV", "100", "V", "MPPT maximum 100 V.")]).suggestions).toEqual([]);
  });
  it("requires explicit attestation, exact identity and a valid asset ID", () => {
    const request = { assetId: crypto.randomUUID(), kind: "panel", brand: "External", model: "P500", nonConfidential: true };
    expect(extractionRequestSchema.safeParse(request).success).toBe(true);
    expect(extractionRequestSchema.safeParse({ ...request, nonConfidential: false }).success).toBe(false);
    expect(extractionRequestSchema.safeParse({ ...request, model: "" }).success).toBe(false);
  });
});
