import { describe, expect, it } from "vitest";
import { irradianceShape, solarProfile } from "./solar";
import { priceByHour } from "./dispatch";
import { baseFixture } from "./fixtures";

describe("irradianceShape", () => {
  const shape = irradianceShape();
  it("integrates to 1 and is zero at night", () => {
    expect(shape.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
    for (const h of [0, 1, 2, 3, 4, 5, 18, 19, 20, 21, 22, 23]) {
      expect(shape[h]).toBe(0);
    }
  });
  it("peaks at solar noon", () => {
    const max = Math.max(...shape);
    expect(shape[11] === max || shape[12] === max).toBe(true);
  });
});

describe("solarProfile", () => {
  it("scales linearly with dcKwp in unclipped conditions", () => {
    const a = baseFixture();
    a.pv.dcKwp = 2;
    a.inverter.acKw = 10;
    const b = structuredClone(a);
    b.pv.dcKwp = 4;
    const profileA = solarProfile(a);
    const profileB = solarProfile(b);
    for (let h = 0; h < 24; h++) {
      expect(profileB[h].acKw).toBeCloseTo(profileA[h].acKw * 2, 9);
    }
  });

  it("produces zero output for a zero-size array", () => {
    const inputs = baseFixture();
    inputs.pv.dcKwp = 0;
    expect(solarProfile(inputs).every((h) => h.acKw === 0)).toBe(true);
  });
});

describe("priceByHour", () => {
  it("covers all 24 hours from the fixture windows", () => {
    const prices = priceByHour(baseFixture().tariff);
    expect(prices).toHaveLength(24);
    expect(prices.every((p) => p > 0)).toBe(true);
    expect(prices[19]).toBe(3500);
    expect(prices[10]).toBe(2500);
  });

  it("handles a full-day window", () => {
    const prices = priceByHour({
      currency: "NGN",
      windows: [{ startHour: 0, endHour: 24, pricePerKwhMinor: 100 }],
      exportPricePerKwhMinor: null,
      netting: "feed-in",
      source: "t",
      version: "t",
    });
    expect(prices.every((p) => p === 100)).toBe(true);
  });

  it("handles windows that wrap midnight", () => {
    const prices = priceByHour({
      currency: "KES",
      windows: [
        { startHour: 22, endHour: 6, pricePerKwhMinor: 10 },
        { startHour: 6, endHour: 22, pricePerKwhMinor: 20 },
      ],
      exportPricePerKwhMinor: null,
      netting: "feed-in",
      source: "t",
      version: "t",
    });
    expect(prices[23]).toBe(10);
    expect(prices[2]).toBe(10);
    expect(prices[6]).toBe(20);
    expect(prices[21]).toBe(20);
  });

  it("throws on gappy tariffs", () => {
    expect(() =>
      priceByHour({
        currency: "KES",
        windows: [{ startHour: 0, endHour: 12, pricePerKwhMinor: 10 }],
        exportPricePerKwhMinor: null,
        netting: "feed-in",
        source: "t",
        version: "t",
      }),
    ).toThrow(/cover all 24 hours/);
  });
});
