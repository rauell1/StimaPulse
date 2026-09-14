import { describe, it, expect } from "vitest";
import { projectCashflows, chartScale } from "./project-cashflows";
import { baseFixture } from "./engine/fixtures";
import { runPreview } from "./engine";
import { yieldSensitivity } from "./yield-sensitivity";
describe("shared project finance ledger", () => {
  it("reconciles independent nominal and discounted totals with the engine", () => {
    const input = baseFixture();
    input.financial.omPerYearMinor = 10000;
    input.financial.omEscalationFracPerYear = 0.07;
    input.financial.replacements = [
      { year: 3, costMinor: 500000 },
      { year: 3, costMinor: 200000 },
    ];
    const result = runPreview(input);
    const rows = projectCashflows(
      result.financial.savingsDayMinor,
      input.financial,
      input.pv.degradationFracPerYear,
    );
    let npv = -input.financial.capexMinor;
    let operatingTotal = 0;
    for (let year = 1; year <= input.financial.analysisYears; year++) {
      const gross =
        result.financial.savingsDayMinor *
        365 *
        Math.pow(1 + input.financial.tariffEscalationFracPerYear, year - 1) *
        Math.pow(1 - input.pv.degradationFracPerYear, year - 1);
      const net =
        gross - 10000 * Math.pow(1.07, year - 1) - (year === 3 ? 700000 : 0);
      expect(rows[year].netMinor).toBeCloseTo(net, 5);
      npv += net / Math.pow(1 + input.financial.discountRateFrac, year);
      operatingTotal += net;
    }
    expect(result.financial.npvMinor).toBe(Math.round(npv));
    expect(result.financial.lifetimeSavingsMinor).toBe(
      Math.round(operatingTotal),
    );
    expect(rows.at(-1)!.cumulativeMinor).toBeCloseTo(
      operatingTotal - input.financial.capexMinor,
      5,
    );
  });
  it("keeps replacements out of later years and preserves negative years", () => {
    const f = baseFixture().financial;
    f.analysisYears = 2;
    f.replacements = [
      { year: 2, costMinor: 100000 },
      { year: 3, costMinor: 999999 },
    ];
    const rows = projectCashflows(0, f, 0);
    expect(rows).toHaveLength(3);
    expect(rows[2].replacementMinor).toBe(100000);
    expect(rows[2].netMinor).toBeLessThan(0);
  });
  it("maps all-negative and zero chart series within the plot", () => {
    for (const values of [
      [-100, -50],
      [0, 0],
      [-100, 200],
    ]) {
      const scale = chartScale(values, 148);
      for (const v of [...values, 0]) {
        expect(scale.y(v)).toBeGreaterThanOrEqual(0);
        expect(scale.y(v)).toBeLessThanOrEqual(148);
      }
    }
  });
});
describe("solar sensitivity", () => {
  it("base case equals the financial engine and both alternatives rerun dispatch", () => {
    const input = baseFixture();
    const cases = yieldSensitivity(input);
    expect(cases[1].financial).toEqual(runPreview(input).financial);
    const changed = {
      ...input,
      solarResource: {
        ...input.solarResource,
        peakSunHours: input.solarResource.peakSunHours * 0.9,
      },
    };
    expect(cases[0].financial).toEqual(runPreview(changed).financial);
  });
  it("does not invent savings with no solar and rejects out-of-range resources", () => {
    const input = baseFixture();
    input.pv.dcKwp = 0;
    const cases = yieldSensitivity(input);
    expect(cases[0].financial).toEqual(cases[2].financial);
    input.solarResource.peakSunHours = 14;
    expect(yieldSensitivity(input)[2].financial).toBeNull();
  });
});
