import { describe, expect, it } from "vitest";
import { runPreview } from "./index";
import { baseFixture } from "./fixtures";

/** 6 kWp / 5 kW inverter, 20 kWh/day residential load with export enabled. */
function exportFixture(exportLimitKw?: number) {
  const inputs = baseFixture();
  inputs.grid.exportAllowed = true;
  inputs.grid.exportLimitKw = exportLimitKw;
  return inputs;
}

describe("export power cap", () => {
  it("exports freely when no cap is set", () => {
    const result = runPreview(exportFixture());
    expect(result.dispatch.curtailedKwhDay).toBeLessThan(1e-9);
    expect(result.dispatch.gridExportKwhDay).toBeGreaterThan(0);
  });

  it("caps hourly export and curtails the surplus", () => {
    const result = runPreview(exportFixture(0.5));
    expect(result.dispatch.gridExportKwhDay).toBeLessThanOrEqual(0.5 * 24 + 1e-9);
    expect(result.dispatch.curtailedKwhDay).toBeGreaterThan(0);
    // Every export hour respects the cap.
    for (const hour of result.hours) {
      expect(hour.gridExportKw).toBeLessThanOrEqual(0.5 + 1e-9);
    }
  });

  it("reports more curtailment under a tighter cap", () => {
    const tight = runPreview(exportFixture(0.5));
    const loose = runPreview(exportFixture(2));
    expect(tight.dispatch.curtailedKwhDay).toBeGreaterThan(
      loose.dispatch.curtailedKwhDay,
    );
    expect(loose.dispatch.gridExportKwhDay).toBeGreaterThan(
      tight.dispatch.gridExportKwhDay,
    );
  });

  it("stores surplus in the battery before exporting or curtailing", () => {
    const capped = exportFixture(0.5);
    const withBattery = runPreview(capped);
    const withoutBattery = runPreview({
      ...capped,
      battery: { ...capped.battery, usableKwh: 0, maxChargeKw: 0, maxDischargeKw: 0 },
    });
    expect(withoutBattery.dispatch.curtailedKwhDay).toBeGreaterThan(
      withBattery.dispatch.curtailedKwhDay,
    );
    expect(withBattery.dispatch.batteryThroughputKwhDay).toBeGreaterThan(0);
  });

  it("warns about cap curtailment when export is enabled with a limit", () => {
    const result = runPreview(exportFixture(0.5));
    const warning = result.warnings.find((w) => w.code === "curtailment-export-cap");
    expect(warning).toBeDefined();
    expect(warning?.severity).toBe("warning");
    expect(warning?.message).toContain("kW export cap");
  });

  it("does not warn about a cap that never binds", () => {
    const result = runPreview(exportFixture(10));
    expect(result.warnings.some((w) => w.code === "curtailment-export-cap")).toBe(
      false,
    );
  });
});
