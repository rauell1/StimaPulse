import { z } from "zod";
import type { PreviewInputs, PreviewResult } from "@/domain/schema";
import {
  reconcileTelemetry,
  telemetrySampleSchema,
  type TelemetrySample,
} from "./telemetry";

export const TELEMETRY_VENDORS = [
  "stimapulse",
  "deye-solarman",
  "soliscloud",
  "huawei-fusionsolar",
] as const;

export type TelemetryVendor = (typeof TELEMETRY_VENDORS)[number];

export interface TelemetryDriftAlert {
  code:
    | "low-solar-performance"
    | "excess-grid-import"
    | "battery-low-reserve"
    | "stale-telemetry";
  severity: "info" | "warning" | "critical";
  title: string;
  message: string;
  observedValue: number | null;
  expectedValue: number | null;
}

export interface TelemetryIngestEvaluation {
  ingestedAt: string;
  vendor: TelemetryVendor;
  sampleCount: number;
  latestTimestamp: string;
  reconciliation: ReturnType<typeof reconcileTelemetry>;
  alerts: TelemetryDriftAlert[];
}

export const telemetryIngestRequestSchema = z.object({
  siteId: z.string().uuid(),
  runId: z.string().uuid().optional(),
  vendor: z.enum(TELEMETRY_VENDORS).default("stimapulse"),
  intervalMinutes: z
    .union([z.literal(1), z.literal(5), z.literal(15), z.literal(30), z.literal(60)])
    .optional(),
  samples: z.array(z.record(z.string(), z.unknown())).min(1).max(288),
});

export type TelemetryIngestRequest = z.infer<typeof telemetryIngestRequestSchema>;

function toNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function toIsoTimestamp(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value)) {
    // Support seconds vs milliseconds epoch cleanly.
    const ms = value < 1e12 ? value * 1000 : value;
    return new Date(ms).toISOString();
  }
  if (typeof value === "string" && value.trim()) {
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) return new Date(parsed).toISOString();
    const numeric = Number(value);
    if (Number.isFinite(numeric)) {
      const ms = numeric < 1e12 ? numeric * 1000 : numeric;
      return new Date(ms).toISOString();
    }
  }
  throw new Error("Invalid telemetry sample timestamp.");
}

function normalizeSocFrac(raw: number | null): number | null {
  if (raw === null) return null;
  const frac = raw > 1 ? raw / 100 : raw;
  return Math.max(0, Math.min(1, frac));
}

function wattsOrKwToKw(value: number | null, unitHintWatts: boolean): number | null {
  if (value === null) return null;
  return unitHintWatts ? value / 1000 : value;
}

