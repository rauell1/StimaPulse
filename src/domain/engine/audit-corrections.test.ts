import { describe, expect, it } from "vitest";
import type { PreviewInputs } from "../schema";
import { runPreview } from ".";
import { runDispatch } from "./dispatch";
import { baseFixture } from "./fixtures";
import type { SolarHour } from "./solar";

/**
 * Regression tests for the calculation audit corrections. Every expected
 * value is derived by hand in the comment beside it, from the physics and
 * finance definitions, not captured from the engine's output.
 */

const KE_PSH = [5.32, 6.07, 5.96, 5.02, 4.32, 3.73, 3.47, 4.39, 5.2, 5.15, 4.71, 5.54];
const flat = (kw: number) => new Array<number>(24).fill(kw);
const solarAt = (kwByHour: Record<number, number>): SolarHour[] =>
  Array.from({ length: 24 }, (_, hour) => ({ irradianceWm2: 0, acKw: kwByHour[hour] ?? 0, clippedKw: 0 }));

/** A lossless, linear PV model: daily AC energy = dcKwp x peak sun hours. */
function linearPv(inputs: PreviewInputs, dcKwp: number): PreviewInputs {
  return {
    ...inputs,
    pv: { ...inputs.pv, dcKwp, gammaFracPerC: 0, soilingLossFrac: 0, otherLossFrac: 0, degradationFracPerYear: 0 },
    inverter: { acKw: 1000, efficiencyFrac: 1 },
  };
}

function flatTariff(inputs: PreviewInputs, priceMinor: number): PreviewInputs {
  return { ...inputs, tariff: { ...inputs.tariff, windows: [{ startHour: 0, endHour: 24, pricePerKwhMinor: priceMinor }] } };
}

describe("periodic representative day (the opening charge is not free energy)", () => {
  // Load 1 kW all day (24 kWh). Solar 6 kW in hours 10 and 11 (12 kWh), so
  // 5 kW of surplus in each. Battery 10 kWh usable, no reserve, 10 kW limits,
  // opening guess 50%. Grid available, no export, one flat price.
  function day(roundTripEffFrac: number, socMode: "periodic" | "chronological") {
    const inputs = flatTariff(baseFixture(), 2500);
    inputs.loadKwByHour = flat(1);
    inputs.battery = { usableKwh: 10, maxChargeKw: 10, maxDischargeKw: 10, roundTripEffFrac, reserveFrac: 0, initialSocFrac: 0.5 };
    return runDispatch(inputs, solarAt({ 10: 6, 11: 6 }), flat(0), 0, socMode);
  }

  it("lossless: imports 12 kWh/day once the day repeats", () => {
    // Whatever the opening charge s <= 10, hours 0-9 drain it, hours 10-11
    // refill to min(10, ...) = 10, and hours 12-23 need 12 kWh, so the day
    // closes empty: the only repeating opening charge is 0.
    // Imports: hours 0-9 = 10 kWh, hours 22-23 = 2 kWh -> 12 kWh.
    const { hours, summary } = day(1, "periodic");
    expect(summary.gridImportKwhDay).toBeCloseTo(12, 6);
    expect(summary.batteryThroughputKwhDay).toBeCloseTo(20, 6); // 10 in + 10 out
    expect(hours[23].socFrac).toBeCloseTo(0, 6);
    // The old chronological day opened at 5 kWh and used it for free:
    // imports 5 (hours 5-9) + 2 = 7 kWh, understating imports by 5 kWh/day.
    expect(day(1, "chronological").summary.gridImportKwhDay).toBeCloseTo(7, 6);
  });

  it("with losses: 81% round trip (90% each way)", () => {
    // Opening charge 0 (same argument). Charging 5 kW AC stores 4.5 kWh per
    // hour -> 9.0 kWh. Discharging delivers 9.0 x 0.9 = 8.1 kWh AC against
    // the 12 kWh evening/night need, so 3.9 kWh is imported after hour 12.
    // Imports: 10 (hours 0-9) + 3.9 = 13.9 kWh/day.
    const { summary } = day(0.81, "periodic");
    expect(summary.gridImportKwhDay).toBeCloseTo(13.9, 6);
  });
});

