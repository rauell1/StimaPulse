import { annualSimulationInputsSchema, ANNUAL_SCHEMA_VERSION, type AnnualSimulationInputs } from "./annual-schema";
import { solarProfile } from "./engine/solar";
import { scheduleEv } from "./engine/ev";
import { previewInputsSchema, type PreviewInputs } from "./schema";

/**
 * Number of days per month (2025, non-leap year -> 8760 hours).
 */
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const HOURS_PER_DAY = 24;

/**
 * Compatibility bridge from the representative-day preview contract to the
 * chronological annual engine.
 *
 * When the solar resource carries a monthly profile (v1.2.0+ inputs), each
 * calendar month is represented by its own representative day: that month's
 * plane-of-array insolation, ambient temperature, snow-cover derate, and the
 * EV schedule its solar surplus supports. Months without a profile fall back
 * to the single representative-day values (legacy behavior - all months
 * identical). The 12 days are then repeated across the month's real day count
 * into an explicit 8760 series.
 *
 * Snow cover is baked into the plane-of-array irradiance series here (scaling
 * the winter months by 1 - snowLossFrac); the annual engine applies the other
 * DC-side losses itself.
 *
 * The provenance label is deliberately unambiguous: this is a seasonal
 * synthetic series built from monthly representative days, not measured
 * weather or an annual TMY.
 */
export function annualizePreviewInputs(rawInputs: unknown): AnnualSimulationInputs {
  const inputs: PreviewInputs = previewInputsSchema.parse(rawInputs);
  const prices = new Array<number>(24).fill(-1);
  for (const window of inputs.tariff.windows) {
    const end = window.endHour % 24;
    const length = end === window.startHour ? 24 : (end - window.startHour + 24) % 24;
    for (let index = 0; index < length; index++) prices[(window.startHour + index) % 24] = window.pricePerKwhMinor;
  }

  const poaIrradianceWm2: number[] = [];
  const ambientTempC: number[] = [];
  const loadKw: number[] = [];
  const evKw: number[] = [];

  for (let month = 0; month < 12; month++) {
    // Monthly sunshine values are all-sky averages that already include
    // cloud, so the illustrated day's cloud factors are not applied here.
    const solar = solarProfile({ ...inputs, cloudFactorByHour: new Array<number>(24).fill(1) }, month);
    const surplus = solar.map((hour, index) => hour.acKw - inputs.loadKwByHour[index]);
    const ev = scheduleEv(inputs.ev, surplus);
    const snowLoss = inputs.pv.snowLossMonths.includes(month + 1)
      ? inputs.pv.snowLossFrac
      : 0;
    const ambient =
      inputs.solarResource.monthlyAmbientTempC?.[month] ??
      inputs.solarResource.ambientTempC;
    for (let day = 0; day < MONTH_DAYS[month]; day++) {
      for (let hour = 0; hour < HOURS_PER_DAY; hour++) {
        poaIrradianceWm2.push(solar[hour].irradianceWm2 * (1 - snowLoss));
        ambientTempC.push(ambient);
        loadKw.push(inputs.loadKwByHour[hour]);
        evKw.push(ev.evKwByHour[hour]);
      }
    }
  }

  const hasSeasonalProfile = inputs.solarResource.monthlyPeakSunHours !== undefined;
  const annual = {
    schemaVersion: ANNUAL_SCHEMA_VERSION,
    resolutionMinutes: 60 as const,
    startAt: "2025-01-01T00:00:00+00:00",
    timezone: inputs.site.timezone,
    currency: inputs.site.currency,
    series: {
      poaIrradianceWm2,
      ambientTempC,
      loadKw,
      evKw,
    },
    pv: {
      ...inputs.pv,
      availabilityFrac: 1,
    },
    inverter: inputs.inverter,
    battery: {
      ...inputs.battery,
      calendarFadeFracPerYear: 0,
      warrantedEquivalentCycles: null,
    },
    generator: inputs.generator ? {
      ratedKw: inputs.generator.ratedKw,
      minimumLoadFrac: 0,
      litersPerKwh: inputs.generator.litersPerKwh,
      fuelCostPerLiterMinor: inputs.generator.fuelCostPerLMinor,
      co2KgPerLiter: inputs.generator.co2KgPerL,
    } : undefined,
    grid: {
      available: inputs.grid.available,
      importLimitKw: inputs.grid.importLimitKw,
      exportAllowed: inputs.grid.exportAllowed,
      exportLimitKw: inputs.grid.exportLimitKw,
      outageIndices: Array.from({ length: 365 }, (_, day) => inputs.grid.outageHours.map((hour) => day * 24 + hour)).flat(),
      outageEssentialLoadKw: inputs.grid.outageEssentialLoadKw,
      emissionsKgPerKwh: null,
    },
    tariff: {
      source: inputs.tariff.source,
      version: inputs.tariff.version,
      importPriceMinorPerKwh: Array.from({ length: 8_760 }, (_, index) => prices[index % 24]),
      exportPriceMinorPerKwh: inputs.tariff.exportPricePerKwhMinor,
      netting: inputs.tariff.netting,
      // A flat monthly per-kW demand charge; the annual engine applies it to
      // each calendar month's true peak import (not the representative day's).
      demandChargeMinorPerKwByMonth: new Array(12).fill(
        inputs.tariff.demandChargePerKwMinor ?? 0,
      ),
      fixedChargeMinorPerMonth: 0,
    },
    financial: {
      capexMinor: inputs.financial.capexMinor,
      annualOmMinor: inputs.financial.omPerYearMinor,
      analysisYears: inputs.financial.analysisYears,
      discountRateFrac: inputs.financial.discountRateFrac,
      tariffEscalationFracPerYear: inputs.financial.tariffEscalationFracPerYear,
      replacements: inputs.financial.replacements,
    },
    provenance: {
      weatherSource: hasSeasonalProfile
        ? "monthly-representative-days"
        : "representative-day-repeat",
      weatherDatasetVersion: inputs.solarResource.datasetVersion,
      loadSource: "representative-day-repeat",
      regionalDataVersions: inputs.regionalDataVersions,
    },
  };
  return annualSimulationInputsSchema.parse(annual);
}
