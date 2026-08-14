import { annualSimulationInputsSchema, ANNUAL_SCHEMA_VERSION, type AnnualSimulationInputs } from "./annual-schema";
import { solarProfile } from "./engine/solar";
import { scheduleEv } from "./engine/ev";
import { previewInputsSchema, type PreviewInputs } from "./schema";

/**
 * Compatibility bridge for existing scenarios. It repeats the documented
 * representative day into an explicit 8760 series. The provenance label is
 * deliberately unambiguous: this is not measured weather or an annual TMY.
 */
export function annualizePreviewInputs(rawInputs: unknown): AnnualSimulationInputs {
  const inputs: PreviewInputs = previewInputsSchema.parse(rawInputs);
  const solar = solarProfile(inputs);
  const surplus = solar.map((hour, index) => hour.acKw - inputs.loadKwByHour[index]);
  const ev = scheduleEv(inputs.ev, surplus);
  const count = 8_760;
  const repeat = <T>(day: T[]): T[] => Array.from({ length: count }, (_, index) => day[index % 24]);
  const prices = new Array<number>(24).fill(-1);
  for (const window of inputs.tariff.windows) {
    const end = window.endHour % 24;
    const length = end === window.startHour ? 24 : (end - window.startHour + 24) % 24;
    for (let index = 0; index < length; index++) prices[(window.startHour + index) % 24] = window.pricePerKwhMinor;
  }
  const annual = {
    schemaVersion: ANNUAL_SCHEMA_VERSION,
    resolutionMinutes: 60 as const,
    startAt: "2025-01-01T00:00:00+00:00",
    timezone: inputs.site.timezone,
    currency: inputs.site.currency,
    series: {
      poaIrradianceWm2: repeat(solar.map((hour) => hour.irradianceWm2)),
      ambientTempC: new Array(count).fill(inputs.solarResource.ambientTempC),
      loadKw: repeat(inputs.loadKwByHour),
      evKw: repeat(ev.evKwByHour),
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
      emissionsKgPerKwh: null,
    },
    tariff: {
      source: inputs.tariff.source,
      version: inputs.tariff.version,
      importPriceMinorPerKwh: repeat(prices),
      exportPriceMinorPerKwh: inputs.tariff.exportPricePerKwhMinor,
      demandChargeMinorPerKwByMonth: new Array(12).fill(0),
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
      weatherSource: "representative-day-repeat",
      weatherDatasetVersion: inputs.solarResource.datasetVersion,
      loadSource: "representative-day-repeat",
      regionalDataVersions: inputs.regionalDataVersions,
    },
  };
  return annualSimulationInputsSchema.parse(annual);
}
