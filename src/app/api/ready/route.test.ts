import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@neondatabase/serverless", () => ({ neon: () => async () => [{ ok: 1 }] }));
vi.mock("@/lib/config/env", () => ({ parseServerEnv: () => ({ DATABASE_URL: "postgres://ready-test" }) }));

describe("/api/ready optional solar service report", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("reports the hourly solar service as not configured without failing readiness", async () => {
    vi.stubEnv("SOLAR_SCIENCE_SERVICE_URL", "");
    const { GET } = await import("./route");
    const response = await GET();
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(JSON.stringify(body)).toContain('"solarScience":"not_configured"');
  });

  it("reports it as configured when the URL and token are set, never echoing them", async () => {
    vi.stubEnv("SOLAR_SCIENCE_SERVICE_URL", "https://solar.internal.example");
    vi.stubEnv("DECISION_SERVICE_TOKEN", "x".repeat(32));
    const { GET } = await import("./route");
    const text = await (await GET()).text();
    expect(text).toContain('"solarScience":"configured"');
    expect(text).not.toContain("solar.internal.example");
  });
});
