import { z } from "zod";
import { csvNumber, readCsv } from "./delimited-text";
import type { PreviewInputs, PreviewResult } from "./schema";
const readingSchema = z.object({ timestamp: z.iso.datetime({ offset: true }), solarKw: z.number().finite().min(0).max(1_000_000).nullable(), loadKw: z.number().finite().min(0).max(1_000_000).nullable(), gridImportKw: z.number().finite().min(0).max(1_000_000).nullable() });
export type MeasuredReading = z.infer<typeof readingSchema>;
export interface MeasuredReadingsSummary {
  version: "1"; sourceHash: string; periodStart: string; periodEnd: string; readings: number; skippedGaps: number;
  metrics: Array<{ label: string; actualKwh: number; coveredHours: number; missingReadings: number; modelledKwh: number | null }>;
  basis: "Saved representative-day hourly profile over the covered intervals; not weather-adjusted or an annual forecast";
}
const aliases: Record<string, string> = { time: "timestamp", "date time": "timestamp", "pv power (kw)": "solar_kw", "solar power (kw)": "solar_kw", "load power (kw)": "load_kw", "grid import (kw)": "grid_import_kw" };
export function parseMeasuredReadings(csv: string): MeasuredReading[] {
  if (csv.length > 2_000_000) throw new Error("Use a CSV smaller than 2 MB.");
  const rows = readCsv(csv), original = rows[0] ?? [];
  const header = original.map(s => aliases[s.toLowerCase()] ?? s.toLowerCase());
  if (new Set(header).size !== header.length || !header.includes("timestamp") || !["solar_kw", "load_kw", "grid_import_kw"].some(key => header.includes(key))) throw new Error("CSV needs timestamp and at least one of solar_kw, load_kw or grid_import_kw. Power must be in kW.");
  if (rows.length < 3 || rows.length > 35137) throw new Error("Provide 2 to 35,136 readings.");
  return rows.slice(1).map((row, index) => {
    const value = (key: string) => { const cell = row[header.indexOf(key)]; return cell === undefined || cell === "" ? null : csvNumber(cell, key); };
    try { return readingSchema.parse({ timestamp: row[header.indexOf("timestamp")], solarKw: value("solar_kw"), loadKw: value("load_kw"), gridImportKw: value("grid_import_kw") }); }
    catch { throw new Error(`Row ${index + 2}: use explicit timezone timestamps and non-negative power readings in kW. Leave missing readings blank.`); }
  });
}
export function summarizeMeasuredReadings(readings: MeasuredReading[], sourceHash = "", reference?: { inputs: PreviewInputs; outputs: PreviewResult }): MeasuredReadingsSummary {
  const metrics = ([['solarKw', 'Solar generation'], ['loadKw', 'Site consumption'], ['gridImportKw', 'Grid imports']] as const).filter(([key]) => readings.some(r => r[key] !== null)).map(([key, label]) => ({ key, label, actualKwh: 0, coveredHours: 0, missingReadings: readings.filter(r => r[key] === null).length, modelledKwh: reference ? 0 : null }));
  if (!metrics.length) throw new Error("No measured power readings are present.");
  const formatter = reference ? new Intl.DateTimeFormat("en-GB", { timeZone: reference.inputs.site.timezone, hour: "numeric", minute: "numeric", second: "numeric", hourCycle: "h23" }) : null;
  let skippedGaps = 0;
  for (let index = 1; index < readings.length; index++) {
    const previous = readings[index - 1], current = readings[index], start = Date.parse(previous.timestamp), end = Date.parse(current.timestamp), minutes = (end - start) / 60_000;
    if (minutes <= 0) throw new Error("Timestamps must be strictly increasing with no duplicates, including equivalent timezone timestamps.");
    if (minutes > 60) { skippedGaps++; continue; }
    if (![15, 30, 60].includes(minutes)) throw new Error("Use readings at 15, 30 or 60-minute intervals. Gaps longer than an hour are excluded.");
    for (const metric of metrics) {
      const a = previous[metric.key], b = current[metric.key]; if (a === null || b === null) continue;
      metric.actualKwh += (a + b) / 2 * minutes / 60; metric.coveredHours += minutes / 60;
      if (reference && formatter) {
        // Split at local hour boundaries, and at most every 15 minutes across timezone transitions.
        for (let time = start; time < end;) {
          const parts = formatter.formatToParts(new Date(time));
          const part = (type: string) => Number(parts.find(p => p.type === type)?.value ?? 0);
          const untilHour = (60 - part("minute")) * 60_000 - part("second") * 1000 - time % 1000;
          const next = Math.min(end, time + untilHour, time + 15 * 60_000);
          const hour = part("hour");
          const flow = reference.outputs.hours.find(h => h.hour === hour);
          if (!flow) throw new Error("Saved hourly reference is incomplete.");
          const kw = metric.key === "solarKw" ? flow.solarAcKw : metric.key === "loadKw" ? flow.loadKw : flow.gridImportKw;
          metric.modelledKwh! += kw * (next - time) / 3_600_000; time = next;
        }
      }
    }
  }
  if (!metrics.some(m => m.coveredHours > 0)) throw new Error("No complete, supported intervals remain. Provide consecutive readings with measured endpoints.");
  return { version: "1", sourceHash, periodStart: readings[0].timestamp, periodEnd: readings.at(-1)!.timestamp, readings: readings.length, skippedGaps, metrics: metrics.map(metric => ({ label: metric.label, actualKwh: metric.actualKwh, coveredHours: metric.coveredHours, missingReadings: metric.missingReadings, modelledKwh: metric.modelledKwh })), basis: "Saved representative-day hourly profile over the covered intervals; not weather-adjusted or an annual forecast" };
}
