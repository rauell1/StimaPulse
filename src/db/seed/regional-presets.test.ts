import { describe, expect, it } from "vitest";
import { regionalPresetSeeds } from "./regional-presets";
import { MARKET_SOLAR_RESOURCE } from "@/domain/solar-resource";

describe("regional preset seeds", () => {
  it("covers the 12 supported markets", () => {
    const countries = regionalPresetSeeds.map((p) => p.countryCode).sort();
    expect(countries).toEqual([
      "DE",
      "EG",
      "ES",
      "GB",
      "GH",
      "JP",
      "KE",
      "NG",
      "RW",
      "TZ",
      "UG",
      "ZA",
    ]);
  });

  it("has unique slug+version identities", () => {
    const keys = regionalPresetSeeds.map((p) => `${p.slug}@${p.version}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("is entirely flagged partial until tariff sources are reviewed", () => {
    for (const preset of regionalPresetSeeds) {
      expect(preset.completeness).toBe("partial");
      expect(preset.source.length).toBeGreaterThan(0);
      expect(preset.lastReviewed).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("uses valid ISO-style codes and plausible grid facts", () => {
    for (const preset of regionalPresetSeeds) {
      expect(preset.countryCode).toMatch(/^[A-Z]{2}$/);
      expect(preset.currency).toMatch(/^[A-Z]{3}$/);
      // Japan's eastern region is 50 Hz and nominal 100 V; the rest are 220-240 V.
      expect(preset.frequencyHz === 50 || preset.frequencyHz === 60).toBe(true);
      expect(preset.nominalVoltageV).toBeGreaterThanOrEqual(100);
      expect(preset.nominalVoltageV).toBeLessThanOrEqual(240);
    }
  });

  it("never claims an unsourced emissions factor", () => {
    for (const preset of regionalPresetSeeds) {
      if (preset.gridEmissionsKgCo2PerKwh !== null) {
        expect(preset.sourceUrl).not.toBeNull();
      }
    }
  });

  it("carries the reviewed seasonal solar resource for every market", () => {
    for (const preset of regionalPresetSeeds) {
      const resource = preset.data.solarResource;
      expect(resource).toBeDefined();
      expect(resource.monthlyPeakSunHours).toHaveLength(12);
      expect(resource.monthlyAmbientTempC).toHaveLength(12);
      for (const value of resource.monthlyPeakSunHours) {
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(14);
      }
      expect(resource.tiltDeg).toBeGreaterThanOrEqual(0);
      expect(resource.tiltDeg).toBeLessThanOrEqual(90);
      expect(resource.snowMonths.every((m) => m >= 1 && m <= 12)).toBe(true);
      expect(resource.snowLossFrac).toBeGreaterThanOrEqual(0);
      expect(resource.snowLossFrac).toBeLessThanOrEqual(1);
      // Seeds must never drift from the code-side default the engine uses.
      expect(resource).toEqual(MARKET_SOLAR_RESOURCE[preset.countryCode]);
    }
  });
});
