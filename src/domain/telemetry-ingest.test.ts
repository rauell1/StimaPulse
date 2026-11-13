import { describe, expect, it } from "vitest";
import { baseFixture } from "@/domain/engine/fixtures";
import { runAuthoritativeServer } from "@/domain/engine";
import {
  evaluateTelemetryDrift,
  normalizeVendorTelemetry,
  telemetryIngestRequestSchema,
} from "./telemetry-ingest";

describe("telemetry-ingest", () => {
  it("normalizes Deye/Solarman, SolisCloud, and Huawei FusionSolar payloads into TelemetrySamples", () => {
    const siteId = "11111111-1111-4111-8111-111111111111";

    const deyeReq = telemetryIngestRequestSchema.parse({
      siteId,
      vendor: "deye-solarman",
      samples: [
        {
          deviceSn: "DEYE-SN-001",
          collectTime: "2026-11-13T10:00:00Z",
          generationPower: 4200,
          consumptionPower: 2100,
          wirePower: -2100,
          batteryPower: 0,
          soc: 82,
        },
      ],
    });
    const deye = normalizeVendorTelemetry(deyeReq);
    expect(deye[0].solarKw).toBeCloseTo(4.2, 2);
    expect(deye[0].loadKw).toBeCloseTo(2.1, 2);
    expect(deye[0].gridExportKw).toBeCloseTo(2.1, 2);
    expect(deye[0].batterySocFrac).toBeCloseTo(0.82, 2);

    const solisReq = telemetryIngestRequestSchema.parse({
      siteId,
      vendor: "soliscloud",
      samples: [
        {
          inverterSn: "SOLIS-99",
          timestamp: "2026-11-13T11:00:00Z",
          pac: 5.5,
          familyLoadPower: 3.1,
          psum: -1.4,
          batteryCapacitySoc: 64,
        },
      ],
    });
    const solis = normalizeVendorTelemetry(solisReq);
    expect(solis[0].solarKw).toBe(5.5);
    expect(solis[0].gridImportKw).toBe(1.4);
    expect(solis[0].batterySocFrac).toBeCloseTo(0.64, 2);

    const huaweiReq = telemetryIngestRequestSchema.parse({
      siteId,
      vendor: "huawei-fusionsolar",
      samples: [
        {
          devId: "HW-SUN2000",
          collectTime: "2026-11-13T12:00:00Z",
          pv_power: 8.4,
          load_power: 6.2,
          grid_power: 2.2,
          battery_soc: 90,
        },
      ],
    });
    const huawei = normalizeVendorTelemetry(huaweiReq);
    expect(huawei[0].solarKw).toBe(8.4);
    expect(huawei[0].gridExportKw).toBe(2.2);
  });

  it("raises low-solar-performance and battery-low-reserve alerts when telemetry drifts from baseline", () => {
    const inputs = baseFixture();
    inputs.battery.reserveFrac = 0.2;
    const outputs = runAuthoritativeServer(inputs);
    const siteId = "11111111-1111-4111-8111-111111111111";

    // Force midday UTC hours to align with Africa/Nairobi midday (UTC+3 -> 09:00 UTC is 12:00 Nairobi).
    const samples = normalizeVendorTelemetry({
      siteId,
      vendor: "stimapulse",
      intervalMinutes: 60,
      samples: [
        {
          timestamp: "2026-11-13T08:00:00Z",
          solarKw: 0.4,
          loadKw: 3.0,
          gridImportKw: 2.6,
          batterySocFrac: 0.12,
        },
        {
          timestamp: "2026-11-13T09:00:00Z",
          solarKw: 0.5,
          loadKw: 3.0,
          gridImportKw: 2.5,
          batterySocFrac: 0.14,
        },
      ],
    });

    const evalResult = evaluateTelemetryDrift({
      vendor: "stimapulse",
      samples,
      inputs,
      outputs,
      timeZone: "Africa/Nairobi",
      nowIso: "2026-11-13T10:00:00Z",
    });

    expect(evalResult.alerts.some((a) => a.code === "low-solar-performance")).toBe(true);
    expect(evalResult.alerts.some((a) => a.code === "battery-low-reserve")).toBe(true);
  });
});
