import { annualizePreviewInputs } from "./annualize-preview";
import { annualSimulationInputsSchema } from "./annual-schema";
import type { PreviewInputs } from "./schema";
import type { SolarScience } from "./solar-science";
import { priceByHour } from "./engine/dispatch";
import { scheduleEv } from "./engine/ev";

/**
 * Average local-hour solar day for every calendar month (Jan to Dec) of the
 * saved weather-modelled year. These price the year in the financial engine.
 */
export function weatherMonthlySolar(inputs: PreviewInputs, science: Extract<SolarScience, { status: "available" }>) {
  const formatter = new Intl.DateTimeFormat("en-GB", { timeZone: inputs.site.timezone, hour:"numeric",month:"numeric",hourCycle:"h23" });
  const totals = Array.from({length:12},()=>Array.from({length:24},()=>({ acKw:0, irradianceWm2:0, clippedKw:0, count:0 })));
  science.weather.solarAcKw.forEach((value,index)=>{
    const parts = formatter.formatToParts(new Date(Date.parse(science.weather.startAt)+index*3_600_000));
    const month = Number(parts.find(p=>p.type==="month")?.value) - 1;
    const hour = Number(parts.find(p=>p.type==="hour")?.value);
    const slot = totals[month][hour];
    slot.acKw += value; slot.irradianceWm2 += science.weather.poaWm2[index]; slot.clippedKw += science.weather.clippedKw[index]; slot.count++;
  });
  return totals.map(month => month.map(t=>({ acKw:t.count?t.acKw/t.count:0,irradianceWm2:t.count?t.irradianceWm2/t.count:0,clippedKw:t.count?t.clippedKw/t.count:0 })));
}

/** Monthly average local-hour profile for the representative-day illustration. */
export function weatherRepresentativeSolar(inputs: PreviewInputs, science: Extract<SolarScience, { status: "available" }>) {
  return weatherMonthlySolar(inputs, science)[(inputs.solarResource.month ?? 6) - 1];
}

/** Feed saved weather-modelled AC directly into dispatch, applying no losses twice.
 * Loads, EV windows, outages and tariff bands use the site's local clock.
 */
export function weatherAnnualInputs(inputs: PreviewInputs, science: Extract<SolarScience, { status: "available" }>) {
  const annual = annualizePreviewInputs(inputs);
  const weather = science.weather;
  if (weather.solarAcKw.some(value => value > inputs.inverter.acKw + 1e-6)) throw new Error("Solar service exceeded the saved inverter capacity.");
  const localClock = new Intl.DateTimeFormat("en-GB", { timeZone: inputs.site.timezone, year:"numeric", month:"2-digit", day:"2-digit", hour: "numeric", hourCycle: "h23" });
  const prices = priceByHour(inputs.tariff);
  const clocks = weather.solarAcKw.map((_, index) => {
    const parts = localClock.formatToParts(new Date(Date.parse(weather.startAt) + index * 3_600_000));
    const part = (type:string) => parts.find(p=>p.type===type)!.value;
    return {hour:Number(part("hour")),date:`${part("year")}-${part("month")}-${part("day")}`};
  });
  const hours = clocks.map(clock=>clock.hour);
  annual.startAt = weather.startAt;
  annual.series = { poaIrradianceWm2: weather.poaWm2, ambientTempC: weather.ambientTempC,
    solarAcKw: weather.solarAcKw, loadKw: hours.map(hour => inputs.loadKwByHour[hour]), evKw: new Array(8760).fill(0) };
  // Group by the real local date. A daylight-saving clock change must not
  // duplicate a day's requested EV energy or charge in a nonexistent hour.
  const days = new Map<string,number[]>();
  clocks.forEach((clock,index)=>days.set(clock.date,[...(days.get(clock.date)??[]),index]));
  for (const indices of days.values()) {
    const counts = new Array<number>(24).fill(0);
    const solar = new Array<number>(24).fill(0);
    for (const index of indices) { counts[hours[index]]++; solar[hours[index]]+=weather.solarAcKw[index]; }
    const profile = scheduleEv(inputs.ev,solar.map((value,h)=>(counts[h]?value/counts[h]:0)-inputs.loadKwByHour[h]),counts.map(count=>count>0)).evKwByHour;
    for (const index of indices) annual.series.evKw[index]=profile[hours[index]]/counts[hours[index]];
  }
  annual.tariff.importPriceMinorPerKwh = hours.map(hour => prices[hour]);
  annual.grid.outageIndices = hours.flatMap((hour, index) => inputs.grid.outageHours.includes(hour) ? [index] : []);
  annual.provenance = { ...annual.provenance, weatherSource: weather.source, weatherDatasetVersion: weather.datasetVersion,
    regionalDataVersions: { ...annual.provenance.regionalDataVersions, "weather-snapshot": weather.datasetHash, "solar-model": science.provenance.modelVersion } };
  return annualSimulationInputsSchema.parse(annual);
}
