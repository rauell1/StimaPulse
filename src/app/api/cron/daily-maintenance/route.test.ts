vi.mock("@/lib/operations/heartbeat-store", () => ({ recordHeartbeat: vi.fn().mockResolvedValue(undefined) }));
import { del } from "@vercel/blob";
import { cacheSet } from "@/lib/cache/redis";
import { recordHeartbeat } from "@/lib/operations/heartbeat-store";
vi.mock("@vercel/blob", () => ({ del: vi.fn().mockResolvedValue(undefined) }));
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "./route";

vi.mock("@/db", () => ({
  db: () => ({
    execute: () => Promise.resolve({ rows: [{ id: "rfq-1" }] }),
    select: () => ({
      from: () => ({
        where: () => Promise.resolve([{ id: "mock-id-1" }, { id: "mock-id-2" }]),
      }),
    }),
    update: () => ({
      set: () => ({
        where: () => ({
          returning: () => Promise.resolve([{ id: "rfq-1" }]),
        }),
      }),
    }),
    delete: () => ({
      where: () => ({
        returning: () => Promise.resolve([{ id: "item-1" }, { id: "item-2" }]),
      }),
    }),
  }),
}));

vi.mock("@/lib/cache/redis", () => ({
  cacheSet: vi.fn().mockResolvedValue(undefined),
  cacheGet: vi.fn().mockResolvedValue(null),
}));

vi.mock("@/lib/solar/nasa-power", () => ({
  fetchSolarResource: vi.fn().mockResolvedValue({
    ok: true,
    peakSunHours: 5.8,
    monthlyPeakSunHours: [5.5, 5.8, 6.0],
    monthlyAmbientTempC: [22, 23, 24],
    source: "mock NASA POWER",
    datasetVersion: "mock-v1",
  }),
}));