export function normalizeVendorTelemetry(
  request: TelemetryIngestRequest,
): TelemetrySample[] {
  const defaultInterval = request.intervalMinutes ?? 15;

  return request.samples.map((raw, index) => {
    if (request.vendor === "stimapulse") {
      return telemetrySampleSchema.parse({
        intervalMinutes: defaultInterval,
        source: "stimapulse",
        sourceDeviceId: "site-meter",
        loadKw: null,
        gridImportKw: null,
        gridExportKw: null,
        batteryKw: null,
        batterySocFrac: null,
        generatorKw: null,
        evChargingKw: null,
        pumpKw: null,
        waterFlowM3H: null,
        quality: "measured",
        ...raw,
        siteId: request.siteId,
      });
    }

    if (request.vendor === "deye-solarman") {
      const wattsMode =
        raw.generationPower !== undefined ||
        raw.pvPowerW !== undefined ||
        raw.consumptionPower !== undefined;
      const pvKw = wattsOrKwToKw(
        toNumberOrNull(raw.pvKw ?? raw.generationPower ?? raw.pvPowerW),
        wattsMode && raw.pvKw === undefined,
      );
      const loadKw = wattsOrKwToKw(
        toNumberOrNull(raw.loadKw ?? raw.consumptionPower ?? raw.usePower),
        wattsMode && raw.loadKw === undefined,
      );
      const signedGridKw = wattsOrKwToKw(
        toNumberOrNull(raw.gridPower ?? raw.wirePower),
        wattsMode && raw.gridImportKw === undefined,
      );
      const gridImportKw =
        toNumberOrNull(raw.gridImportKw) ??
        (signedGridKw !== null ? Math.max(0, signedGridKw) : null);
      const gridExportKw =
        toNumberOrNull(raw.gridExportKw) ??
        (signedGridKw !== null ? Math.max(0, -signedGridKw) : null);
      const batteryKw = wattsOrKwToKw(
        toNumberOrNull(raw.batteryKw ?? raw.chargePower ?? raw.batteryPower),
        wattsMode && raw.batteryKw === undefined,
      );
      return telemetrySampleSchema.parse({
        siteId: request.siteId,
        timestamp: toIsoTimestamp(raw.timestamp ?? raw.collectTime),
        intervalMinutes: toNumberOrNull(raw.intervalMinutes) ?? defaultInterval,
        source: "deye-solarman",
        sourceDeviceId: String(raw.deviceSn ?? raw.stationId ?? `deye-${index + 1}`),
        solarKw: pvKw !== null ? Math.max(0, pvKw) : null,
        loadKw: loadKw !== null ? Math.max(0, loadKw) : null,
        gridImportKw,
        gridExportKw,
        batteryKw,
        batterySocFrac: normalizeSocFrac(toNumberOrNull(raw.soc ?? raw.batterySoc)),
        generatorKw: toNumberOrNull(raw.generatorPower ?? raw.generatorKw),
        evChargingKw: null,
        pumpKw: null,
        waterFlowM3H: null,
        quality: raw.quality === "stale" ? "stale" : "measured",
      });
    }

    if (request.vendor === "soliscloud") {
      const pacKw = toNumberOrNull(raw.pac ?? raw.solarKw);
      const familyLoadKw = toNumberOrNull(raw.familyLoadPower ?? raw.loadKw);
      const psumKw = toNumberOrNull(raw.psum ?? raw.gridPower);
      return telemetrySampleSchema.parse({
        siteId: request.siteId,
        timestamp: toIsoTimestamp(raw.timestamp ?? raw.dataTimestamp),
        intervalMinutes: toNumberOrNull(raw.intervalMinutes) ?? defaultInterval,
        source: "soliscloud",
        sourceDeviceId: String(raw.inverterSn ?? raw.stationId ?? `solis-${index + 1}`),
        solarKw: pacKw !== null ? Math.max(0, pacKw) : null,
        loadKw: familyLoadKw !== null ? Math.max(0, familyLoadKw) : null,
        gridImportKw:
          toNumberOrNull(raw.gridImportKw) ??
          (psumKw !== null ? Math.max(0, -psumKw) : null),
        gridExportKw:
          toNumberOrNull(raw.gridExportKw) ??
          (psumKw !== null ? Math.max(0, psumKw) : null),
        batteryKw: toNumberOrNull(raw.batteryPower ?? raw.batteryKw),
        batterySocFrac: normalizeSocFrac(
          toNumberOrNull(raw.batteryCapacitySoc ?? raw.batterySoc),
        ),
        generatorKw: null,
        evChargingKw: null,
        pumpKw: null,
        waterFlowM3H: null,
        quality: raw.quality === "stale" ? "stale" : "measured",
      });
    }

    // huawei-fusionsolar
    const pvKw = toNumberOrNull(raw.pv_power ?? raw.active_power ?? raw.solarKw);
    const loadKw = toNumberOrNull(raw.load_power ?? raw.loadKw);
    const gridPowerKw = toNumberOrNull(raw.grid_power);
    return telemetrySampleSchema.parse({
      siteId: request.siteId,
      timestamp: toIsoTimestamp(raw.timestamp ?? raw.collectTime),
      intervalMinutes: toNumberOrNull(raw.intervalMinutes) ?? defaultInterval,
      source: "huawei-fusionsolar",
      sourceDeviceId: String(raw.devId ?? raw.stationCode ?? `huawei-${index + 1}`),
      solarKw: pvKw !== null ? Math.max(0, pvKw) : null,
      loadKw: loadKw !== null ? Math.max(0, loadKw) : null,
      gridImportKw:
        toNumberOrNull(raw.gridImportKw) ??
        (gridPowerKw !== null ? Math.max(0, -gridPowerKw) : null),
      gridExportKw:
        toNumberOrNull(raw.gridExportKw) ??
        (gridPowerKw !== null ? Math.max(0, gridPowerKw) : null),
      batteryKw: toNumberOrNull(raw.battery_power ?? raw.batteryKw),
      batterySocFrac: normalizeSocFrac(toNumberOrNull(raw.battery_soc ?? raw.soc)),
      generatorKw: null,
      evChargingKw: null,
      pumpKw: null,
      waterFlowM3H: null,
      quality: raw.quality === "stale" ? "stale" : "measured",
    });
  });
}

function siteHourFromTimestamp(timestamp: string, timeZone: string): number {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hour: "2-digit",
      hour12: false,
    }).formatToParts(new Date(timestamp));
    const rawHour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
    return Number.isFinite(rawHour) ? rawHour % 24 : 0;
  } catch {
    return new Date(timestamp).getUTCHours();
  }
}

