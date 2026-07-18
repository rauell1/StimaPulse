import { describe, expect, it } from "vitest";
import { loadProfileFromDaily, variedLoadProfile } from "./load-profiles";

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

describe("variedLoadProfile", () => {
  it("is deterministic for a given seed (reproducible runs)", () => {
    const a = variedLoadProfile(30, "residential", 7, 0.25);
    const b = variedLoadProfile(30, "residential", 7, 0.25);
    expect(a).toEqual(b);
  });

  it("produces a different day for a different seed", () => {
    const day1 = variedLoadProfile(30, "residential", 1, 0.25);
    const day2 = variedLoadProfile(30, "residential", 2, 0.25);
    expect(day1).not.toEqual(day2);
    // ...but the same underlying shape/energy, so meaningfully comparable.
    expect(sum(day1)).toBeCloseTo(30, 6);
    expect(sum(day2)).toBeCloseTo(30, 6);
  });

  it("keeps the stated daily total exactly (only the shape varies)", () => {
    for (const seed of [1, 42, 999]) {
      expect(sum(variedLoadProfile(48, "commercial", seed, 0.4))).toBeCloseTo(48, 6);
    }
  });

  it("optionally varies daily energy around the stated mean", () => {
    const totals = Array.from({ length: 1000 }, (_, index) =>
      sum(variedLoadProfile(30, "residential", index + 1, 0.4, true)),
    );
    const mean = sum(totals) / totals.length;
    expect(Math.min(...totals)).toBeGreaterThanOrEqual(18);
    expect(Math.max(...totals)).toBeLessThanOrEqual(42);
    expect(Math.max(...totals) - Math.min(...totals)).toBeGreaterThan(20);
    expect(mean).toBeCloseTo(30, 0);
  });

  it("applies site-appropriate weekend activity", () => {
    const weekdayCommercial = sum(
      variedLoadProfile(100, "commercial", 8, 0.25, true, 0),
    );
    const weekendCommercial = sum(
      variedLoadProfile(100, "commercial", 8, 0.25, true, 5),
    );
    const weekdayResidential = sum(
      variedLoadProfile(100, "residential", 8, 0.25, true, 0),
    );
    const weekendResidential = sum(
      variedLoadProfile(100, "residential", 8, 0.25, true, 5),
    );
    expect(weekendCommercial).toBeLessThan(weekdayCommercial * 0.7);
    expect(weekendResidential).toBeGreaterThan(weekdayResidential);
  });

  it("returns the clean template at zero variability", () => {
    expect(variedLoadProfile(30, "residential", 5, 0)).toEqual(
      loadProfileFromDaily(30, "residential"),
    );
  });

  it("actually varies the shape from the template when variability is on", () => {
    const varied = variedLoadProfile(30, "residential", 3, 0.3);
    const template = loadProfileFromDaily(30, "residential");
    const maxDiff = Math.max(...varied.map((v, i) => Math.abs(v - template[i])));
    expect(maxDiff).toBeGreaterThan(0.05);
  });

  it("never produces negative load", () => {
    const varied = variedLoadProfile(30, "residential", 11, 0.6);
    expect(varied.every((kw) => kw >= 0)).toBe(true);
    expect(varied).toHaveLength(24);
  });

  it("handles a zero-consumption day", () => {
    expect(variedLoadProfile(0, "flat", 1, 0.25)).toEqual(new Array(24).fill(0));
  });
});
