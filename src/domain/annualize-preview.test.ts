import { describe, expect, it } from "vitest";
import { annualizePreviewInputs } from "./annualize-preview";
import { runAnnualSimulation } from "./annual-engine";
import { solarProfile } from "./engine/solar";
import { baseFixture } from "./engine/fixtures";
import { MARKET_SOLAR_RESOURCE } from "./solar-resource";

/** Average POA irradiance of the hours belonging to a calendar month (0-11). */
function monthAverageIrradiance(series: number[], month: number): number {
  const daysBefore = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
    .slice(0, month)
    .reduce((a, b) => a + b, 0);
  const days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month];
  const start = daysBefore * 24;
  const slice = series.slice(start, start + days * 24);
  return slice.reduce((a, b) => a + b, 0) / slice.length;
}

function seasonalFixture() {
  const inputs = baseFixture();
  inputs.solarResource = {
    ...inputs.solarResource,
    month: 6,
    monthlyPeakSunHours: MARKET_SOLAR_RESOURCE.DE.monthlyPeakSunHours,
    monthlyAmbientTempC: MARKET_SOLAR_RESOURCE.DE.monthlyAmbientTempC,
    tiltDeg: MARKET_SOLAR_RESOURCE.DE.tiltDeg,
  };
  inputs.pv = {
    ...inputs.pv,
    snowLossFrac: MARKET_SOLAR_RESOURCE.DE.snowLossFrac,
    snowLossMonths: MARKET_SOLAR_RESOURCE.DE.snowMonths,
  };
  return inputs;
}

describe("annualizePreviewInputs", () => {
  it("builds a seasonal 8760 series from the monthly profile", () => {
    const annual = annualizePreviewInputs(seasonalFixture());
    expect(annual.series.poaIrradianceWm2).toHaveLength(8_760);
    expect(annual.provenance.weatherSource).toBe("monthly-representative-days");
    // German December collapses relative to June.
    const june = monthAverageIrradiance(annual.series.poaIrradianceWm2, 5);
    const december = monthAverageIrradiance(annual.series.poaIrradianceWm2, 11);
    expect(december).toBeLessThan(june * 0.2);
  });

  it("applies the snow-cover derate to winter months only", () => {
    const annual = annualizePreviewInputs(seasonalFixture());
    const inputs = seasonalFixture();
    // December (month 11) is in DE's snow months: irradiance scaled by 1 - frac.
    const decemberDay = solarProfile(inputs, 11);
    const decemberIndex = (31 + 28 + 31 + 30 + 31 + 30 + 31 + 31 + 30 + 31 + 30) * 24 + 12;
    expect(annual.series.poaIrradianceWm2[decemberIndex]).toBeCloseTo(
      decemberDay[12].irradianceWm2 * (1 - inputs.pv.snowLossFrac),
      6,
    );
    // June (month 5) is not a snow month: no derate.
    const juneDay = solarProfile(inputs, 5);
    const juneIndex = (31 + 28 + 31 + 30 + 31) * 24 + 12;
    expect(annual.series.poaIrradianceWm2[juneIndex]).toBeCloseTo(
      juneDay[12].irradianceWm2,
      6,
    );
  });

  it("uses the month's ambient temperature in the series", () => {
    const annual = annualizePreviewInputs(seasonalFixture());
    const inputs = seasonalFixture();
    const januaryIndex = 0 * 24 + 6;
    expect(annual.series.ambientTempC[januaryIndex]).toBe(
      inputs.solarResource.monthlyAmbientTempC?.[0],
    );
  });

  it("flows the seasonal profile into winter and summer yield", () => {
    const result = runAnnualSimulation(annualizePreviewInputs(seasonalFixture()));
    const june = result.months.find((m) => m.month === 6)!;
    const december = result.months.find((m) => m.month === 12)!;
    expect(december.solarKwh).toBeGreaterThan(0);
    expect(december.solarKwh).toBeLessThan(june.solarKwh * 0.25);
    expect(Math.abs(result.annual.conservationResidualKwh)).toBeLessThan(1e-6);
  });

  it("applies the demand-charge rate to every month's true peak import", () => {
    const inputs = seasonalFixture();
    inputs.tariff.demandChargePerKwMinor = 250_00;
    const result = runAnnualSimulation(annualizePreviewInputs(inputs));
    for (const month of result.months) {
      expect(month.peakImportKw).toBeGreaterThan(0);
      expect(month.demandChargeMinor).toBeCloseTo(
        month.peakImportKw * 250_00,
        6,
      );
    }
    expect(result.annual.demandChargeMinor).toBeGreaterThan(0);
  });

  it("carries the export price and settlement mode into the annual inputs", () => {
    const inputs = seasonalFixture();
    inputs.tariff.exportPricePerKwhMinor = 300;
    inputs.tariff.netting = "net-metering";
    const annual = annualizePreviewInputs(inputs);
    expect(annual.tariff.exportPriceMinorPerKwh).toBe(300);
    expect(annual.tariff.netting).toBe("net-metering");
  });

  it("flows the rooftop shade grid into the annual irradiance series", () => {
    const shaded = seasonalFixture();
    shaded.solarResource.shadeFactorByMonthHour = Array.from({ length: 12 }, () =>
      new Array(24).fill(1).map((_, hour) => (hour === 12 ? 0.4 : 1)),
    );
    const shadedAnnual = annualizePreviewInputs(shaded);
    const unshadedAnnual = annualizePreviewInputs(seasonalFixture());
    const juneIndex = (31 + 28 + 31 + 30 + 31) * 24 + 12;
    expect(shadedAnnual.series.poaIrradianceWm2[juneIndex]).toBeCloseTo(
      unshadedAnnual.series.poaIrradianceWm2[juneIndex] * 0.4,
      6,
    );
  });

  it("repeats the representative day when no monthly profile exists (legacy)", () => {
    const annual = annualizePreviewInputs(baseFixture());
    expect(annual.provenance.weatherSource).toBe("representative-day-repeat");
    const june = monthAverageIrradiance(annual.series.poaIrradianceWm2, 5);
    const december = monthAverageIrradiance(annual.series.poaIrradianceWm2, 11);
    expect(december).toBeCloseTo(june, 9);
    const result = runAnnualSimulation(annual);
    const days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    const dailySolarByMonth = result.months.map(
      (m) => m.solarKwh / days[m.month - 1],
    );
    // Flat year, but the engine applies 0.5%/yr degradation chronologically,
    // so December's daily yield is a fraction of a percent below January's.
    const min = Math.min(...dailySolarByMonth);
    expect(Math.max(...dailySolarByMonth) - min).toBeLessThan(min * 0.01);
  });
});
