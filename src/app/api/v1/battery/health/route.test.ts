import { describe, it, expect } from "vitest";
import { GET, POST, OPTIONS } from "./route";

describe("Public API: /api/v1/battery/health", () => {
  it("handles OPTIONS preflight request with CORS headers", async () => {
    const res = await OPTIONS();
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
  });

  it("handles GET request with query params", async () => {
    const req = new Request("https://solar.rauell.systems/api/v1/battery/health?usableKwh=60&ambientTempC=28&chemistry=LFP");
    const res = await GET(req);
    expect(res.status).toBe(200);

    const json = await res.json();
    expect(json.data).toBeDefined();
    expect(json.data.chemistry).toBe("LFP");
    expect(json.data.healthScore).toBeGreaterThan(0);
    expect(json.data.remainingUsefulLifeYears).toBeGreaterThan(0);
    expect(json.requestId).toBeDefined();
  });

  it("handles POST request with custom SOC profile and financial assumptions", async () => {
    const body = {
      usableKwh: 100,
      maxChargeKw: 50,
      maxDischargeKw: 50,
      ambientTempC: 32,
      chemistry: "LFP",
      capexMinor: 5_000_000_00,
      socByHour: [
        1.0, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3,
        0.4, 0.6, 0.8, 1.0, 1.0, 1.0, 0.9, 0.8,
        0.7, 0.6, 0.5, 0.4, 0.3, 0.4, 0.7, 1.0,
      ],
    };

    const req = new Request("https://solar.rauell.systems/api/v1/battery/health", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);

    const json = await res.json();
    expect(json.data.healthScore).toBeGreaterThanOrEqual(50);
    expect(json.data.lcosThroughputMinor).toBeGreaterThan(0);
    expect(json.data.degradationCurve.length).toBe(16);
  });

  it("returns 400 invalid_request on malformed input data", async () => {
    const req = new Request("https://solar.rauell.systems/api/v1/battery/health", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        usableKwh: -50, // invalid negative
        ambientTempC: 200, // exceeds max 65C
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error.code).toBe("invalid_request");
  });
});
