import { describe, expect, it } from "vitest";
import { EPRA_NAIROBI_PUMP_PRICES, fuelPricesOn, latestFuelPrices, previousFuelPrices } from "./fuel-prices";

const nextDay = (iso: string) => new Date(Date.parse(`${iso}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

describe("EPRA pump prices", () => {
  it("are contiguous monthly cycles with only the latest one open", () => {
    const sorted = [...EPRA_NAIROBI_PUMP_PRICES].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
    sorted.forEach((cycle, index) => {
      expect(cycle.effectiveFrom, cycle.effectiveFrom).toMatch(/^\d{4}-\d{2}-15$/);
      const next = sorted[index + 1];
      if (next) {
        expect(cycle.effectiveTo, cycle.effectiveFrom).not.toBeNull();
        expect(nextDay(cycle.effectiveTo!), cycle.effectiveFrom).toBe(next.effectiveFrom);
      } else {
        expect(cycle.effectiveTo).toBeNull();
      }
    });
  });

  it("have plausible prices and an https source", () => {
    for (const cycle of EPRA_NAIROBI_PUMP_PRICES) {
      for (const price of [cycle.superPetrolMinor, cycle.dieselMinor, cycle.keroseneMinor]) {
        expect(Number.isInteger(price)).toBe(true);
        expect(price).toBeGreaterThan(5_000);
        expect(price).toBeLessThan(100_000);
      }
      expect(cycle.sourceUrl).toMatch(/^https:\/\//);
    }
  });

  it("finds the cycle in force on a date", () => {
    expect(fuelPricesOn("2026-10-14")?.effectiveFrom).toBe("2026-09-15");
    expect(fuelPricesOn("2026-10-15")?.effectiveFrom).toBe("2026-10-15");
    expect(fuelPricesOn("2027-01-01")?.effectiveFrom).toBe(latestFuelPrices().effectiveFrom);
    expect(fuelPricesOn("2020-01-01")).toBeNull();
    expect(previousFuelPrices()?.effectiveTo).not.toBeNull();
  });
});
