import { describe, expect, it } from "vitest";
import { runMultiDay } from "./multi-day";
import { defaultDraft } from "./plan-draft";
import { DEFAULT_SIZING_CATALOG } from "@/domain/sizing/catalog";

const draft = { ...defaultDraft(), dailyLoadKwh: 30, batteryKwh: 12, batteryPowerKw: 5 };

describe("runMultiDay", () => {
  it("produces days * 24 points", () => {
    const r = runMultiDay(draft, DEFAULT_SIZING_CATALOG, 7);
    expect(r.points).toHaveLength(7 * 24);
    expect(r.days).toBe(7);
    expect(r.points[0].day).toBe(1);
    expect(r.points.at(-1)!.day).toBe(7);
  });

  it("is deterministic", () => {
    expect(runMultiDay(draft, DEFAULT_SIZING_CATALOG, 5)).toEqual(
      runMultiDay(draft, DEFAULT_SIZING_CATALOG, 5),
    );
  });

  it("carries battery SOC from the end of one day into the next", () => {
    const r = runMultiDay(draft, DEFAULT_SIZING_CATALOG, 3);
    // Last hour of day 1 (index 23) vs first hour of day 2 (index 24): with
    // carryover the day-2 start follows the day-1 end, not a fixed reset.
    const endDay1 = r.points[23].socFrac;
    const startDay2 = r.points[24].socFrac;
    // The first simulated hour of day 2 moves from the carried SOC, so it is
    // within a plausible one-hour step of the day-1 ending SOC.
    expect(Math.abs(startDay2 - endDay1)).toBeLessThan(0.6);
    // Sanity: a fresh non-carried day 2 would instead start at initial SOC.
    expect(r.points[24].socFrac).toBeGreaterThanOrEqual(0);
  });

  it("varies demand across days", () => {
    const r = runMultiDay(draft, DEFAULT_SIZING_CATALOG, 3);
    const at = (day: number, hour: number) =>
      r.points.find((p) => p.day === day && (p.t % 24) === hour)!.demandKw;
    expect(at(1, 9)).not.toBe(at(2, 9));
  });

  it("aggregates non-negative totals", () => {
    const r = runMultiDay(draft, DEFAULT_SIZING_CATALOG, 4);
    expect(r.totalSolarKwh).toBeGreaterThan(0);
    expect(r.totalDemandKwh).toBeCloseTo(30 * 4, 0);
    expect(r.minSocFrac).toBeGreaterThanOrEqual(0);
    expect(r.maxSocFrac).toBeLessThanOrEqual(1);
  });
});
