import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  dispatchOutbox: vi.fn(),
  execute: vi.fn(),
  deleteAccount: vi.fn(),
  recordHeartbeat: vi.fn(),
  secret: "test-cron-secret-abcdef123456",
}));

vi.mock("@/lib/config/runtime", () => ({
  runtimeConfig: () => ({ CRON_SECRET: mocks.secret }),
}));

vi.mock("@/lib/jobs/outbox", () => ({
  dispatchOutbox: mocks.dispatchOutbox,
}));

vi.mock("@/features/account-deletion/service", () => ({
  deleteAccount: mocks.deleteAccount,
}));

vi.mock("@/lib/operations/heartbeat-store", () => ({
  recordHeartbeat: mocks.recordHeartbeat,
}));

vi.mock("@/db", () => ({
  db: () => ({
    execute: mocks.execute,
  }),
}));

import { GET } from "./route";

describe("GET /api/cron/reconcile-jobs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.dispatchOutbox.mockResolvedValue({ processed: 2, succeeded: 2, failed: 0 });
    mocks.execute.mockResolvedValue({ rows: [] });
    mocks.deleteAccount.mockResolvedValue({});
    mocks.recordHeartbeat.mockResolvedValue({});
  });

  it("returns 401 when Authorization header is missing or invalid", async () => {
    const noAuth = new Request("https://stimapulse.com/api/cron/reconcile-jobs");
    const noAuthRes = await GET(noAuth);
    expect(noAuthRes.status).toBe(401);

    const wrongAuth = new Request("https://stimapulse.com/api/cron/reconcile-jobs", {
      headers: { Authorization: "Bearer wrong-secret" },
    });
    const wrongAuthRes = await GET(wrongAuth);
    expect(wrongAuthRes.status).toBe(401);
  });

  it("executes reconciliation successfully when valid Bearer token provided", async () => {
    const valid = new Request("https://stimapulse.com/api/cron/reconcile-jobs", {
      headers: { Authorization: `Bearer ${mocks.secret}` },
    });
    const response = await GET(valid);
    expect(response.status).toBe(200);
    expect(mocks.dispatchOutbox).toHaveBeenCalled();
    expect(mocks.recordHeartbeat).toHaveBeenCalledWith("job-dispatcher", "ok", expect.any(Object));
  });
});
