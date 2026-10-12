import { expect, it } from "vitest";
import { parseMeasuredReadings, summarizeMeasuredReadings } from "./measured-readings";
import { baseFixture } from "./engine/fixtures";
import { runPreview } from "./engine";
const csv = 'timestamp,solar_kw,load_kw,grid_import_kw\n2026-10-01T10:00:00+03:00,2,4,1\n2026-10-01T10:30:00+03:00,4,6,2\n2026-10-01T11:00:00+03:00,6,8,3';
it("integrates measured endpoints without inventing a final interval", () => {
  const summary = summarizeMeasuredReadings(parseMeasuredReadings(csv));
  expect(summary.metrics.map(m => m.actualKwh)).toEqual([4, 6, 2]); expect(summary.metrics.map(m => m.coveredHours)).toEqual([1, 1, 1]);
  expect(summary.metrics[0].modelledKwh).toBeNull();
});
it("accepts explicit kW exporter headings and treats blanks as missing", () => {
  const summary = summarizeMeasuredReadings(parseMeasuredReadings(csv.replace('timestamp,solar_kw,load_kw,grid_import_kw', 'Time,PV power (kW),Load power (kW),Grid import (kW)').replace('10:30:00+03:00,4,6,2', '10:30:00+03:00,,6,2')));
  expect(summary.metrics[0].coveredHours).toBe(0); expect(summary.metrics[0].missingReadings).toBe(1); expect(summary.metrics[1].actualKwh).toBe(6);
});
it("compares only covered intervals against the saved site's local hourly profile", () => {
  const inputs = baseFixture(), outputs = runPreview(inputs); inputs.site.timezone = "Africa/Nairobi";
  outputs.hours.forEach(h => { h.solarAcKw = h.hour; });
  const before = JSON.stringify({ inputs, outputs });
  const summary = summarizeMeasuredReadings(parseMeasuredReadings(csv), 'hash', { inputs, outputs });
  expect(summary.metrics[0].modelledKwh).toBeCloseTo(10); expect(JSON.stringify({ inputs, outputs })).toBe(before);
});
it("excludes long gaps and incomplete endpoints instead of filling zeros", () => {
  const readings = parseMeasuredReadings(csv); readings.push({ ...readings[2], timestamp: '2026-10-02T11:00:00+03:00' });
  const summary = summarizeMeasuredReadings(readings); expect(summary.skippedGaps).toBe(1); expect(summary.metrics[0].actualKwh).toBe(4);
});
it("rejects duplicates, reversed timestamps, missing offsets, unsupported units and invalid cadence", () => {
  const readings = parseMeasuredReadings(csv);
  expect(() => summarizeMeasuredReadings([...readings, readings[2]])).toThrow('strictly increasing');
  expect(() => summarizeMeasuredReadings([...readings].reverse())).toThrow('strictly increasing');
  expect(() => parseMeasuredReadings(csv.replaceAll('+03:00', ''))).toThrow('timezone');
  expect(() => parseMeasuredReadings(csv.replace('solar_kw,load_kw,grid_import_kw', 'solar_w,load_w,grid_w'))).toThrow('kW');
  expect(() => summarizeMeasuredReadings(parseMeasuredReadings(csv.replace('10:30:', '10:10:')))).toThrow('15, 30 or 60');
});
it("rejects all-missing data and duplicate aliases", () => {
  expect(() => summarizeMeasuredReadings(parseMeasuredReadings('timestamp,solar_kw\n2026-10-01T10:00:00Z,\n2026-10-01T11:00:00Z,'))).toThrow('No measured');
  expect(() => parseMeasuredReadings('timestamp,Time,solar_kw\na,a,1\nb,b,2')).toThrow('CSV needs');
});
