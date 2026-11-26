import { describe, expect, it } from "vitest";
import { DEFAULT_SIZING_CATALOG } from "@/domain/sizing";
import { calculateSolarBess, solarBessInputSchema } from "./sizing-tools";

const request = solarBessInputSchema.parse({
  dailyLoadKwh: 60,
  peakLoadKw: 12,
  essentialLoadKw: 6,
  autonomyHours: 10,
  systemVoltageV: 48,
  location: "Nairobi",
});

describe("assistant sizing tools", () => {
  it("uses the deterministic engine and returns its catalog, quote basis and assumptions", () => {
    const result = calculateSolarBess(request, DEFAULT_SIZING_CATALOG);

    expect(result.currency).toBe("KES");
    expect(result.pv.capacityKwp).toBeGreaterThan(0);
    expect(result.battery.designUsableKwh).toBeGreaterThan(0);
    expect(result.bom.length).toBeGreaterThan(0);
    expect(result.assumptions).toContain(
      "Solar yield: 5.2 kWh/kWp/day for Nairobi; confirm against a site-specific source.",
    );
    expect(result.assumptions.some((item) => item.includes("not an IEC 60364 compliance certification"))).toBe(true);
  });

  it("rejects a requested battery brand that is not in the active voltage class", () => {
    const branded = solarBessInputSchema.parse({ ...request, preferredBatteryBrand: "NoSuchBrand" });

    expect(() => calculateSolarBess(branded, DEFAULT_SIZING_CATALOG)).toThrow(/No low-voltage battery from NoSuchBrand/);
  });

  it("requires a site-specific yield for locations outside Nairobi", () => {
    const mombasa = solarBessInputSchema.parse({ ...request, location: "Mombasa" });
    expect(() => calculateSolarBess(mombasa, DEFAULT_SIZING_CATALOG)).toThrow(/site-specific solar yield/i);

    const mombasaWithYield = solarBessInputSchema.parse({ ...request, location: "Mombasa", locationPeakSunHours: 5.5 });
    const result = calculateSolarBess(mombasaWithYield, DEFAULT_SIZING_CATALOG);
    expect(result.assumptions).toContain("Solar yield: 5.5 kWh/kWp/day for Mombasa; confirm against a site-specific source.");
  });

  it("bounds unrealistic inputs before running the sizing engine", () => {
    expect(() => solarBessInputSchema.parse({ ...request, dailyLoadKwh: Number.POSITIVE_INFINITY })).toThrow();
    expect(() => solarBessInputSchema.parse({ ...request, systemVoltageV: 0 })).toThrow();
  });
});
