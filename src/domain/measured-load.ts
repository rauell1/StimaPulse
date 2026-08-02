export interface MeasuredLoadProfile {
  hourlyKw: number[];
  dailyKwh: number;
  peakKw: number;
  intervalMinutes: number;
  sampleDays: number;
  warnings: string[];
}

const ISO_WITH_ZONE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})$/;

export function parseMeasuredLoadCsv(text: string): MeasuredLoadProfile {
  const rows = text.trim().split(/\r?\n/).filter(Boolean).map((row) => row.split(",").map((cell) => cell.trim()));
  if (rows.length < 3) throw new Error("The file needs a header and at least two readings.");
  const header = rows[0].map((cell) => cell.toLowerCase());
  const timeIndex = header.indexOf("timestamp");
  const powerIndex = header.indexOf("power_kw");
  const energyIndex = header.indexOf("energy_kwh");
  if (timeIndex < 0 || (powerIndex < 0 && energyIndex < 0)) {
    throw new Error("Use columns timestamp and either power_kw or energy_kwh.");
  }
  const readings = rows.slice(1).map((row, index) => {
    const timestamp = row[timeIndex];
    if (!ISO_WITH_ZONE.test(timestamp)) throw new Error(`Row ${index + 2} needs an ISO timestamp with a timezone.`);
    const at = new Date(timestamp);
    const raw = Number(row[powerIndex >= 0 ? powerIndex : energyIndex]);
    if (!Number.isFinite(raw) || raw < 0) throw new Error(`Row ${index + 2} has an invalid non-negative reading.`);
    return { at, value: raw, localDate: timestamp.slice(0, 10), localHour: Number(timestamp.slice(11, 13)) };
  }).sort((a, b) => a.at.getTime() - b.at.getTime());
  const gaps = readings.slice(1).map((reading, index) => (reading.at.getTime() - readings[index].at.getTime()) / 60_000);
  const intervalMinutes = gaps[0];
  if (![15, 30, 60].includes(intervalMinutes) || gaps.some((gap) => gap !== intervalMinutes)) {
    throw new Error("Readings must use one continuous 15, 30, or 60-minute interval without duplicates or gaps.");
  }
  const hourlyEnergy = new Array(24).fill(0) as number[];
  const hourlyHours = new Array(24).fill(0) as number[];
  const days = new Set<string>();
  let peakKw = 0;
  for (const reading of readings) {
    const hour = reading.localHour;
    const durationHours = intervalMinutes / 60;
    const powerKw = powerIndex >= 0 ? reading.value : reading.value / durationHours;
    const energyKwh = powerKw * durationHours;
    hourlyEnergy[hour] += energyKwh;
    hourlyHours[hour] += durationHours;
    peakKw = Math.max(peakKw, powerKw);
    days.add(reading.localDate);
  }
  const sampleDays = days.size;
  const hourlyKw = hourlyEnergy.map((energy, hour) => hourlyHours[hour] > 0 ? energy / hourlyHours[hour] : 0);
  const dailyKwh = hourlyEnergy.reduce((sum, energy) => sum + energy, 0) / sampleDays;
  const warnings = sampleDays < 7 ? ["Fewer than seven days were supplied; seasonal and weekday variation may be understated."] : [];
  return { hourlyKw, dailyKwh, peakKw, intervalMinutes, sampleDays, warnings };
}
