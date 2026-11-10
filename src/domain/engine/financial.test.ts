import { describe, expect, it } from "vitest";
import { computeEpraSurchargeSensitivity, irrFrac, npvMinor } from "./financial";
import { runPreview } from "./index";
import { baseFixture } from "./fixtures";

describe("npvMinor (hand-calculated definitions)", () => {
  it("matches a hand calculation", () => {
    // -1000 + 600/1.1 + 600/1.21 = -1000 + 545.45 + 495.87 = 41.32
    expect(npvMinor([-1000, 600, 600], 0.1)).toBe(41);
  });
  it("is the undiscounted sum at r = 0", () => {
    expect(npvMinor([-1000, 400, 400, 400], 0)).toBe(200);
  });
});

describe("irrFrac (hand-calculated definitions)", () => {
  it("matches the known IRR of a standard cashflow", () => {
    // IRR of (-1000, 500, 500, 500) ≈ 23.375%
    const irr = irrFrac([-1000, 500, 500, 500]);
    expect(irr).not.toBeNull();
    expect(irr!).toBeCloseTo(0.23375, 3);
  });
  it("reports a negative IRR for an investment that loses most of its value", () => {
    // (-1000, 10, 10) has a real root near -89.5% - mathematically valid,
    // and the UI presents negative IRRs as "does not pay back".
    const irr = irrFrac([-1000, 10, 10]);
    expect(irr).not.toBeNull();
    expect(irr!).toBeLessThan(0);
  });
  it("returns null when cashflows never change sign", () => {
    expect(irrFrac([-1000, -10, -10])).toBeNull();
  });
  it("finds a 100% IRR for a double-your-money year", () => {
    expect(irrFrac([-100, 200])!).toBeCloseTo(1.0, 4);
  });
});

describe("financial summary consistency", () => {
  const result = runPreview(baseFixture());

  it("keeps daily and annual quantities coherent", () => {
    // Year-1 savings = daily savings × 365 (no escalation/degradation in y1).
    expect(result.financial.savingsYear1Minor).toBeCloseTo(
      result.financial.savingsDayMinor * 365,
      -2,
    );
  });

  it("never reports CO2 without a supplied emissions factor", () => {
    expect(result.financial.co2AvoidedKgYear).toBeNull();
  });

  it("reports CO2 when a factor is provided", () => {
    const withFactor = runPreview(baseFixture(), { gridKgCo2PerKwh: 0.4 });
    expect(withFactor.financial.co2AvoidedKgYear).not.toBeNull();
    expect(withFactor.financial.co2AvoidedKgYear!).toBeGreaterThan(0);
  });

  it("baseline cost prices demand on the tariff windows", () => {
    // Baseline = Σ demand×price; recompute independently.
    const inputs = baseFixture();
    const expected = Math.round(
      inputs.loadKwByHour.reduce((acc, kw, h) => {
        const price = h >= 18 && h < 22 ? 3500 : 2500;
        return acc + kw * price;
      }, 0),
    );
    expect(result.financial.baselineCostDayMinor).toBe(expected);
  });

  it("computes diesel displacement and avoided CO2 when generator offsets outages", () => {
    const inputs = baseFixture();
    inputs.grid.available = true;
    inputs.grid.outageHours = [12, 13, 14]; // 3-hour daytime outage
    inputs.generator = {
      ratedKw: 50,
      litersPerKwh: 0.3,
      fuelCostPerLMinor: 18000, // 180 KES/L
      co2KgPerL: 2.68,
    };
    const withGen = runPreview(inputs, { gridKgCo2PerKwh: null });
    // In baseline during outage hours (12, 13, 14), demand is high and generator runs.
    // In solar system, solar powers the load so generator runs less or not at all.
    expect(withGen.financial.dieselDisplacedLitersYear).toBeGreaterThan(0);
    expect(withGen.financial.co2AvoidedKgYear).toBeGreaterThan(0);
  });

  it("evaluates EPRA monthly fuel and forex surcharge sensitivity", () => {
    const capex = 10_000_000;
    const baseSavingsYear1 = 2_500_000;
    const cases = computeEpraSurchargeSensitivity(baseSavingsYear1, capex);
    expect(cases).toHaveLength(3);
    const low = cases.find(c => c.scenario === "conservative")!;
    const base = cases.find(c => c.scenario === "baseline")!;
    const high = cases.find(c => c.scenario === "elevated")!;
    expect(low.savingsYear1Minor).toBe(2_250_000);
    expect(base.savingsYear1Minor).toBe(2_500_000);
    expect(high.savingsYear1Minor).toBe(2_875_000);
    expect(high.simplePaybackYears).toBeLessThan(base.simplePaybackYears!);
    expect(base.simplePaybackYears).toBeLessThan(low.simplePaybackYears!);
  });
});