export function evaluateTelemetryDrift(params: {
  vendor: TelemetryVendor;
  samples: TelemetrySample[];
  inputs: PreviewInputs;
  outputs: PreviewResult;
  timeZone: string;
  nowIso?: string;
}): TelemetryIngestEvaluation {
  const { vendor, samples, inputs, outputs, timeZone, nowIso } = params;
  const baselineByHour = new Map(outputs.hours.map((h) => [h.hour, h]));

  const expected = samples.map((sample) => {
    const hour = siteHourFromTimestamp(sample.timestamp, timeZone);
    const ref = baselineByHour.get(hour) ?? outputs.hours[0];
    return {
      timestamp: sample.timestamp,
      solarKw: ref?.solarAcKw ?? 0,
      loadKw: ref ? ref.loadKw + ref.evKw : 0,
      gridImportKw: ref?.gridImportKw ?? 0,
    };
  });

  const reconciliation = reconcileTelemetry(expected, samples);
  const alerts: TelemetryDriftAlert[] = [];

  if (
    reconciliation.solarPerformanceRatio !== null &&
    reconciliation.expectedSolarKwh > 0.2 &&
    reconciliation.solarPerformanceRatio < 0.85
  ) {
    const prPct = Math.round(reconciliation.solarPerformanceRatio * 100);
    alerts.push({
      code: "low-solar-performance",
      severity: reconciliation.solarPerformanceRatio < 0.7 ? "critical" : "warning",
      title: "Solar yield drift below modelled expectation",
      message: `Measured PV output is ${prPct}% of the modelled baseline (${reconciliation.actualSolarKwh.toFixed(1)} kWh vs ${reconciliation.expectedSolarKwh.toFixed(1)} kWh). Inspect for panel soiling, shading, or string trip.`,
      observedValue: Number(reconciliation.solarPerformanceRatio.toFixed(3)),
      expectedValue: 1,
    });
  }

  if (
    reconciliation.gridImportVarianceFrac !== null &&
    reconciliation.expectedGridKwh > 0.2 &&
    reconciliation.gridImportVarianceFrac > 0.25
  ) {
    const overPct = Math.round(reconciliation.gridImportVarianceFrac * 100);
    alerts.push({
      code: "excess-grid-import",
      severity: reconciliation.gridImportVarianceFrac > 0.5 ? "critical" : "warning",
      title: "Elevated utility grid draw",
      message: `Grid import exceeded modelled consumption by ${overPct}% (${reconciliation.actualGridKwh.toFixed(1)} kWh vs ${reconciliation.expectedGridKwh.toFixed(1)} kWh expected). Check demand spikes or inverter peak-shaving mode.`,
      observedValue: Number(reconciliation.actualGridKwh.toFixed(2)),
      expectedValue: Number(reconciliation.expectedGridKwh.toFixed(2)),
    });
  }

  const lowestSoc = samples
    .map((s) => s.batterySocFrac)
    .filter((v): v is number => v !== null)
    .reduce<number | null>((min, v) => (min === null || v < min ? v : min), null);

  if (
    inputs.battery.usableKwh > 0 &&
    lowestSoc !== null &&
    lowestSoc < inputs.battery.reserveFrac - 0.02
  ) {
    alerts.push({
      code: "battery-low-reserve",
      severity: "critical",
      title: "Battery below reserve threshold",
      message: `Observed minimum battery SOC reached ${Math.round(lowestSoc * 100)}%, below configured ${Math.round(inputs.battery.reserveFrac * 100)}% reserve.`,
      observedValue: Number((lowestSoc * 100).toFixed(1)),
      expectedValue: Number((inputs.battery.reserveFrac * 100).toFixed(1)),
    });
  }

  if (reconciliation.staleIntervals > 0 || reconciliation.completenessFrac < 0.7) {
    alerts.push({
      code: "stale-telemetry",
      severity: "warning",
      title: "Telemetry stream completeness warning",
      message: `Stream completeness is ${Math.round(reconciliation.completenessFrac * 100)}% with ${reconciliation.staleIntervals} stale intervals.`,
      observedValue: Number((reconciliation.completenessFrac * 100).toFixed(1)),
      expectedValue: 100,
    });
  }

  const latestTimestamp = samples
    .map((s) => s.timestamp)
    .sort()
    .at(-1) ?? new Date().toISOString();

  return {
    ingestedAt: nowIso ?? new Date().toISOString(),
    vendor,
    sampleCount: samples.length,
    latestTimestamp,
    reconciliation,
    alerts,
  };
}
