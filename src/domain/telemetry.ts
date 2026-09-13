import { z } from "zod";

export const telemetrySampleSchema = z.object({
  siteId: z.string().uuid(),
  timestamp: z.iso.datetime({ offset: true }),
  intervalMinutes: z.union([z.literal(1), z.literal(5), z.literal(15), z.literal(30), z.literal(60)]),
  source: z.string().min(1),
  sourceDeviceId: z.string().min(1),
  solarKw: z.number().min(0).nullable(),
  loadKw: z.number().min(0).nullable(),
  gridImportKw: z.number().min(0).nullable(),
  gridExportKw: z.number().min(0).nullable(),
  batteryKw: z.number().nullable(),
  batterySocFrac: z.number().min(0).max(1).nullable(),
  generatorKw: z.number().min(0).nullable(),
  evChargingKw: z.number().min(0).nullable(),
  pumpKw: z.number().min(0).nullable(),
  waterFlowM3H: z.number().min(0).nullable(),
  quality: z.enum(["measured", "estimated", "missing", "stale"]),
});

export type TelemetrySample = z.infer<typeof telemetrySampleSchema>;

export interface TelemetryAdapter {
  readonly provider: string;
  fetchSamples(siteExternalId: string, from: Date, to: Date): Promise<TelemetrySample[]>;
}

export function reconcileTelemetry(
  expected: Array<{ timestamp: string; solarKw: number; loadKw: number; gridImportKw: number }>,
  actualRaw: unknown[],
) {
  const actual = actualRaw.map((sample) => telemetrySampleSchema.parse(sample));
  const actualByTimestamp = new Map(actual.map((sample) => [Date.parse(sample.timestamp), sample]));
  if (actualByTimestamp.size !== actual.length) throw new Error("Duplicate telemetry timestamps; reconcile one device stream at a time.");
  if (new Set(actual.map(s => `${s.siteId}:${s.source}:${s.sourceDeviceId}`)).size > 1) throw new Error("Reconcile one site and device stream at a time.");
  let expectedSolarKwh = 0;
  let actualSolarKwh = 0;
  let expectedGridKwh = 0;
  let actualGridKwh = 0;
  let matched = 0;
  let stale = 0;
  let solarMatched = 0;
  let gridMatched = 0;
  for (const interval of expected) {
    const sample = actualByTimestamp.get(Date.parse(interval.timestamp));
    if (!sample || sample.quality === "missing") continue;
    matched++;
    if (sample.quality === "stale") { stale++; continue; }
    const hours = sample.intervalMinutes / 60;
    if (sample.solarKw !== null) {
      solarMatched++;
      expectedSolarKwh += interval.solarKw * hours;
      actualSolarKwh += sample.solarKw * hours;
    }
    if (sample.gridImportKw !== null) {
      gridMatched++;
      expectedGridKwh += interval.gridImportKw * hours;
      actualGridKwh += sample.gridImportKw * hours;
    }
  }
  return {
    expectedIntervals: expected.length,
    matchedIntervals: matched,
    completenessFrac: expected.length > 0 ? matched / expected.length : 0,
    staleIntervals: stale,
    solarMatchedIntervals: solarMatched,
    gridMatchedIntervals: gridMatched,
    solarPerformanceRatio: expectedSolarKwh > 0 ? actualSolarKwh / expectedSolarKwh : null,
    gridImportVarianceFrac: expectedGridKwh > 0 ? (actualGridKwh - expectedGridKwh) / expectedGridKwh : null,
    expectedSolarKwh,
    actualSolarKwh,
    expectedGridKwh,
    actualGridKwh,
  };
}
