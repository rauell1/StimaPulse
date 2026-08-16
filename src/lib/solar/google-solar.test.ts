import { describe, expect, it } from "vitest";
import { parseBuildingInsights } from "./google-solar";

const VALID_PAYLOAD = {
  name: "buildings/ChIJdeadbeef",
  solarPotential: {
    maxArrayPanelsCount: 26,
    maxArrayAreaMeters2: 90.4,
    maxSunshineHoursPerYear: 1750,
    carbonOffsetFactorKgPerMwh: 0.4,
    solarEnergy: {
      annualKwhEnergyProduction: 42000,
      monthlyKwhEnergyProduction: {
        "1": 2000, "2": 2500, "3": 3600, "4": 4200, "5": 4700, "6": 4600,
        "7": 4700, "8": 4300, "9": 3600, "10": 2800, "11": 2100, "12": 1800,
      },
    },
    wholeRoofStats: { areaMeters2: 120.5 },
    buildingStats: { areaMeters2: 150 },
    solarPanelConfigs: [
      { panelsCount: 24, yearlyEnergyDcKwh: 41000 },
      { panelsCount: 18, yearlyEnergyDcKwh: 31000 },
    ],
  },
};

describe("parseBuildingInsights", () => {
  it("derives the annual figure and a seasonal profile from production shape", () => {
    const result = parseBuildingInsights(VALID_PAYLOAD);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.peakSunHours).toBeCloseTo(1750 / 365, 2);
      expect(result.monthlyPeakSunHours).toHaveLength(12);
      // Winter months are a fraction of summer months in this payload.
      expect(result.monthlyPeakSunHours[0]).toBeLessThan(
        result.monthlyPeakSunHours[6] * 0.5,
      );
      // The seasonal mean stays anchored to the annual figure.
      const mean =
        result.monthlyPeakSunHours.reduce((a, b) => a + b, 0) / 12;
      expect(mean).toBeCloseTo(result.peakSunHours, 2);
    }
  });

  it("reports the recommended panel config and roof area", () => {
    const result = parseBuildingInsights(VALID_PAYLOAD);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.panelCount).toBe(24); // best-fit config, not the max
      expect(result.roofAreaM2).toBe(120.5);
      expect(result.maxArrayAreaM2).toBe(90.4);
      expect(result.annualProductionKwh).toBe(42000);
      expect(result.source).toContain("Google Solar API");
      expect(result.datasetVersion).toContain("building-insights");
    }
  });

  it("falls back to a flat profile when monthly content is withheld (EEA)", () => {
    const stripped = structuredClone(VALID_PAYLOAD);
    delete (stripped.solarPotential.solarEnergy as Record<string, unknown>).monthlyKwhEnergyProduction;
    const result = parseBuildingInsights(stripped, true);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.eeaRestricted).toBe(true);
      expect(
        result.monthlyPeakSunHours.every(
          (v) => Math.abs(v - result.peakSunHours) < 0.02,
        ),
      ).toBe(true);
    }
  });

  it("uses the max panel count when no configs are returned", () => {
    const noConfigs = structuredClone(VALID_PAYLOAD);
    delete (noConfigs.solarPotential as Record<string, unknown>).solarPanelConfigs;
    const result = parseBuildingInsights(noConfigs);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.panelCount).toBe(26);
  });

  it("rejects payloads without solar potential or with bad sunshine hours", () => {
    expect(parseBuildingInsights({}).ok).toBe(false);
    const bad = structuredClone(VALID_PAYLOAD);
    bad.solarPotential.maxSunshineHoursPerYear = -5;
    expect(parseBuildingInsights(bad).ok).toBe(false);
  });
});
