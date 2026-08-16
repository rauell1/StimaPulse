import { describe, expect, it } from "vitest";
import { runPreview } from "./index";
import { baseFixture } from "./fixtures";

function fixture(demandChargePerKwMinor?: number, batteryKwh?: number, dischargeKw?: number) {
  const inputs = baseFixture();
  inputs.grid.exportAllowed = true;
  inputs.tariff.demandChargePerKwMinor = demandChargePerKwMinor;
  if (batteryKwh !== undefined) {
    inputs.battery = {
      ...inputs.battery,
      usableKwh: batteryKwh,
      maxChargeKw: dischargeKw ?? inputs.battery.maxChargeKw,
      maxDischargeKw: dischargeKw ?? inputs.battery.maxDischargeKw,
    };
  }
  return inputs;
}

describe("demand-charge peak tracking", () => {
  it("reports the import peak without battery (baseline) and with it", () => {
    const result = runPreview(fixture());
    expect(result.dispatch.baselinePeakImportKw).toBeGreaterThan(0);
    expect(result.dispatch.peakImportKw).toBeLessThanOrEqual(
      result.dispatch.baselinePeakImportKw,
    );
  });

  it("shaves nothing when there is no battery", () => {
    const result = runPreview(fixture(undefined, 0, 0));
    expect(result.dispatch.peakImportKw).toBeCloseTo(
      result.dispatch.baselinePeakImportKw,
      9,
    );
  });

  it("a larger battery shaves the peak at least as much as a small one", () => {
    const small = runPreview(fixture(undefined, 10, 5));
    const large = runPreview(fixture(undefined, 40, 10));
    const shaved = (r: typeof small) =>
      r.dispatch.baselinePeakImportKw - r.dispatch.peakImportKw;
    expect(shaved(large)).toBeGreaterThanOrEqual(shaved(small));
    expect(shaved(large)).toBeGreaterThan(0);
  });

  it("values the shaved kW at the demand-charge rate", () => {
    const result = runPreview(fixture(400_00, 40, 10)); // 400 currency units/kW
    const shaved = result.dispatch.baselinePeakImportKw - result.dispatch.peakImportKw;
    expect(result.dispatch.demandChargeSavingMonthMinor).toBeCloseTo(
      Math.round(shaved * 400_00),
      6,
    );
    expect(result.dispatch.demandChargeSavingMonthMinor).toBeGreaterThan(0);
    expect(result.dispatch.demandChargeSavingYearMinor).toBe(
      Math.round(shaved * 400_00 * 12),
    );
  });

  it("reports no saving when no demand-charge rate is set", () => {
    const result = runPreview(fixture());
    expect(result.dispatch.demandChargeSavingMonthMinor).toBe(0);
    expect(result.dispatch.demandChargeSavingYearMinor).toBe(0);
  });
});