describe("annual money uses all twelve months", () => {
  // Lossless linear PV of 10 kWp, constant 50 kW load (all solar is used on
  // site), flat price 2,000 minor/kWh, no battery. Daily saving in month m =
  // 10 x PSH_m x 2,000. Year-1 saving = 10 x 2,000 x sum(days_m x PSH_m)
  // = 20,000 x 1,788.41 = 35,768,200 minor.
  function inputsFor(month: number, cloud: number): PreviewInputs {
    let inputs = linearPv(baseFixture(), 10);
    inputs = flatTariff(inputs, 2000);
    inputs.loadKwByHour = flat(50);
    inputs.battery = { ...inputs.battery, usableKwh: 0, maxChargeKw: 0, maxDischargeKw: 0 };
    inputs.financial = { ...inputs.financial, tariffEscalationFracPerYear: 0 };
    inputs.solarResource = { ...inputs.solarResource, month, peakSunHours: KE_PSH[month - 1], monthlyPeakSunHours: KE_PSH, monthlyAmbientTempC: flat(25).slice(0, 12) };
    inputs.cloudFactorByHour = flat(cloud);
    return inputs;
  }

  it("prices the year from the monthly profile weighted by days", () => {
    expect(runPreview(inputsFor(6, 1)).financial.savingsYear1Minor).toBe(35_768_200);
  });

  it("does not depend on the illustrated month", () => {
    // June (3.73 h) and February (6.07 h) previously gave savings 24% low
    // and 24% high; both must now give the whole-year figure.
    expect(runPreview(inputsFor(2, 1)).financial.savingsYear1Minor).toBe(35_768_200);
  });

  it("ignores the illustrated day's cloud factor (sunshine values already include cloud)", () => {
    const cloudy = runPreview(inputsFor(6, 0.5));
    expect(cloudy.financial.savingsYear1Minor).toBe(35_768_200);
    // The illustrated day itself still shows the cloud: 10 x 3.73 x 0.5.
    expect(cloudy.dispatch.solarKwhDay).toBeCloseTo(18.65, 9);
  });
});

describe("LCOE divides by solar energy that does useful work", () => {
  // Lossless linear PV 10 kWp, constant 5 sun hours -> 50 kWh/day. One-year
  // analysis, no discounting, no O&M, capex 36,500,000 minor. LCOE =
  // capex / (useful kWh/day x 365).
  function lcoe(load: number, exportAllowed: boolean, exportPrice: number | null) {
    let inputs = linearPv(baseFixture(), 10);
    inputs = flatTariff(inputs, 2000);
    inputs.solarResource = { ...inputs.solarResource, peakSunHours: 5 };
    inputs.loadKwByHour = flat(load);
    inputs.battery = { ...inputs.battery, usableKwh: 0, maxChargeKw: 0, maxDischargeKw: 0 };
    inputs.grid = { ...inputs.grid, exportAllowed };
    inputs.tariff = { ...inputs.tariff, exportPricePerKwhMinor: exportPrice };
    inputs.financial = { ...inputs.financial, capexMinor: 36_500_000, omPerYearMinor: 0, discountRateFrac: 0, analysisYears: 1, replacements: [] };
    return runPreview(inputs).financial.lcoeMinorPerKwh;
  }

  it("all solar used on site: 36,500,000 / (50 x 365) = 2,000", () => {
    expect(lcoe(100, false, null)).toBeCloseTo(2000, 9);
  });
  it("all solar exported for a credit counts as useful: 2,000", () => {
    expect(lcoe(0, true, 500)).toBeCloseTo(2000, 9);
  });
  it("all solar curtailed or exported without credit: no LCOE", () => {
    expect(lcoe(0, false, null)).toBeNull();
    expect(lcoe(0, true, null)).toBeNull();
  });
});

