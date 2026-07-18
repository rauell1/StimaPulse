import { describe, expect, it } from "vitest";
import {
  TICKS_PER_DAY,
  formatClock,
  hourToTick,
  interpolatedFlow,
  tickToClock,
} from "./playback";
import type { HourFlow } from "@/domain/schema";

function flow(hour: number, partial: Partial<HourFlow>): HourFlow {
  return {
    hour,
    solarAcKw: 0,
    loadKw: 0,
    evKw: 0,
    batteryKw: 0,
    socFrac: 0,
    gridImportKw: 0,
    gridExportKw: 0,
    generatorKw: 0,
    curtailedKw: 0,
    unservedKw: 0,
    priceMinorPerKwh: 0,
    ...partial,
  };
}

const hours: HourFlow[] = Array.from({ length: 24 }, (_, h) =>
  flow(h, { solarAcKw: h, socFrac: h / 24, priceMinorPerKwh: h * 100 }),
);

describe("tick <-> clock mapping", () => {
  it("spans the day and round-trips whole hours", () => {
    expect(tickToClock(0)).toBe(0);
    expect(tickToClock(TICKS_PER_DAY)).toBe(24);
    expect(tickToClock(hourToTick(6))).toBeCloseTo(6, 1);
    expect(tickToClock(hourToTick(18))).toBeCloseTo(18, 1);
  });
});

describe("formatClock", () => {
  it("formats fractional hours as HH:MM", () => {
    expect(formatClock(0)).toBe("00:00");
    expect(formatClock(14.5)).toBe("14:30");
    expect(formatClock(6.25)).toBe("06:15");
    expect(formatClock(23.999)).toBe("00:00"); // rounds to next day, wraps
  });
});

describe("interpolatedFlow", () => {
  it("returns the exact hour at integer t", () => {
    expect(interpolatedFlow(hours, 10).solarAcKw).toBe(10);
    expect(interpolatedFlow(hours, 10).socFrac).toBeCloseTo(10 / 24, 6);
  });

  it("blends linearly between bracketing hours", () => {
    const mid = interpolatedFlow(hours, 10.5);
    expect(mid.solarAcKw).toBeCloseTo(10.5, 6); // halfway between 10 and 11
    expect(mid.socFrac).toBeCloseTo((10 / 24 + 11 / 24) / 2, 6);
  });

  it("steps the tariff price rather than interpolating it", () => {
    // Price is a tariff tier; mid-hour keeps the containing hour's price.
    expect(interpolatedFlow(hours, 10.5).priceMinorPerKwh).toBe(1000);
    expect(interpolatedFlow(hours, 10.99).priceMinorPerKwh).toBe(1000);
  });

  it("wraps across midnight (hour 23 -> hour 0)", () => {
    const late = interpolatedFlow(hours, 23.5);
    // solar blends 23 -> 0
    expect(late.solarAcKw).toBeCloseTo((23 + 0) / 2, 6);
    expect(late.hour).toBe(23);
  });
});
