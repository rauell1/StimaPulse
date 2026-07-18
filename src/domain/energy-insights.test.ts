import { describe, expect, it } from "vitest";
import { energyInsights } from "./energy-insights";
import type { PreviewResult } from "./schema";

function resultWithFlows(): PreviewResult {
  const hour = { hour: 0, solarAcKw: 8, loadKw: 5, evKw: 0, batteryKw: 2, socFrac: 0.6, gridImportKw: 0, gridExportKw: 0, generatorKw: 0, curtailedKw: 1, unservedKw: 0, priceMinorPerKwh: 0 };
  return {
    hours: [hour, { ...hour, hour: 1, solarAcKw: 0, batteryKw: -2, gridImportKw: 3, curtailedKw: 0 }],
    dispatch: { renewableFrac: 0.7 } as PreviewResult["dispatch"],
    financial: {} as PreviewResult["financial"],
    warnings: [],
    metadata: {} as PreviewResult["metadata"],
  };
}

describe("energyInsights", () => {
  it("separates demand delivery from solar destination without double counting storage", () => {
    const insights = energyInsights(resultWithFlows());
    expect(insights.demandSupply.map((slice) => [slice.label, slice.kwh])).toEqual([
      ["Direct solar", 5], ["Battery delivery", 2], ["Grid import", 3],
    ]);
    expect(insights.solarDestination.map((slice) => [slice.label, slice.kwh])).toEqual([
      ["Used directly", 5], ["Battery charging", 2], ["Curtailed", 1],
    ]);
    expect(insights.demandKwh).toBe(10);
    expect(insights.servedKwh).toBe(10);
  });
});