describe("demand charges count in savings", () => {
  // Load 10 kW in hours 10-13 and 1 kW otherwise. Lossless linear PV 20 kWp
  // at 6 sun hours: hour 10 gets 20 x 6 x sin²(67.5°)/6 = 17.07 kW, and hours
  // 11-13 more, so the midday peak is fully covered. Baseline peak 10 kW,
  // system peak 1 kW (night). At 1,000 minor per kW-month the yearly saving
  // grows by (10 - 1) x 1,000 x 12 = 108,000 minor.
  function savings(rate: number | undefined) {
    let inputs = linearPv(baseFixture(), 20);
    inputs = flatTariff(inputs, 2000);
    inputs.solarResource = { ...inputs.solarResource, peakSunHours: 6 };
    inputs.loadKwByHour = Array.from({ length: 24 }, (_, h) => (h >= 10 && h < 14 ? 10 : 1));
    inputs.battery = { ...inputs.battery, usableKwh: 0, maxChargeKw: 0, maxDischargeKw: 0 };
    inputs.financial = { ...inputs.financial, tariffEscalationFracPerYear: 0 };
    inputs.tariff = { ...inputs.tariff, demandChargePerKwMinor: rate };
    return runPreview(inputs).financial.savingsYear1Minor;
  }

  it("adds the shaved peak times the rate, every month", () => {
    expect(savings(1000) - savings(undefined)).toBeCloseTo(108_000, -1);
  });
});

describe("scheduled outages: battery holds charge and serves the essential load", () => {
  // Load 2 kW all day, essential 1 kW, outage hours 20-21. Solar 12 kW in
  // hours 10-11 (10 kW surplus each). Battery 10 kWh, lossless, no reserve.
  // One flat price, so no peak-tariff holding interferes.
  function outageDay(essential: number | undefined) {
    const inputs = flatTariff(baseFixture(), 2500);
    inputs.loadKwByHour = flat(2);
    inputs.battery = { usableKwh: 10, maxChargeKw: 10, maxDischargeKw: 10, roundTripEffFrac: 1, reserveFrac: 0, initialSocFrac: 0.5 };
    inputs.grid = { ...inputs.grid, outageHours: [20, 21], outageEssentialLoadKw: essential };
    return runDispatch(inputs, solarAt({ 10: 12, 11: 12 }), flat(0), 0);
  }

  it("keeps 2 kWh for the outage, sheds the non-essential 1 kW, leaves nothing unserved", () => {
    // Battery fills to 10 kWh at hour 10 (10 kWh curtailed at hour 11).
    // It keeps 1 kW x 2 h = 2 kWh for the outage, so it serves 8 kWh in
    // hours 12-15, the grid serves 16-19, and the battery serves the
    // essential 1 kW in hours 20-21. Shed: 1 kW x 2 h = 2 kWh.
    // Imports: hours 0-9 (20) + 16-19 (8) + 22-23 (4) = 32 kWh.
    const { summary } = outageDay(1);
    expect(summary.unservedKwhDay).toBeCloseTo(0, 6);
    expect(summary.shedKwhDay).toBeCloseTo(2, 6);
    expect(summary.gridImportKwhDay).toBeCloseTo(32, 6);
    expect(summary.curtailedKwhDay).toBeCloseTo(10, 6);
  });

  it("without an essential load the whole 2 kW is carried through the outage", () => {
    // Hold 2 kW x 2 h = 4 kWh: serve 6 kWh in hours 12-14, import 15-19
    // (10 kWh), battery serves hours 20-21. Imports 20 + 10 + 4 = 34 kWh.
    const { summary } = outageDay(undefined);
    expect(summary.unservedKwhDay).toBeCloseTo(0, 6);
    expect(summary.shedKwhDay).toBeCloseTo(0, 6);
    expect(summary.gridImportKwhDay).toBeCloseTo(34, 6);
  });
});
