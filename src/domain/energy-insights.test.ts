import { describe, expect, it } from "vitest";
import { energyInsights, solarDisposition } from "./energy-insights";
import type { PreviewResult } from "./schema";

function resultWithFlows(): PreviewResult {
  const hour = { hour: 0, solarAcKw: 8, loadKw: 5, evKw: 0, batteryKw: 2, socFrac: 0.6, gridImportKw: 0, gridExportKw: 0, generatorKw: 0, curtailedKw: 1, unservedKw: 0, priceMinorPerKwh: 0 };
  return {
    hours: [hour, { ...hour, hour: 1, solarAcKw: 0, batteryKw: -2, gridImportKw: 3, curtailedKw: 0 }],
    dispatch: {
      solarKwhDay: 8,
      clippedKwhDay: 1.5,
      renewableFrac: 0.7,
    } as unknown as PreviewResult["dispatch"],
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

describe("solarDisposition", () => {
  it("accounts for every kWh the array produces: clipped, used, stored, exported, curtailed", () => {
    const result = resultWithFlows();
    // The flows: 8 AC + 1.5 clipping = 9.5 DC generated; 5 direct, 2 battery,
    // 1 curtailed (cap) - the remaining 0 AC export from the two hours.
    const disposition = solarDisposition(result, 2);
    expect(disposition.generatedDcKwh).toBeCloseTo(9.5, 6);
    expect(disposition.clippedKwh).toBeCloseTo(1.5, 6);
    expect(disposition.usedDirectlyKwh).toBeCloseTo(5, 6);
    expect(disposition.batteryKwh).toBeCloseTo(2, 6);
    expect(disposition.curtailedKwh).toBeCloseTo(1, 6);
    expect(disposition.exportedKwh).toBeCloseTo(0, 6);
    expect(disposition.exportLimitKw).toBe(2);
    // Clipping + AC destinations account for all generated DC energy.
    expect(
      disposition.clippedKwh +
        disposition.usedDirectlyKwh +
        disposition.batteryKwh +
        disposition.exportedKwh +
        disposition.curtailedKwh,
    ).toBeCloseTo(disposition.generatedDcKwh, 6);
  });

  it("reports no cap when the grid allows unlimited export", () => {
    const disposition = solarDisposition(resultWithFlows());
    expect(disposition.exportLimitKw).toBeNull();
  });
});
