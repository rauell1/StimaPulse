import { SCHEMA_VERSION, type PreviewInputs, type Tariff } from "../schema";

/**
 * Parity fixtures F1-F12 (docs/V1_FEATURE_PARITY.md). Each fixture is a
 * complete, deterministic input set. Expectations live in fixtures.test.ts
 * with PER-OUTPUT tolerances - no single global tolerance.
 */

import { loadProfileFromDaily, type LoadShapeId } from "../load-profiles";

export function loadProfile(dailyKwh: number, shape: LoadShapeId): number[] {
  return loadProfileFromDaily(dailyKwh, shape);
}

const KES_TOU: Tariff = {
  currency: "KES",
  windows: [
    { startHour: 0, endHour: 18, pricePerKwhMinor: 2500 },
    { startHour: 18, endHour: 22, pricePerKwhMinor: 3500 },
    { startHour: 22, endHour: 24, pricePerKwhMinor: 2500 },
  ],
  exportPricePerKwhMinor: null,
  netting: "feed-in",
  source: "fixture: indicative KE ToU",
  version: "fixture-1",
};

export function baseFixture(): PreviewInputs {
  return {
    schemaVersion: SCHEMA_VERSION,
    site: { countryCode: "KE", timezone: "Africa/Nairobi", currency: "KES" },
    solarResource: {
      peakSunHours: 5.5,
      ambientTempC: 24,
      source: "fixture",
      datasetVersion: "fixture-1",
    },
    pv: {
      dcKwp: 6,
      gammaFracPerC: -0.0038,
      noctC: 45,
      soilingLossFrac: 0.03,
      otherLossFrac: 0.08,
      incidenceAngleLossFrac: 0,
      degradationFracPerYear: 0.005,
      snowLossFrac: 0,
      snowLossMonths: [],
    },
    inverter: { acKw: 5, efficiencyFrac: 0.96 },
    battery: {
      usableKwh: 10,
      maxChargeKw: 5,
      maxDischargeKw: 5,
      roundTripEffFrac: 0.92,
      reserveFrac: 0.1,
      initialSocFrac: 0.5,
    },
    grid: { available: true, exportAllowed: false, outageHours: [] },
    tariff: KES_TOU,
    loadKwByHour: loadProfile(20, "residential"),
    cloudFactorByHour: new Array(24).fill(1),
    ev: { chargers: { count: 0, powerKw: 0 }, sessions: [] },
    financial: {
      currency: "KES",
      capexMinor: 120_000_000, // 1.2M KES in cents - fixture value
      omPerYearMinor: 2_000_000,
      discountRateFrac: 0.1,
      analysisYears: 20,
      tariffEscalationFracPerYear: 0.03,
      omEscalationFracPerYear: 0,
      replacements: [{ year: 10, costMinor: 40_000_000 }],
    },
    regionalDataVersions: { "regional-preset": "fixture-1" },
  };
}

export interface Fixture {
  id: string;
  name: string;
  inputs: PreviewInputs;
}

export function allFixtures(): Fixture[] {
  const f1 = baseFixture();

  const f2 = baseFixture();
  f2.loadKwByHour = loadProfile(180, "commercial");
  f2.pv.dcKwp = 40;
  f2.inverter.acKw = 36;
  f2.battery = { ...f2.battery, usableKwh: 60, maxChargeKw: 20, maxDischargeKw: 20 };

  const f3 = baseFixture();
  f3.loadKwByHour = loadProfile(40, "commercial");
  f3.pv.dcKwp = 30;
  f3.inverter.acKw = 27;
  f3.battery = { ...f3.battery, usableKwh: 40, maxChargeKw: 15, maxDischargeKw: 15 };
  f3.ev = {
    chargers: { count: 4, powerKw: 22 },
    sessions: [
      { arrivalHour: 9, departureHour: 16, energyKwh: 35, maxPowerKw: 22, flexible: true },
      { arrivalHour: 10, departureHour: 15, energyKwh: 30, maxPowerKw: 22, flexible: true },
      { arrivalHour: 18, departureHour: 22, energyKwh: 40, maxPowerKw: 22, flexible: false },
      { arrivalHour: 19, departureHour: 23, energyKwh: 25, maxPowerKw: 11, flexible: false },
    ],
  };

  const f4 = baseFixture();
  f4.grid.outageHours = [18, 19, 20, 21]; // evening outage
  f4.generator = { ratedKw: 8, litersPerKwh: 0.3, fuelCostPerLMinor: 18_000, co2KgPerL: 2.68 };

  const f5 = baseFixture();
  f5.grid = { available: false, exportAllowed: false, outageHours: [] };
  f5.generator = { ratedKw: 10, litersPerKwh: 0.3, fuelCostPerLMinor: 18_000, co2KgPerL: 2.68 };
  f5.battery = { ...f5.battery, usableKwh: 20, initialSocFrac: 0.6 };

  const f6 = baseFixture();
  f6.battery = { ...f6.battery, usableKwh: 0, maxChargeKw: 0, maxDischargeKw: 0 };

  const f7 = baseFixture();
  f7.pv.dcKwp = 0;
  // Start at the reserve floor: with no PV there is nothing to charge from,
  // so all demand must be grid-served (the degenerate path under test).
  f7.battery = { ...f7.battery, initialSocFrac: 0.1 };

  const f8 = baseFixture();
  f8.battery = { ...f8.battery, reserveFrac: 0.4, initialSocFrac: 0.4 };
  f8.grid.outageHours = [0, 1, 2, 3, 4, 5]; // deficit hours with no grid

  const f9 = baseFixture();
  f9.pv.dcKwp = 10;
  f9.inverter.acKw = 5; // heavy clipping by design

  const f10 = baseFixture();
  f10.solarResource.ambientTempC = 42; // high-temperature derating

  const f11 = baseFixture();
  f11.pv.dcKwp = 12;
  f11.inverter.acKw = 10;
  f11.grid.exportAllowed = false; // oversized array, export off → curtailment

  const f12 = baseFixture(); // Lagos commercial, NGN
  f12.site = { countryCode: "NG", timezone: "Africa/Lagos", currency: "NGN" };
  f12.tariff = {
    currency: "NGN",
    windows: [{ startHour: 0, endHour: 24, pricePerKwhMinor: 22_500 }],
    exportPricePerKwhMinor: null,
    netting: "feed-in",
    source: "fixture: indicative NG Band A",
    version: "fixture-1",
  };
  f12.financial = { ...f12.financial, currency: "NGN", capexMinor: 900_000_000, omPerYearMinor: 15_000_000 };
  f12.loadKwByHour = loadProfile(120, "commercial");
  f12.pv.dcKwp = 30;
  f12.inverter.acKw = 27;

  return [
    { id: "F1", name: "Nairobi residential PV+battery", inputs: f1 },
    { id: "F2", name: "Commercial evening-peak site", inputs: f2 },
    { id: "F3", name: "EV hub, day and evening sessions", inputs: f3 },
    { id: "F4", name: "Weak grid with evening outage", inputs: f4 },
    { id: "F5", name: "Off-grid site with generator", inputs: f5 },
    { id: "F6", name: "Zero-battery system", inputs: f6 },
    { id: "F7", name: "Zero-PV system", inputs: f7 },
    { id: "F8", name: "Battery reserve boundary", inputs: f8 },
    { id: "F9", name: "Inverter clipping", inputs: f9 },
    { id: "F10", name: "High-temperature derating", inputs: f10 },
    { id: "F11", name: "Export disabled curtailment", inputs: f11 },
    { id: "F12", name: "Lagos commercial, NGN flat tariff", inputs: f12 },
  ];
}