describe("/api/cron/daily-maintenance (all 5 maintenance crons)", () => {
  const originalEnv = process.env.CRON_SECRET;
  const TEST_SECRET = "test_cron_secret_1234567890abcdef";

  beforeEach(() => {
    process.env.CRON_SECRET = TEST_SECRET;
    // The tariff task refuses surcharge evidence older than 90 days, so pin the
    // clock inside the bundled catalog's window instead of using today's date.
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-10-15T06:00:00Z") });
    vi.stubGlobal("fetch",vi.fn().mockResolvedValue(Response.json({time_last_update_unix:Math.floor(Date.now()/1000),rates:{USD:1,KES:130,TZS:2600,UGX:3750,RWF:1300,EUR:0.92,GBP:0.79,ZAR:18.5}})));
  });

  afterEach(() => {
    process.env.CRON_SECRET = originalEnv;
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("returns 500 if CRON_SECRET is not configured on the server", async () => {
    delete process.env.CRON_SECRET;

    const req = new Request("http://localhost/api/cron/daily-maintenance", {
      method: "POST",
      headers: { Authorization: `Bearer ${TEST_SECRET}` },
    });

    const res = await POST(req);
    expect(res.status).toBe(500);
    const json = await res.json();
    expect(json.error).toMatch(/CRON_SECRET is not configured/);
  });

  it("returns 401 if Authorization header is missing", async () => {
    const req = new Request("http://localhost/api/cron/daily-maintenance", {
      method: "POST",
    });

    const res = await POST(req);
    expect(res.status).toBe(401);
    const json = await res.json();
    expect(json.error).toBe("Unauthorized");
  });

  it("returns 401 if Authorization token does not match CRON_SECRET", async () => {
    const req = new Request("http://localhost/api/cron/daily-maintenance", {
      method: "POST",
      headers: { Authorization: "Bearer wrong_secret" },
    });

    const res = await POST(req);
    expect(res.status).toBe(401);
    const json = await res.json();
    expect(json.error).toBe("Unauthorized");
  });

  it("executes all 5 tasks successfully via POST with valid Bearer token", async () => {
    const req = new Request("http://localhost/api/cron/daily-maintenance", {
      method: "POST",
      headers: { Authorization: `Bearer ${TEST_SECRET}` },
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = await res.json();

    expect(json.ok).toBe(true);
    expect(typeof json.durationMs).toBe("number");

    // Task 1: Foreign Exchange
    expect(json.tasks.fx.status).toBe("ok");
    expect(json.tasks.fx.baseCurrency).toBe("USD");
    expect(json.tasks.fx.currenciesTracked).toBeGreaterThan(5);

    // Task 2: Supplier RFQ Alerts & Expiries
    expect(json.tasks.rfqAlerts.status).toBe("ok");
    expect(typeof json.tasks.rfqAlerts.expiredInvitesDetected).toBe("number");
    expect(typeof json.tasks.rfqAlerts.remindersRequiredWithin48h).toBe("number");

    // Task 3: Solar & Weather Warmup
    expect(json.tasks.solarWeatherCache.status).toBe("ok");
    expect(json.tasks.solarWeatherCache.hubsWarmedCount).toBe(7);
    expect(json.tasks.solarWeatherCache.locations.length).toBe(7);

    // Task 4: EPRA Utility Tariff Adjustments
    expect(json.tasks.epraTariffAdjustments.status).toBe("ok");
    expect(json.tasks.epraTariffAdjustments.regulatoryBody).toBe("EPRA Kenya");
    expect(json.tasks.epraTariffAdjustments.activeTariffProfilesCount).toBeGreaterThan(0);

    // Task 5: Database Hygiene & Audit Log Archival
    expect(json.tasks.databaseHygiene.status).toBe("ok");
    expect(json.tasks.databaseHygiene.purgedExpiredTokens).toBe(2);
    expect(json.tasks.databaseHygiene.purgedSoftDeletedScenarios).toBe(2);
    expect(json.tasks.databaseHygiene.purgedSoftDeletedAssets).toBe(2);
    expect(json.tasks.databaseHygiene.archivedAuditLogsEligible).toBe(2);
  });

  it("executes successfully via GET with valid Bearer token", async () => {
    const req = new Request("http://localhost/api/cron/daily-maintenance", {
      method: "GET",
      headers: { Authorization: `Bearer ${TEST_SECRET}` },
    });

    const res = await GET(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.tasks.fx.status).toBe("ok");
    expect(json.tasks.solarWeatherCache.status).toBe("ok");
    expect(json.tasks.epraTariffAdjustments.status).toBe("ok");
  });
});

it("signals cleanup failure and retains retryable references when Blob is unavailable", async () => {
  process.env.CRON_SECRET = "test_cron_secret_1234567890abcdef";
  vi.mocked(del).mockRejectedValueOnce(new Error("storage unavailable"));
  const response = await POST(new Request("https://test/api/cron/daily-maintenance", { method: "POST", headers: { Authorization: "Bearer test_cron_secret_1234567890abcdef" } }));
  expect(response.status).toBe(503);
  expect((await response.json()).ok).toBe(false);
  expect(vi.mocked(recordHeartbeat)).toHaveBeenLastCalledWith("daily-maintenance", "failed", expect.objectContaining({ failedTasks: expect.arrayContaining(["databaseHygiene"]) }));
});

it("does not overwrite live FX evidence with a benchmark when the provider fails",async()=>{
  vi.stubEnv("CRON_SECRET","fx-test-secret-123456789");vi.stubGlobal("fetch",vi.fn().mockRejectedValue(new Error("offline")));
  vi.mocked(cacheSet).mockClear();
  try {
    const response=await POST(new Request("http://localhost/api/cron/daily-maintenance",{headers:{authorization:"Bearer fx-test-secret-123456789"},method:"POST"}));
    expect((await response.json()).tasks.fx.status).toBe("error");
    expect(vi.mocked(cacheSet).mock.calls.some(call=>call[0]==="fx_rates_usd")).toBe(false);
  }finally{vi.unstubAllGlobals();vi.unstubAllEnvs();}
});
