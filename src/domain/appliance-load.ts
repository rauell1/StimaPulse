import { z } from "zod";
export const applianceSchema = z.object({ name:z.string().trim().min(1).max(80), watts:z.number().finite().min(0).max(1_000_000), count:z.number().int().min(1).max(1000), hours:z.number().finite().min(0).max(24), startHour:z.number().int().min(0).max(23) });
export function applianceLoad(raw: unknown) {
  const appliances = z.array(applianceSchema).min(1).max(50).parse(raw);
  const hourlyKw = new Array<number>(24).fill(0);
  for (const appliance of appliances) {
    for (let step=0; step<Math.ceil(appliance.hours); step++) hourlyKw[(appliance.startHour+step)%24] += appliance.watts*appliance.count/1000*Math.min(1,appliance.hours-step);
  }
  // Hourly averages can hide the peak of equipment used for part of an hour.
  const events = new Set([0,24]);
  appliances.forEach(a=>{events.add(a.startHour);events.add((a.startHour+a.hours)%24);});
  const times=[...events].sort((a,b)=>a-b);
  const peakKw=Math.max(0,...times.slice(0,-1).map((time,index)=>{
    const middle=(time+times[index+1])/2;
    return appliances.reduce((sum,a)=>sum+(((middle-a.startHour+24)%24)<a.hours?a.watts*a.count/1000:0),0);
  }));
  return { hourlyKw, dailyKwh:hourlyKw.reduce((s,v)=>s+v,0), peakKw, source:"Appliance list estimate; quantities and hours supplied by user" };
}
