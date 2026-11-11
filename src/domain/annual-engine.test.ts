import { describe, expect, it } from "vitest";
import { runAnnualSimulation } from "./annual-engine";
import { ANNUAL_SCHEMA_VERSION, type AnnualSimulationInputs } from "./annual-schema";

function annualFixture(resolutionMinutes: 15 | 30 | 60 = 60): AnnualSimulationInputs {
  const count = (365 * 24 * 60) / resolutionMinutes;
  const pointsPerHour = 60 / resolutionMinutes;
  return {
    schemaVersion: ANNUAL_SCHEMA_VERSION,
    resolutionMinutes,
    startAt: "2025-01-01T00:00:00+00:00",
    timezone: "Africa/Nairobi",
    currency: "KES",
    series: {
      poaIrradianceWm2: Array.from({ length: count }, (_, index) => {
        const hour = Math.floor(index / pointsPerHour) % 24;
        return hour >= 7 && hour < 17 ? 700 : 0;
      }),
      ambientTempC: new Array(count).fill(25),
      loadKw: new Array(count).fill(4),
      evKw: new Array(count).fill(0),
    },
    pv: {
      dcKwp: 10,
      gammaFracPerC: -0.0038,
      noctC: 45,
      soilingLossFrac: 0.03,
      otherLossFrac: 0.08,
      incidenceAngleLossFrac: 0,
      availabilityFrac: 0.99,
      degradationFracPerYear: 0.005,
    },
    inverter: { acKw: 8, efficiencyFrac: 0.96 },
    battery: {
      usableKwh: 10,
      maxChargeKw: 5,
      maxDischargeKw: 5,
      roundTripEffFrac: 0.9,
      reserveFrac: 0.1,
      initialSocFrac: 0.5,
      calendarFadeFracPerYear: 0.02,
      warrantedEquivalentCycles: 6_000,
    },
    grid: {
      available: true,
      exportAllowed: false,
      outageIndices: [],
      emissionsKgPerKwh: 0.3,
    },
    tariff: {
      source: "fixture",
      version: "1",
      importPriceMinorPerKwh: new Array(count).fill(2_500),
      exportPriceMinorPerKwh: null,
      netting: "feed-in",
      demandChargeMinorPerKwByMonth: new Array(12).fill(1_000),
      fixedChargeMinorPerMonth: 10_000,
    },
    financial: {
      capexMinor: 10_000_000,
      annualOmMinor: 100_000,
      analysisYears: 20,
      discountRateFrac: 0.1,
      tariffEscalationFracPerYear: 0.03,
      replacements: [{ year: 10, costMinor: 2_000_000 }],
    },
    provenance: {
      weatherSource: "fixture",
      weatherDatasetVersion: "1",
      loadSource: "fixture",
      regionalDataVersions: { tariff: "fixture-1" },
    },
  };
}

describe("annual simulation engine", () => {
  it("runs a chronological 8760 simulation with monthly summaries", () => {
    const result = runAnnualSimulation(annualFixture());
    expect(result.intervals).toHaveLength(8_760);
    expect(result.months).toHaveLength(12);
    expect(result.annual.solarKwh).toBeGreaterThan(0);
    expect(result.annual.gridImportKwh).toBeGreaterThan(0);
    expect(Math.abs(result.annual.conservationResidualKwh)).toBeLessThan(1e-6);
    expect(result.metadata.engineVersion).toBe("2.3.0");
  });

  it("preserves energy conservation at 15-minute resolution", () => {
    const result = runAnnualSimulation(annualFixture(15));
    expect(result.intervals).toHaveLength(35_040);
    expect(Math.abs(result.annual.conservationResidualKwh)).toBeLessThan(1e-6);
  });

  it("tracks chronological outages and unserved energy", () => {
    const fixture = annualFixture();
    fixture.grid.outageIndices = [0, 1, 2];
    fixture.battery.initialSocFrac = 0.1;
    const result = runAnnualSimulation(fixture);
    expect(result.annual.outageHours).toBe(3);
    expect(result.annual.unservedKwh).toBeGreaterThan(0);
  });

  it("rejects incomplete annual series", () => {
    const fixture = annualFixture();
    fixture.series.loadKw.pop();
    expect(() => runAnnualSimulation(fixture)).toThrow(/identical lengths/);
  });

  it("holds charge for scheduled outages and serves only the essential load", () => {
    // Every day: load 2 kW, essential 1 kW, outage 20:00-22:00, solar 12 kW
    // AC in hours 10-11 (given directly), lossless 10 kWh battery, no reserve,
    // no degradation or fade. Per repeating day the battery fills at hour 10,
    // keeps 2 kWh for the outage, serves 8 kWh in hours 12-15 and the
    // essential 1 kW through the outage: nothing unserved, 2 kWh shed per day.
    const base = annualFixture(60);
    const hourOf = (index: number) => (index + 3) % 24; // Nairobi local hour (UTC+3)
    const count = base.series.loadKw.length;
    const solarAcKw = Array.from({ length: count }, (_, index) => (hourOf(index) === 10 || hourOf(index) === 11 ? 12 : 0));
    const result = runAnnualSimulation({
      ...base,
      series: { ...base.series, loadKw: new Array(count).fill(2), solarAcKw },
      pv: { ...base.pv, degradationFracPerYear: 0 },
      inverter: { acKw: 20, efficiencyFrac: 1 },
      battery: { ...base.battery, usableKwh: 10, maxChargeKw: 10, maxDischargeKw: 10, roundTripEffFrac: 1, reserveFrac: 0, calendarFadeFracPerYear: 0, initialSocFrac: 0 },
      grid: { ...base.grid, outageIndices: Array.from({ length: count }, (_, i) => i).filter(i => hourOf(i) === 20 || hourOf(i) === 21), outageEssentialLoadKw: 1 },
    });
    expect(result.annual.unservedKwh).toBeCloseTo(0, 6);
    expect(result.annual.shedKwh).toBeCloseTo(2 * 365, 6);
  });
});

