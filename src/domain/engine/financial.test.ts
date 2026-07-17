import { describe, expect, it } from "vitest";
import { irrFrac, npvMinor } from "./financial";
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
    // (-1000, 10, 10) has a real root near -89.5% — mathematically valid,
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

  it("payback, NPV, and IRR are mutually consistent", () => {
    const f = result.financial;
    if (f.simplePaybackYears !== null && f.simplePaybackYears < 20) {
      // A system that pays back within the horizon should have IRR > 0.
      expect(f.irrFrac).not.toBeNull();
      expect(f.irrFrac!).toBeGreaterThan(0);
    }
  });
});
