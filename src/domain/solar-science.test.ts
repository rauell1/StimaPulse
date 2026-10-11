import { expect, it } from "vitest";
import { solarStudySchema, solarScienceResponseSchema } from "./solar-science";
import { scienceFixture } from "./solar-science-fixture";
import { baseFixture } from "./engine/fixtures";
import { weatherAnnualInputs, weatherRepresentativeSolar } from "./weather-annual";
import { runAnnualSimulation } from "./annual-engine";
import { parseSolarReadings } from "./solar-readings";
import { applianceLoad } from "./appliance-load";

it("uses already-modelled AC without applying panel or inverter losses twice",()=>{
  const inputs=baseFixture();inputs.pv.degradationFracPerYear=0;
  const annual=runAnnualSimulation(weatherAnnualInputs(inputs,scienceFixture()));
  expect(annual.annual.solarKwh).toBeCloseTo(8760,6);
  expect(annual.metadata.provenance.regionalDataVersions["weather-snapshot"]).toBe("b".repeat(64));
  expect(Math.abs(annual.annual.conservationResidualKwh)).toBeLessThan(1e-6);
});
it("aligns loads, tariff prices and outages with Nairobi local hours",()=>{
  const inputs=baseFixture();inputs.grid.outageHours=[3];inputs.loadKwByHour=Array.from({length:24},(_,h)=>h);
  const annual=weatherAnnualInputs(inputs,scienceFixture());
  expect(annual.series.loadKw.slice(0,4)).toEqual([3,4,5,6]);
  expect(annual.tariff.importPriceMinorPerKwh[15]).toBe(3500);
  expect(annual.grid.outageIndices[0]).toBe(0);
  const profile=weatherRepresentativeSolar(inputs,scienceFixture());
  expect(profile).toHaveLength(24);expect(profile[0].acKw).toBe(1);expect(profile[0].clippedKw).toBeCloseTo(0.1);
});
it("rejects incomplete weather and capacity violations",()=>{
  const science=scienceFixture();science.weather.solarAcKw.pop();
  expect(solarScienceResponseSchema.safeParse(science).success).toBe(false);
  science.weather.solarAcKw=new Array(8760).fill(100);
  expect(()=>weatherAnnualInputs(baseFixture(),science)).toThrow("inverter capacity");
  expect(solarStudySchema.safeParse({latitude:0,longitude:0,rowWidthM:5,rowPitchM:2}).success).toBe(false);
});
it("buckets weather-modelled generation into the site's local calendar month",()=>{
  const annual=weatherAnnualInputs(baseFixture(),scienceFixture());
  annual.startAt="2025-01-31T20:00:00Z";
  annual.pv.degradationFracPerYear=0;
  annual.series.solarAcKw!.fill(0);annual.series.solarAcKw![0]=1;annual.series.solarAcKw![1]=1;
  annual.grid.outageIndices=[];
  const result=runAnnualSimulation(annual);
  expect(result.months[0].solarKwh).toBe(1);expect(result.months[1].solarKwh).toBe(1);
});
it("preserves missing readings, requires time zones and parses optional measured weather",()=>{
  const rows=parseSolarReadings('timestamp,solar_kw,poa_wm2,ambient_temp_c,wind_mps\n2026-01-01T10:00:00+03:00,,500,25,2\n2026-01-01T11:00:00+03:00,3,600,26,2');
  expect(rows[0].solarKw).toBeNull();expect(rows[1].solarKw).toBe(3);expect(rows[0].poaWm2).toBe(500);
  expect(()=>parseSolarReadings('timestamp,solar_kw\n2026-01-01T10:00:00,2\n2026-01-01T11:00:00,3')).toThrow();
});
it("counts appliance quantities and partial hours across midnight",()=>{
  const result=applianceLoad([{name:"Lights",watts:100,count:3,hours:2.5,startHour:23}]);
  expect(result.dailyKwh).toBeCloseTo(0.75);expect(result.peakKw).toBeCloseTo(0.3);
  expect(result.hourlyKw[23]).toBeCloseTo(0.3);expect(result.hourlyKw[1]).toBeCloseTo(0.15);
});
it("does not hide instantaneous appliance peaks in partial-hour averages",()=>{
  const result=applianceLoad([{name:"Pump",watts:2000,count:2,hours:0.25,startHour:8}]);
  expect(result.dailyKwh).toBe(1);expect(result.hourlyKw[8]).toBe(1);expect(result.peakKw).toBe(4);
});
it("preserves one EV request per local day across daylight-saving changes",()=>{
  const inputs=baseFixture();inputs.site.timezone="Europe/London";
  inputs.ev.sessions=[{arrivalHour:0,departureHour:0,energyKwh:6,maxPowerKw:2,flexible:false}];
  inputs.ev.chargers={count:1,powerKw:2};
  const annual=weatherAnnualInputs(inputs,scienceFixture());
  const format=new Intl.DateTimeFormat("en-CA",{timeZone:inputs.site.timezone,year:"numeric",month:"2-digit",day:"2-digit"});
  for (const monthDay of ["03-30","10-26"]) {
    let energy=0,count=0;
    annual.series.evKw.forEach((value,i)=>{
      const parts=format.formatToParts(new Date(Date.parse(annual.startAt)+i*3600000));
      if (`${parts.find(p=>p.type==="month")!.value}-${parts.find(p=>p.type==="day")!.value}`===monthDay) {energy+=value;count++;}
    });
    expect(count).toBe(monthDay==="03-30"?23:25);expect(energy).toBeCloseTo(6);
  }
});
