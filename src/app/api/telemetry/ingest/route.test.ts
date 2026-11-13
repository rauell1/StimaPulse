import { beforeEach, describe, expect, it, vi } from "vitest";
import { baseFixture } from "@/domain/engine/fixtures";
import { runAuthoritativeServer } from "@/domain/engine";

const mockAuthSession = vi.fn();
const mockGetWorkspaceContext = vi.fn();
const mockResolveActor = vi.fn();
const mockCan = vi.fn();
const mockRateCheck = vi.fn();
const mockSelectSiteRows = vi.fn();
const mockSelectRunRows = vi.fn();
const mockInsertValues = vi.fn();
const mockExecute = vi.fn();

vi.mock("@/lib/auth", () => ({
  auth: { getSession: () => mockAuthSession() },
}));
vi.mock("@/features/workspace/queries", () => ({
  getWorkspaceContext: () => mockGetWorkspaceContext(),
}));
vi.mock("@/lib/authz/membership", () => ({
  resolveActor: (...args: unknown[]) => mockResolveActor(...args),
}));
vi.mock("@/lib/authz/policy", () => ({
  can: (...args: unknown[]) => mockCan(...args),
}));
vi.mock("@/lib/security/rate-limit", async () => {
  const actual = await vi.importActual<typeof import("@/lib/security/rate-limit")>(
    "@/lib/security/rate-limit",
  );
  return {
    ...actual,
    apiRateLimiter: { check: (...args: unknown[]) => mockRateCheck(...args) },
  };
});

vi.mock("@/db", () => ({
  db: () => ({
    select: () => ({
      from: () => ({
        where: () => ({
          limit: () => mockSelectSiteRows(),
        }),
        innerJoin: () => ({
          where: () => ({
            orderBy: () => ({
              limit: () => mockSelectRunRows(),
            }),
          }),
        }),
      }),
    }),
    insert: () => ({ values: (...args: unknown[]) => mockInsertValues(...args) }),
    execute: (...args: unknown[]) => mockExecute(...args),
  }),
}));

import { POST } from "./route";

describe("POST /api/telemetry/ingest", () => {
  const siteId = "11111111-1111-4111-8111-111111111111";
  const orgId = "22222222-2222-4222-8222-222222222222";
  const runId = "33333333-3333-4333-8333-333333333333";

  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.TELEMETRY_INGEST_SECRET;
    mockRateCheck.mockResolvedValue({ allowed: true, available: true });
    mockAuthSession.mockResolvedValue({ data: { user: { id: "user-1" } } });
    mockGetWorkspaceContext.mockResolvedValue({ organization: { id: orgId } });
    mockResolveActor.mockResolvedValue({ role: "admin" });
    mockCan.mockReturnValue(true);
    mockInsertValues.mockResolvedValue([]);
    mockExecute.mockResolvedValue({ rows: [{ id: runId }] });
  });

  it("rejects unauthenticated requests when no session or bearer secret is supplied", async () => {
    mockAuthSession.mockResolvedValue({ data: null });
    const req = new Request("https://app.stimapulse.com/api/telemetry/ingest", {
      method: "POST",
      body: JSON.stringify({}),
    });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it("ingests Deye vendor telemetry via configured secret and returns performance drift alerts", async () => {
    process.env.TELEMETRY_INGEST_SECRET = "ingest-secret-123";
    mockAuthSession.mockResolvedValue({ data: null });
    const inputs = baseFixture();
    inputs.battery.reserveFrac = 0.2;
    const outputs = runAuthoritativeServer(inputs);

    mockSelectSiteRows.mockResolvedValue([
      { id: siteId, organizationId: orgId, timezone: "Africa/Nairobi" },
    ]);
    mockSelectRunRows.mockResolvedValue([
      { id: runId, inputs, outputs },
    ]);

    const req = new Request("https://app.stimapulse.com/api/telemetry/ingest", {
      method: "POST",
      headers: {
        authorization: "Bearer ingest-secret-123",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        siteId,
        vendor: "deye-solarman",
        intervalMinutes: 60,
        samples: [
          {
            deviceSn: "DEYE-1",
            collectTime: "2026-11-13T09:00:00Z",
            generationPower: 300,
            consumptionPower: 3000,
            wirePower: 2700,
            soc: 11,
          },
        ],
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.runId).toBe(runId);
    expect(json.evaluation.vendor).toBe("deye-solarman");
    expect(json.evaluation.alerts.length).toBeGreaterThan(0);
    expect(mockExecute).toHaveBeenCalledTimes(1);
  });
});
