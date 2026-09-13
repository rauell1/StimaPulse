import { csvNumber, readCsv } from "./delimited-text";

export interface MeasuredLoadProfile {
  hourlyKw: number[]; dailyKwh: number; peakKw: number; intervalMinutes: number; sampleDays: number; warnings: string[];
  totalKwh: number; observedHours: number; completenessFrac: number;
  daily: Array<{ date: string; kwh: number; observedHours: number }>;
  electrical: Array<{ metric: string; min: number; max: number; average: number }>;
}
export interface MeterImportOptions { utcOffsetHours?: number; allowGaps?: boolean }
const ISO_WITH_ZONE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})$/;

export function parseMeasuredLoadCsv(text: string, options: MeterImportOptions = {}): MeasuredLoadProfile {
  const rows = readCsv(text);
  if (rows.length < 3) throw new Error("The file needs a header and at least two readings.");
  const header = rows[0].map(cell => cell.toLowerCase());
  if (new Set(header).size !== header.length) throw new Error("Duplicate column names.");
  const timeIndex = header.indexOf("timestamp");
  const column = ["power_kw", "watt", "energy_kwh", "kwh"].find(name => header.includes(name));
  if (timeIndex < 0 || !column) throw new Error("Use columns timestamp and power_kw, watt, energy_kwh (interval), or kwh (cumulative).");
  const valueIndex = header.indexOf(column);
  const offset = options.utcOffsetHours;
  if (offset !== undefined && (!Number.isFinite(offset) || offset < -12 || offset > 14)) throw new Error("Invalid UTC offset.");
  const electricalNames = header.filter(name => /^(pf|vrms|irms|freq)(_[abc])?$/.test(name));
  const electricalValues = new Map(electricalNames.map(name => [name, [] as number[]]));
  const readings = rows.slice(1).map((row, index) => {
    const timestamp = row[timeIndex];
    const unix = /^\d{10}(?:\.\d+)?$/.test(timestamp);
    if ((!unix && !ISO_WITH_ZONE.test(timestamp)) || (unix && offset === undefined)) throw new Error(`Row ${index + 2} needs an ISO timestamp with a timezone, or Unix seconds with an explicit UTC offset.`);
    const at = unix ? Number(timestamp) * 1000 : Date.parse(timestamp);
    if (!Number.isFinite(at)) throw new Error(`Row ${index + 2} has an invalid timestamp.`);
    const localOffset = offset ?? (timestamp.endsWith("Z") ? 0 : (() => { const m = timestamp.match(/([+-])(\d{2}):?(\d{2})$/)!; return (m[1] === "-" ? -1 : 1) * (Number(m[2]) + Number(m[3]) / 60); })());
    const raw = csvNumber(row[valueIndex], `Row ${index + 2}`);
    if (raw < 0) throw new Error(`Row ${index + 2} has an invalid non-negative reading.`);
    for (const name of electricalNames) {
      const value = row[header.indexOf(name)];
      if (value !== "") electricalValues.get(name)!.push(csvNumber(value, `Row ${index + 2} ${name}`));
    }
    return { at, value: column === "watt" ? raw / 1000 : raw, offset: localOffset };
  }).sort((a, b) => a.at - b.at);
  if (new Set(readings.map(r => r.offset)).size !== 1) throw new Error("Use a consistent UTC offset for this import.");
  const gaps = readings.slice(1).map((r, i) => (r.at - readings[i].at) / 60_000);
  const intervalMinutes = gaps.reduce((minimum, gap) => Math.min(minimum, gap), Infinity);
  if (![1, 5, 15, 30, 60].includes(intervalMinutes) || gaps.some(gap => gap <= 0 || gap % intervalMinutes !== 0)) throw new Error("Readings must use 1, 5, 15, 30, or 60-minute intervals without duplicates.");
  if (!options.allowGaps && gaps.some(gap => gap !== intervalMinutes)) throw new Error("Missing intervals detected. Enable gap exclusion to inspect incomplete data.");
  const hourlyEnergy = Array<number>(24).fill(0), hourlyHours = Array<number>(24).fill(0);
  const days = new Map<string, { date: string; kwh: number; observedHours: number }>();
  let peakKw = 0, resets = 0, excluded = 0;
  const cumulative = column === "kwh";
  for (let i = 0; i < readings.length - (cumulative ? 1 : 0); i++) {
    const reading = readings[i];
    let energy = column === "energy_kwh" ? reading.value : reading.value * intervalMinutes / 60;
    if (cumulative) {
      energy = readings[i + 1].value - reading.value;
      if (energy < 0) { resets++; continue; }
      if (gaps[i] !== intervalMinutes) { excluded++; continue; }
    }
    const power = energy / (intervalMinutes / 60);
    peakKw = Math.max(peakKw, power);
    // Split intervals at local hour boundaries; never assign a crossing interval wholly to its starting hour.
    let remaining = intervalMinutes / 60, cursor = reading.at + reading.offset * 3_600_000;
    while (remaining > 1e-9) {
      const date = new Date(cursor); const hour = date.getUTCHours(); const key = date.toISOString().slice(0, 10);
      const duration = Math.min(remaining, (3_600_000 - cursor % 3_600_000) / 3_600_000);
      hourlyEnergy[hour] += power * duration; hourlyHours[hour] += duration;
      const day = days.get(key) ?? { date: key, kwh: 0, observedHours: 0 };
      day.kwh += power * duration; day.observedHours += duration; days.set(key, day);
      remaining -= duration; cursor += duration * 3_600_000;
    }
  }
  const observedHours = hourlyHours.reduce((a,b) => a+b,0);
  if (!observedHours) throw new Error("No usable intervals remain after counter and gap checks.");
  const totalKwh = hourlyEnergy.reduce((a,b) => a+b,0);
  const hourlyKw = hourlyEnergy.map((energy,hour) => hourlyHours[hour] ? energy / hourlyHours[hour] : 0);
  const spanHours = (readings.at(-1)!.at - readings[0].at) / 3_600_000 + (cumulative ? 0 : intervalMinutes / 60);
  const warnings: string[] = [];
  if (days.size < 7) warnings.push("Fewer than seven days were supplied; seasonal and weekday variation may be understated.");
  if (hourlyHours.some(h => h === 0)) warnings.push("Some clock hours have no observations. Review coverage before applying this profile.");
  if (gaps.some(g => g !== intervalMinutes)) warnings.push("Missing intervals excluded; no energy was invented to fill gaps.");
  if (resets) warnings.push(`${resets} counter decrease(s) excluded; verify reset or rollover evidence.`);
  if (excluded) warnings.push(`${excluded} cumulative intervals crossing gaps excluded.`);
  return { hourlyKw, dailyKwh: hourlyKw.reduce((a,b) => a+b,0), peakKw, intervalMinutes, sampleDays: days.size, warnings, totalKwh, observedHours, completenessFrac: observedHours / spanHours,
    daily: [...days.values()], electrical: [...electricalValues].filter(([,v]) => v.length).map(([metric,v]) => ({metric,min:v.reduce((a,b)=>Math.min(a,b),Infinity),max:v.reduce((a,b)=>Math.max(a,b),-Infinity),average:v.reduce((a,b)=>a+b,0)/v.length})) };
}
