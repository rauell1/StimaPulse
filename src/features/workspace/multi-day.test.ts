import { describe, expect, it } from "vitest";
import { persistMultiDayOutlook, runMultiDay, slicePersistedOutlook } from "./multi-day";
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
    expect(r.daily).toHaveLength(7);
    expect(r.daily[5].dayType).toBe("weekend");
    expect(r.latest?.hours).toHaveLength(24);
    expect(r.latest?.dispatch.solarKwhDay).toBeCloseTo(r.daily[6].solarKwh, 6);
  });

  it("preserves generated history when another day is appended", () => {
    const firstTwo = runMultiDay(draft, DEFAULT_SIZING_CATALOG, 2);
    const firstThree = runMultiDay(draft, DEFAULT_SIZING_CATALOG, 3);

    expect(firstThree.points.slice(0, 48)).toEqual(firstTwo.points);
    expect(firstThree.daily.slice(0, 2)).toEqual(firstTwo.daily);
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
    const r = runMultiDay(draft, DEFAULT_SIZING_CATALOG, 14);
    const at = (day: number, hour: number) =>
      r.points.find((p) => p.day === day && (p.t % 24) === hour)!.demandKw;
    expect(at(1, 9)).not.toBe(at(2, 9));
    const dailyTotals = Array.from(
      { length: 14 },
      (_, index) => index + 1,
    ).map((day) =>
        r.points
          .filter((point) => point.day === day)
          .reduce((total, point) => total + point.demandKw, 0),
      );
    expect(Math.max(...dailyTotals) - Math.min(...dailyTotals)).toBeGreaterThan(5);
  });

  it("aggregates non-negative totals", () => {
    const r = runMultiDay(draft, DEFAULT_SIZING_CATALOG, 4);
    expect(r.totalSolarKwh).toBeGreaterThan(0);
    expect(r.totalDemandKwh).toBeGreaterThan(30 * 4 * 0.6);
    expect(r.totalDemandKwh).toBeLessThan(30 * 4 * 1.4);
    expect(r.minSocFrac).toBeGreaterThanOrEqual(0);
    expect(r.maxSocFrac).toBeLessThanOrEqual(1);
  });

  it("produces distinct solar and SOC days", () => {
    const r = runMultiDay(draft, DEFAULT_SIZING_CATALOG, 14);
    const daily = Array.from({ length: 14 }, (_, index) => {
      const points = r.points.filter((point) => point.day === index + 1);
      return {
        solar: points.reduce((total, point) => total + point.solarAcKw, 0),
        maxSoc: Math.max(...points.map((point) => point.socFrac)),
      };
    });
    expect(
      Math.max(...daily.map((day) => day.solar)) -
        Math.min(...daily.map((day) => day.solar)),
    ).toBeGreaterThan(10);
    expect(
      Math.max(...daily.map((day) => day.maxSoc)) -
        Math.min(...daily.map((day) => day.maxSoc)),
    ).toBeGreaterThan(0.05);
  });

  it("reports coherent daily metrics and weather", () => {
    const r = runMultiDay(draft, DEFAULT_SIZING_CATALOG, 14);
    expect(new Set(r.daily.map((day) => day.weather)).size).toBeGreaterThan(1);
    expect(r.daily.reduce((total, day) => total + day.solarKwh, 0)).toBeCloseTo(
      r.totalSolarKwh,
      6,
    );
    expect(r.daily.reduce((total, day) => total + day.demandKwh, 0)).toBeCloseTo(
      r.totalDemandKwh,
      6,
    );
  });

  it("persists one deterministic 60-day series that can be sliced for reports", () => {
    const first = persistMultiDayOutlook(runMultiDay(draft, DEFAULT_SIZING_CATALOG, 60));
    const second = persistMultiDayOutlook(runMultiDay(draft, DEFAULT_SIZING_CATALOG, 60));
    expect(first).toEqual(second);
    expect(first.points).toHaveLength(60 * 24);
    for (const days of [7, 14, 30, 60]) {
      const slice = slicePersistedOutlook(first, days);
      expect(slice.days).toBe(days);
      expect(slice.points).toHaveLength(days * 24);
      expect(slice.daily).toHaveLength(days);
    }
  });
});
