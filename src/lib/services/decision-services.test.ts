import { describe, expect, it, vi } from "vitest";
import { allFixtures } from "@/domain/engine/fixtures";
import {
  forecastRequestSchema,
  forecastResponseSchema,
  type ForecastResponse,
} from "@/domain/external-services";
import {
  callDecisionService,
  decisionServiceInputHash,
} from "@/domain/decision-service-transport";

const request = forecastRequestSchema.parse({
  contractVersion: "1",
  inputs: allFixtures()[0]!.inputs,
  horizonDays: 1,
  quantiles: ["p10", "p50", "p90"],
});

function options(fetcher?: typeof fetch) {
  return {
    url: "https://forecast.example.test/v1/forecast",
    token: "test-token-with-safe-length",
    fetcher,
  };
}

describe("decision service transport", () => {
  it("returns unavailable without calling the network when not configured", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const result = await callDecisionService(
      request,
      forecastRequestSchema,
      forecastResponseSchema,
      { ...options(fetcher), url: undefined },
    );

    expect(result.status).toBe("unavailable");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("accepts a validated response tied to the exact request hash", async () => {
    const payload: ForecastResponse = {
      status: "available",
      provenance: {
        service: "forecast-test",
        modelVersion: "test-1",
        generatedAt: "2026-08-02T00:00:00.000Z",
        inputHash: decisionServiceInputHash(request),
      },
      days: [{
        day: 1,
        solarKwh: { p10: 1, p50: 2, p90: 3 },
        demandKwh: { p10: 3, p50: 4, p90: 5 },
      }],
    };
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify(payload), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    const result = await callDecisionService(
      request,
      forecastRequestSchema,
      forecastResponseSchema,
      options(fetcher),
    );

    expect(result.status).toBe("available");
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("rejects a response produced for different inputs", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({
        status: "available",
        provenance: {
          service: "forecast-test",
          modelVersion: "test-1",
          generatedAt: "2026-08-02T00:00:00.000Z",
          inputHash: "0".repeat(64),
        },
        days: [],
      }), { status: 200 }),
    );

    const result = await callDecisionService(
      request,
      forecastRequestSchema,
      forecastResponseSchema,
      options(fetcher),
    );

    expect(result).toMatchObject({
      status: "unavailable",
      reasonCode: "validation-failed",
    });
  });
});
