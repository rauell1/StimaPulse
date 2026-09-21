import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "./route";

vi.mock("@/db", () => ({
  db: () => ({
    select: () => ({
      from: () => ({
        where: () => Promise.resolve([{ id: "mock-id" }]),
      }),
    }),
    delete: () => ({
      where: () => ({
        returning: () => Promise.resolve([{ id: "token-1" }, { id: "token-2" }]),
      }),
    }),
  }),
}));

vi.mock("@/lib/cache/redis", () => ({
  cacheSet: vi.fn().mockResolvedValue(undefined),
}));

describe("/api/cron/daily-maintenance", () => {
  const originalEnv = process.env.CRON_SECRET;
  const TEST_SECRET = "test_cron_secret_1234567890abcdef";

  beforeEach(() => {
    process.env.CRON_SECRET = TEST_SECRET;
  });

  afterEach(() => {
    process.env.CRON_SECRET = originalEnv;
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

  it("executes successfully via POST with valid Bearer token", async () => {
    const req = new Request("http://localhost/api/cron/daily-maintenance", {
      method: "POST",
      headers: { Authorization: `Bearer ${TEST_SECRET}` },
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.tasks.fx.status).toBe("ok");
    expect(json.tasks.fx.baseCurrency).toBe("USD");
    expect(json.tasks.rfqInvitations.status).toBe("ok");
    expect(json.tasks.tokenHygiene.status).toBe("ok");
    expect(json.tasks.tokenHygiene.purgedExpiredMpesaTokens).toBe(2);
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
  });
});
