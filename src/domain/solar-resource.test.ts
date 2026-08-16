import { describe, expect, it } from "vitest";
import {
  MARKET_SOLAR_RESOURCE,
  MONTH_NAMES,
  SOLAR_RESOURCE_VERSION,
  solarProvenance,
  solarResourceFor,
} from "./solar-resource";

describe("solar-resource market data", () => {
  it("covers every market with a full 12-month profile", () => {
    expect(Object.keys(MARKET_SOLAR_RESOURCE)).toHaveLength(12);
    expect(MONTH_NAMES).toHaveLength(12);
    expect(SOLAR_RESOURCE_VERSION).toMatch(/^safaricharge-solar-/);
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
    const de = MARKET_SOLAR_RESOURCE.DE;
    const winter = Math.min(de.monthlyPeakSunHours[0], de.monthlyPeakSunHours[11]);
    const summer = Math.max(de.monthlyPeakSunHours[5], de.monthlyPeakSunHours[6]);
    expect(winter).toBeLessThan(summer * 0.15);
    const gb = MARKET_SOLAR_RESOURCE.GB;
    expect(gb.monthlyPeakSunHours[11]).toBeLessThan(gb.monthlyPeakSunHours[5] * 0.15);
    // Spain's winter is milder - still a clear seasonal swing.
    const es = MARKET_SOLAR_RESOURCE.ES;
    expect(es.monthlyPeakSunHours[11]).toBeLessThan(es.monthlyPeakSunHours[6] * 0.4);
  });

  it("captures Japan's June-July rainy-season dip", () => {
    const jp = MARKET_SOLAR_RESOURCE.JP;
    expect(jp.monthlyPeakSunHours[5]).toBeLessThan(jp.monthlyPeakSunHours[7]);
    expect(jp.monthlyPeakSunHours[6]).toBeLessThan(jp.monthlyPeakSunHours[7]);
  });

  it("keeps tropical markets flat year-round", () => {
    for (const code of ["KE", "NG", "RW", "UG", "TZ"]) {
      const values = MARKET_SOLAR_RESOURCE[code].monthlyPeakSunHours;
      const max = Math.max(...values);
      const min = Math.min(...values);
      expect(max - min).toBeLessThan(1.6);
    }
  });

  it("restricts snow derates to low-insolation winter months", () => {
    for (const resource of Object.values(MARKET_SOLAR_RESOURCE)) {
      for (const month of resource.snowMonths) {
        expect(resource.monthlyPeakSunHours[month - 1]).toBeLessThan(
          resource.monthlyPeakSunHours[5],
        );
      }
    }
  });

  it("falls back to the Kenya default for unknown markets", () => {
    expect(solarResourceFor("XX")).toEqual(MARKET_SOLAR_RESOURCE.KE);
  });
});

describe("solarProvenance", () => {
  it("classifies measured climatology sources", () => {
    expect(solarProvenance("NASA POWER climatology (ALLSKY_SFC_SW_DWN, T2M)").kind).toBe(
      "measured",
    );
    expect(solarProvenance("Solar API building insights").kind).toBe("measured");
  });

  it("classifies the synthetic market default", () => {
    expect(solarProvenance("safaricharge-solar-v1").kind).toBe("market-default");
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
