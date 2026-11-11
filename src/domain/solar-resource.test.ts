import { describe, expect, it } from "vitest";
import {
  MARKET_SOLAR_RESOURCE,
  MONTH_NAMES,
  SOLAR_RESOURCE_V1_DEFAULTS,
  SOLAR_RESOURCE_VERSION,
  solarProvenance,
  solarResourceFor,
} from "./solar-resource";

describe("solar-resource market data", () => {
  it("covers every market with a full 12-month profile", () => {
    expect(Object.keys(MARKET_SOLAR_RESOURCE)).toHaveLength(12);
    expect(MONTH_NAMES).toHaveLength(12);
    expect(SOLAR_RESOURCE_VERSION).toMatch(/^StimaPulse-solar-/);
    for (const resource of Object.values(MARKET_SOLAR_RESOURCE)) {
      expect(resource.monthlyPeakSunHours).toHaveLength(12);
      expect(resource.monthlyAmbientTempC).toHaveLength(12);
      for (const value of resource.monthlyPeakSunHours) {
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(14);
      }
      expect(resource.tiltDeg).toBeGreaterThanOrEqual(0);
      expect(resource.tiltDeg).toBeLessThanOrEqual(90);
      expect(resource.snowMonths.every((m) => m >= 1 && m <= 12)).toBe(true);
      if (resource.snowMonths.length > 0) {
        expect(resource.snowLossFrac).toBeGreaterThan(0);
      } else {
        expect(resource.snowLossFrac).toBe(0);
      }
    }
  });

  it("captures the European winter collapse that motivates seasonal modeling", () => {
    // Updated profiles retain seasonality without the old synthetic ratios.
    const de = MARKET_SOLAR_RESOURCE.DE;
    const winter = Math.min(de.monthlyPeakSunHours[0], de.monthlyPeakSunHours[11]);
    const summer = Math.max(de.monthlyPeakSunHours[5], de.monthlyPeakSunHours[6]);
    expect(winter).toBeLessThan(summer * 0.25);
    // PVGIS London at 35 degrees: December 1.37 vs June 5.20 kWh/m²/day (26%).
    const gb = MARKET_SOLAR_RESOURCE.GB;
    expect(gb.monthlyPeakSunHours[11]).toBeLessThan(gb.monthlyPeakSunHours[5] * 0.3);
    // Spain's winter is milder - still a clear seasonal swing.
    const es = MARKET_SOLAR_RESOURCE.ES;
    expect(es.monthlyPeakSunHours[11]).toBeLessThan(es.monthlyPeakSunHours[6] * 0.6);
  });

  it("captures Japan's June-July rainy-season dip", () => {
    const jp = MARKET_SOLAR_RESOURCE.JP;
    expect(jp.monthlyPeakSunHours[5]).toBeLessThan(jp.monthlyPeakSunHours[7]);
    expect(jp.monthlyPeakSunHours[6]).toBeLessThan(jp.monthlyPeakSunHours[7]);
  });

  it("keeps tropical output above half its annual peak throughout the year", () => {
    for (const code of ["KE", "NG", "RW", "UG", "TZ"]) {
      const values = MARKET_SOLAR_RESOURCE[code].monthlyPeakSunHours;
      const max = Math.max(...values);
      const min = Math.min(...values);
      expect(min / max).toBeGreaterThan(0.5);
    }
  });

  it("restricts snow derates to cold winter months", () => {
    // Snow follows temperature; rainy summer months can have less sun than winter.
    for (const resource of Object.values(MARKET_SOLAR_RESOURCE)) {
      for (const month of resource.snowMonths) {
        expect(resource.monthlyAmbientTempC[month - 1]).toBeLessThan(
          resource.monthlyAmbientTempC[5],
        );
      }
    }
  });

  it("falls back to the Kenya default for unknown markets", () => {
    expect(solarResourceFor("XX")).toEqual(MARKET_SOLAR_RESOURCE.KE);
  });
});

describe("solarProvenance", () => {
  it("classifies location-based climatology as modelled rather than site measurements", () => {
    expect(solarProvenance("NASA POWER climatology (ALLSKY_SFC_SW_DWN, T2M)").kind).toBe(
      "modelled",
    );
    expect(solarProvenance("Solar API building insights").kind).toBe("modelled");
  });

  it("classifies the synthetic market default", () => {
    expect(solarProvenance("StimaPulse-solar-v1").kind).toBe("market-default");
  });

  it("classifies hand-entered values", () => {
    expect(solarProvenance("user-input").kind).toBe("user-input");
    expect(solarProvenance("draft").kind).toBe("user-input");
  });

  it("flags runs without provenance as legacy", () => {
    expect(solarProvenance(undefined).kind).toBe("legacy");
    expect(solarProvenance("").kind).toBe("legacy");
    expect(solarProvenance("unrecognized-thing").kind).toBe("legacy");
  });
});

describe("market sunshine profiles against PVGIS", () => {
  it("Kenya carries the PVGIS 5.3 SARAH3 Nairobi values (15 degrees, facing north)", () => {
    // PVGIS PVcalc H(i)_d for -1.2921, 36.8219, slope 15, azimuth 180,
    // retrieved 2026-11-11; annual H(i)_y = 1,921.86 kWh/m².
    const ke = MARKET_SOLAR_RESOURCE.KE;
    expect(ke.monthlyPeakSunHours).toEqual([5.84, 6.36, 6.47, 5.82, 4.93, 4.32, 4.06, 4.28, 5.19, 5.53, 5.11, 5.37]);
    const days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    const annual = ke.monthlyPeakSunHours.reduce((sum, value, month) => sum + value * days[month], 0);
    expect(annual).toBeCloseTo(1921.86, -1);
  });

  it("recognises unedited v1 defaults so saved drafts can move to v2", () => {
    expect(SOLAR_RESOURCE_V1_DEFAULTS.KE.monthlyPeakSunHours[0]).toBe(5.32);
    expect(Object.keys(SOLAR_RESOURCE_V1_DEFAULTS).sort()).toEqual(Object.keys(MARKET_SOLAR_RESOURCE).sort());
  });
});
