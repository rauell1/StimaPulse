import { describe, expect, it } from "vitest";
import { MARKET_SOLAR_RESOURCE } from "../solar-resource";
import { solarProfile } from "./solar";

/**
 * External check of the PV model against EU JRC PVGIS 5.3 (an independent
 * model on satellite data), retrieved 2026-11-11 for Nairobi (-1.2921,
 * 36.8219), 1 kWp crystalline silicon, 15 degrees facing north, 14% system
 * loss: E_y = 1,463.86 kWh/kWp/yr, with 3.03% reflection, 0.16% spectral and
 * 8.52% temperature and low-light losses on top.
 */
const PVGIS_NAIROBI_E_Y = 1463.86;
const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function annualYield(gammaFracPerC: number): number {
  const ke = MARKET_SOLAR_RESOURCE.KE;
  return DAYS.reduce((sum, days, month) => sum + days * solarProfile({
    solarResource: { peakSunHours: ke.monthlyPeakSunHours[month], ambientTempC: ke.monthlyAmbientTempC[month], monthlyPeakSunHours: ke.monthlyPeakSunHours, monthlyAmbientTempC: ke.monthlyAmbientTempC, source: "validation", datasetVersion: "validation" },
    // Soiling 3% + other 8% + 3% inverter is the counterpart of PVGIS's 14%
    // system loss; reflection 3% matches PVGIS's l_aoi.
    pv: { dcKwp: 1, gammaFracPerC, noctC: 45, soilingLossFrac: 0.03, otherLossFrac: 0.08, incidenceAngleLossFrac: 0.03, degradationFracPerYear: 0, snowLossFrac: 0, snowLossMonths: [] },
    inverter: { acKw: 1000, efficiencyFrac: 0.97 },
    cloudFactorByHour: new Array<number>(24).fill(1),
  }, month).reduce((total, hour) => total + hour.acKw, 0), 0);
}

describe("PV model against PVGIS (Nairobi)", () => {
  it("reproduces PVGIS within 3% with PVGIS's generic crystalline module (-0.44%/°C)", () => {
    // Engine: 1,493 kWh/kWp/yr. The remaining +2% is PVGIS's low-light loss
    // and hourly variation the representative days smooth out.
    const engine = annualYield(-0.0044);
    expect(Math.abs(engine / PVGIS_NAIROBI_E_Y - 1)).toBeLessThan(0.03);
  });

  it("gives about 1,534 kWh/kWp/yr with the catalogue's TOPCon panel (-0.29%/°C)", () => {
    // A lower temperature coefficient loses less heat; about 5% above PVGIS's
    // generic module, which is the expected TOPCon advantage.
    const engine = annualYield(-0.0029);
    expect(engine).toBeGreaterThan(1500);
    expect(engine).toBeLessThan(1560);
  });
});
