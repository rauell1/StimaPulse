import { describe, expect, it } from "vitest";
import { EPRA_KPLC_CI1_TOU, EPRA_KPLC_DC2, computeAllInRate } from "@/domain/tariffs";
import { solarResourceFor } from "@/domain/solar-resource";
import { ESTIMATE_ASSUMPTIONS, estimateSolar, kwhFromBill, type EstimateInput } from "./solar-estimate";
import { tariffRates } from "./solar-estimate-rates";

const psh = solarResourceFor("KE").monthlyPeakSunHours;
const home: EstimateInput = { monthlyKwh: 300, daytimeSharePct: 50, essentialKw: 0, backupHours: 0, evType: "car", evCount: 0, evDailyKm: 0, evChargesInDaytime: true, coveragePct: 100 };

describe("public solar estimate", () => {
  it("uses all-in rates and splits time-of-use tariffs by solar hours", () => {
    const flat = tariffRates(EPRA_KPLC_DC2);
    expect(flat.averageMinor).toBe(computeAllInRate(1857, EPRA_KPLC_DC2.structure.surcharges!));
    expect(flat.solarHoursMinor).toBe(flat.averageMinor);
    const tou = tariffRates(EPRA_KPLC_CI1_TOU);
    expect(tou.solarHoursMinor).toBe(computeAllInRate(1344, EPRA_KPLC_CI1_TOU.structure.surcharges!));
    expect(tou.otherHoursMinor).toBeLessThan(tou.solarHoursMinor);
    expect(kwhFromBill(flat.averageMinor * 3, flat)).toBeCloseTo(300);
  });

  it("sizes the array to daytime use and rounds up to whole panels", () => {
    const estimate = estimateSolar(home, tariffRates(EPRA_KPLC_DC2), psh);
    const average = psh.reduce((a, b) => a + b, 0) / 12;
    const needed = 300 * 12 / 365 * 0.5 / (average * ESTIMATE_ASSUMPTIONS.performanceRatio);
    expect(estimate.panelCount).toBe(Math.ceil(needed * 1000 / ESTIMATE_ASSUMPTIONS.panelWatts));
    expect(estimate.pvKwp).toBeGreaterThanOrEqual(needed);
    expect(estimate.batteryUsableKwh).toBe(0);
    // Without a battery only daytime use is offset, so savings stay at or below half the energy bill.
    expect(estimate.billOffsetPct).toBeLessThanOrEqual(50.0001);
    expect(estimate.annualUsedKwh).toBeLessThanOrEqual(estimate.annualGenerationKwh);
  });

  it("adds backup storage and EV charging energy", () => {
    const estimate = estimateSolar({ ...home, essentialKw: 2, backupHours: 4, evCount: 1, evDailyKm: 50 }, tariffRates(EPRA_KPLC_DC2), psh);
    expect(estimate.batteryUsableKwh).toBe(8);
    expect(estimate.batteryNominalKwh).toBeCloseTo(8 / 0.9);
    expect(estimate.evDailyKwh).toBeCloseTo(50 * 16 / 100 / 0.9);
    expect(estimate.pvKwp).toBeGreaterThan(estimateSolar(home, tariffRates(EPRA_KPLC_DC2), psh).pvKwp);
    expect(estimate.inverterKw).toBeGreaterThanOrEqual(2 * 1.25);
  });

  it("reports payback only from a supplied quote and handles empty or invalid input", () => {
    const rates = tariffRates(EPRA_KPLC_DC2);
    expect(estimateSolar(home, rates, psh).paybackYears).toBeNull();
    const quoted = estimateSolar({ ...home, quotedPriceKes: 300_000 }, rates, psh);
    expect(quoted.paybackYears).toBeCloseTo(300_000 / quoted.annualSavingsKes);
    const empty = estimateSolar({ ...home, monthlyKwh: Number.NaN, daytimeSharePct: -5 }, rates, psh);
    expect(empty).toMatchObject({ pvKwp: 0, panelCount: 0, inverterKw: 0, annualSavingsKes: 0, billOffsetPct: 0 });
  });
});
