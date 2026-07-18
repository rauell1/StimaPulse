import { describe, expect, it } from "vitest";
import { variedEvSessions } from "./ev-variation";
import type { EvSession } from "./schema";

const base: EvSession[] = [
  { arrivalHour: 8, departureHour: 17, energyKwh: 30, maxPowerKw: 22, flexible: true },
  { arrivalHour: 18, departureHour: 23, energyKwh: 40, maxPowerKw: 22, flexible: false },
];

describe("variedEvSessions", () => {
  it("is deterministic for a given seed", () => {
    expect(variedEvSessions(base, 5, 0.25)).toEqual(variedEvSessions(base, 5, 0.25));
  });

  it("produces a different day for a different seed", () => {
    expect(variedEvSessions(base, 1, 0.25)).not.toEqual(variedEvSessions(base, 2, 0.25));
  });

  it("returns the sessions unchanged at zero variability", () => {
    expect(variedEvSessions(base, 9, 0)).toEqual(base);
  });

  it("keeps every window valid and same-day", () => {
    for (const seed of [1, 7, 42, 100, 2024]) {
      for (const s of variedEvSessions(base, seed, 0.6)) {
        expect(s.arrivalHour).toBeGreaterThanOrEqual(0);
        expect(s.departureHour).toBeLessThanOrEqual(23);
        expect(s.departureHour).toBeGreaterThan(s.arrivalHour);
        expect(s.energyKwh).toBeGreaterThan(0);
      }
    }
  });

  it("actually shifts arrival or energy from the base", () => {
    const varied = variedEvSessions(base, 3, 0.4);
    const changed = varied.some(
      (s, i) =>
        s.arrivalHour !== base[i].arrivalHour || s.energyKwh !== base[i].energyKwh,
    );
    expect(changed).toBe(true);
  });

  it("preserves flexibility and charger power", () => {
    const varied = variedEvSessions(base, 11, 0.5);
    expect(varied[0].flexible).toBe(true);
    expect(varied[1].flexible).toBe(false);
    expect(varied[0].maxPowerKw).toBe(22);
  });

  it("handles no sessions", () => {
    expect(variedEvSessions([], 1, 0.5)).toEqual([]);
  });
});
