import { describe, expect, it } from "vitest";
import {
  shadeGridFor,
  shadingLossFrac,
  SHADE_PRESETS,
  type ShadePresetId,
} from "./shading";
import { solarProfile } from "./engine/solar";
import { baseFixture } from "./engine/fixtures";

const KE = baseFixture().solarResource;
const INSOLATION = KE.monthlyPeakSunHours ?? new Array(12).fill(KE.peakSunHours);

describe("shading presets", () => {
  it("keeps every preset factor in range and length 24", () => {
    for (const preset of Object.values(SHADE_PRESETS)) {
      expect(preset.factors).toHaveLength(24);
      for (const factor of preset.factors) {
        expect(factor).toBeGreaterThanOrEqual(0);
        expect(factor).toBeLessThanOrEqual(1);
      }
    }
  });

  it("builds a 12x24 grid for non-none presets and none for 'none'", () => {
    for (const id of ["morning", "afternoon", "heavy"] as ShadePresetId[]) {
      const grid = shadeGridFor(id);
      expect(grid).toHaveLength(12);
      expect(grid?.[0]).toHaveLength(24);
      expect(grid?.[11]).toEqual(SHADE_PRESETS[id].factors);
    }
    expect(shadeGridFor("none")).toBeUndefined();
  });

  it("morning shading loses more potential than none, less than heavy", () => {
    const none = shadingLossFrac(shadeGridFor("none") ?? [], INSOLATION);
    const morning = shadingLossFrac(shadeGridFor("morning")!, INSOLATION);
    const heavy = shadingLossFrac(shadeGridFor("heavy")!, INSOLATION);
    expect(none).toBe(0);
    expect(morning).toBeGreaterThan(0);
    expect(morning).toBeLessThan(heavy);
  });

  it("weights a shaded midday hour more than a shaded dawn hour", () => {
    const dawn = shadingLossFrac(
      [new Array(24).fill(1).map((_, h) => (h === 6 ? 0 : 1)), ...Array.from({ length: 11 }, () => new Array(24).fill(1))],
      INSOLATION,
    );
    const midday = shadingLossFrac(
      [new Array(24).fill(1).map((_, h) => (h === 12 ? 0 : 1)), ...Array.from({ length: 11 }, () => new Array(24).fill(1))],
      INSOLATION,
    );
    expect(midday).toBeGreaterThan(dawn);
  });

  it("reports 100% loss under full shade", () => {
    const full = shadingLossFrac(
      Array.from({ length: 12 }, () => new Array(24).fill(0)),
      INSOLATION,
    );
    expect(full).toBe(1);
  });
});

describe("solarProfile with shading", () => {
  it("reduces irradiance and AC output in shaded hours only", () => {
    const inputs = baseFixture();
    inputs.solarResource.shadeFactorByMonthHour = Array.from(
      { length: 12 },
      () => new Array(24).fill(1).map((_, hour) => (hour === 12 ? 0.5 : 1)),
    );
    const unshaded = solarProfile(baseFixture());
    const shaded = solarProfile(inputs);
    // Hour 12 is shaded; the same month is used for both.
    expect(shaded[12].irradianceWm2).toBeCloseTo(unshaded[12].irradianceWm2 * 0.5, 6);
    // AC output drops by roughly half; not exactly, because the shaded cell
    // runs cooler and derates less (physical, not a modeling artifact).
    expect(shaded[12].acKw).toBeLessThan(unshaded[12].acKw * 0.6);
    expect(shaded[12].acKw).toBeGreaterThan(unshaded[12].acKw * 0.4);
    // Adjacent unshaded hours are untouched.
    expect(shaded[11].irradianceWm2).toBeCloseTo(unshaded[11].irradianceWm2, 6);
  });

  it("leaves legacy inputs without a shade grid unchanged", () => {
    const legacy = solarProfile(baseFixture());
    const inputs = baseFixture();
    expect(inputs.solarResource.shadeFactorByMonthHour).toBeUndefined();
    const again = solarProfile(inputs);
    expect(again.map((h) => h.irradianceWm2)).toEqual(
      legacy.map((h) => h.irradianceWm2),
    );
  });
});
