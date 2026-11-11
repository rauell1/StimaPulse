import { describe, expect, it } from "vitest";
import { computeSystemCostDayMinor } from "./financial";
import { runAnnualSimulation } from "../annual-engine";
import { ANNUAL_SCHEMA_VERSION, type AnnualSimulationInputs } from "../annual-schema";
import { baseFixture } from "./fixtures";
import type { HourFlow } from "../schema";

function hoursWith(flows: Array<[number, number, number]>): HourFlow[] {
  // [hour, gridImportKw, gridExportKw] at a flat 1000 price.
  return flows.map(([hour, gridImportKw, gridExportKw]) => ({
    hour,
    solarAcKw: 0,
    loadKw: 0,
    evKw: 0,
    batteryKw: 0,
    socFrac: 0,
    gridImportKw,
    gridExportKw,
    generatorKw: 0,
    curtailedKw: 0,
    unservedKw: 0,
    priceMinorPerKwh: 1000,
  }));
}

function inputsWith(netting: "feed-in" | "net-metering") {
  const inputs = baseFixture();
  inputs.tariff.netting = netting;
  inputs.tariff.exportPricePerKwhMinor = 500;
  return inputs;
}

describe("preview export settlement", () => {
  it("feed-in credits every exported kWh independently of imports", () => {
    const cost = computeSystemCostDayMinor(
      inputsWith("feed-in"),
      hoursWith([[0, 10, 4]]),
    );
    expect(cost).toBe(10 * 1000 - 4 * 500); // 8000
  });

  it("net-metering offsets exports against imports before billing", () => {
    const cost = computeSystemCostDayMinor(
      inputsWith("net-metering"),
      hoursWith([[0, 10, 4]]),
    );
    expect(cost).toBe(6 * 1000); // net import billed; no surplus
  });

  it("net-metering credits a surplus export when a price is set", () => {
    const cost = computeSystemCostDayMinor(
      inputsWith("net-metering"),
      hoursWith([[0, 2, 5]]),
    );
    expect(cost).toBe(-3 * 500); // net export credited
  });

  it("feed-in with no export price pays for imports only", () => {
    const inputs = inputsWith("feed-in");
    inputs.tariff.exportPricePerKwhMinor = null;
    const cost = computeSystemCostDayMinor(inputs, hoursWith([[0, 10, 4]]));
    expect(cost).toBe(10 * 1000);
  });
});

function annualExporterFixture(netting: "feed-in" | "net-metering"): AnnualSimulationInputs {
  const count = 8_760;
  return {
    schemaVersion: ANNUAL_SCHEMA_VERSION,
    resolutionMinutes: 60,
    startAt: "2025-01-01T00:00:00+00:00",
    timezone: "Africa/Nairobi",
    currency: "KES",
    series: {
      poaIrradianceWm2: Array.from({ length: count }, (_, index) =>
        index % 24 >= 7 && index % 24 < 17 ? 700 : 0,
      ),
      ambientTempC: new Array(count).fill(25),
      loadKw: new Array(count).fill(1),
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
      usableKwh: 0,
      maxChargeKw: 0,
      maxDischargeKw: 0,
      roundTripEffFrac: 0.9,
      reserveFrac: 0.1,
      initialSocFrac: 0.5,
      calendarFadeFracPerYear: 0,
      warrantedEquivalentCycles: null,
    },
    grid: {
      available: true,
      exportAllowed: true,
      outageIndices: [],
      emissionsKgPerKwh: null,
    },
    tariff: {
      source: "fixture",
      version: "1",
      importPriceMinorPerKwh: new Array(count).fill(2_500),
      exportPriceMinorPerKwh: 500,
      netting,
      demandChargeMinorPerKwByMonth: new Array(12).fill(0),
      fixedChargeMinorPerMonth: 0,
    },
    financial: {
      capexMinor: 1_000_000,
      annualOmMinor: 0,
      analysisYears: 5,
      discountRateFrac: 0.1,
      tariffEscalationFracPerYear: 0,
      replacements: [],
    },
    provenance: {
      weatherSource: "fixture",
      weatherDatasetVersion: "1",
      loadSource: "fixture",
      regionalDataVersions: {},
    },
  };
}

describe("annual export settlement", () => {
  it("feed-in bills imports and credits all exports", () => {
    const result = runAnnualSimulation(annualExporterFixture("feed-in"));
    expect(result.annual.importEnergyCostMinor).toBeGreaterThan(0);
    expect(result.annual.exportCreditMinor).toBeGreaterThan(0);
    // Feed-in: credit = total export energy x rate.
    expect(result.annual.exportCreditMinor).toBeCloseTo(
      result.annual.gridExportKwh * 500,
      3,
    );
  });

  it("net-metering bills nothing when every month is a net exporter, and credits the surplus", () => {
    const result = runAnnualSimulation(annualExporterFixture("net-metering"));
    expect(result.annual.importEnergyCostMinor).toBe(0);
    expect(result.annual.exportCreditMinor).toBeGreaterThan(0);
    // Surplus credited: export minus import, per month.
    expect(result.annual.exportCreditMinor).toBeCloseTo(
      (result.annual.gridExportKwh - result.annual.gridImportKwh) * 500,
      3,
    );
  });

  it("net-metering bills net import in months that are net consumers", () => {
    const fixture = annualExporterFixture("net-metering");
    // Raise the load so the year is a net importer overall.
    fixture.series.loadKw = new Array(8_760).fill(5);
    const result = runAnnualSimulation(fixture);
    expect(result.annual.importEnergyCostMinor).toBeGreaterThan(0);
    expect(result.annual.exportCreditMinor).toBe(0);
  });
});
