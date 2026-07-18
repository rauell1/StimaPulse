import { describe, expect, it } from "vitest";
import { cloudFactorProfile } from "./solar-clouds";

describe("cloudFactorProfile", () => {
  it("is deterministic for a given seed", () => {
    expect(cloudFactorProfile(7, 0.3)).toEqual(cloudFactorProfile(7, 0.3));
  });

  it("produces a different sky for a different seed", () => {
    expect(cloudFactorProfile(1, 0.3)).not.toEqual(cloudFactorProfile(2, 0.3));
  });

  it("returns a clear day (all 1s) at zero cloudiness", () => {
    expect(cloudFactorProfile(5, 0)).toEqual(new Array(24).fill(1));
  });

  it("keeps every factor within [0.1, 1]", () => {
    const factors = cloudFactorProfile(3, 0.8);
    expect(factors).toHaveLength(24);
    expect(factors.every((f) => f >= 0.1 && f <= 1)).toBe(true);
  });

  it("reduces average clear-sky output as cloudiness rises", () => {
    const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
    expect(mean(cloudFactorProfile(9, 0.5))).toBeLessThan(
      mean(cloudFactorProfile(9, 0.1)),
    );
  });

  it("creates meaningfully different daily weather states across seeds", () => {
    const means = Array.from({ length: 14 }, (_, index) => {
      const factors = cloudFactorProfile(index + 1, 0.3);
      return factors.reduce((total, factor) => total + factor, 0) / factors.length;
    });
    expect(Math.max(...means) - Math.min(...means)).toBeGreaterThan(0.35);
  });
});
