import { describe, expect, it } from "vitest";
import { regionalPresetSeeds } from "./regional-presets";

describe("regional preset seeds", () => {
  it("covers the 8 initial markets", () => {
    const countries = regionalPresetSeeds.map((p) => p.countryCode).sort();
    expect(countries).toEqual([
      "EG",
      "GH",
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
      expect(preset.frequencyHz).toBe(50); // all 8 markets are 50 Hz
      expect(preset.nominalVoltageV).toBeGreaterThanOrEqual(220);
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
});
