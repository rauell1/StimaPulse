import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  secret: "at-least-sixteen-secret",
  dispatch: vi.fn(),
  queue: vi.fn(),
  decide: vi.fn(),
  finish: vi.fn(),
  mark: vi.fn(),
}));
vi.mock("@/lib/config/runtime", () => ({ runtimeConfig: () => ({ CRON_SECRET: mocks.secret }) }));
vi.mock("@/lib/billing/notifications", () => ({ dispatchPlanNotifications: mocks.dispatch }));
vi.mock("@/lib/billing/renewals", () => ({ queuePlanRenewals: mocks.queue }));
vi.mock("@/lib/billing/work-signal", () => ({
  planNotificationsDecision: mocks.decide,
  finishPlanNotifications: mocks.finish,
  markPlanNotificationsPending: mocks.mark,
}));
import { GET, POST } from "./route";
const request = (authorization = `Bearer ${mocks.secret}`) => new Request("https://example.test/api/cron/plan-notifications", { headers: { authorization } });
beforeEach(() => {
  vi.resetAllMocks();
  mocks.secret = "at-least-sixteen-secret";
  mocks.dispatch.mockResolvedValue({ sent: 2, failed: 0, outstanding: 0, needsAttention: 0 });
  mocks.decide.mockResolvedValue({ skip: false, token: "1:a", reason: "work_pending" });
  mocks.finish.mockResolvedValue(undefined);
  mocks.mark.mockResolvedValue(undefined);
});
it("requires configured cron credentials and the exact bearer scheme before touching Redis", async () => {
  expect((await GET(request("wrong"))).status).toBe(401);
  expect((await GET(request(mocks.secret))).status).toBe(401);
  expect(mocks.decide).not.toHaveBeenCalled();
  expect(mocks.dispatch).not.toHaveBeenCalled();
  expect(mocks.queue).not.toHaveBeenCalled();
  mocks.secret = "";
  expect((await GET(request())).status).toBe(503);
});
it("processes scheduled GET and POST calls and records remaining outbox work", async () => {
  expect((await GET(request())).status).toBe(200);
  expect(mocks.finish).toHaveBeenCalledWith("1:a", 0);
  expect((await POST(request())).status).toBe(200);
});
it("skips the database when no notifications are marked pending", async () => {
  mocks.decide.mockResolvedValue({ skip: true });
  const response = await GET(request());
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    sent: 0,
    failed: 0,
    outstanding: 0,
    needsAttention: 0,
    skipped: true,
    reason: "no_pending_notifications",
  });
  expect(mocks.queue).not.toHaveBeenCalled();
  expect(mocks.dispatch).not.toHaveBeenCalled();
  expect(mocks.finish).not.toHaveBeenCalled();
});
it("surfaces failed delivery without exposing provider or database errors", async () => {
  mocks.dispatch.mockResolvedValue({ failed: 1, outstanding: 1, needsAttention: 0 });
  expect((await GET(request())).status).toBe(503);
  expect(mocks.finish).toHaveBeenLastCalledWith("1:a", 1);
  // Permanently exhausted rows (needsAttention) still return 503, but do not keep
  // re-arming the pending marker when zero retryable rows remain.
  mocks.dispatch.mockResolvedValue({ failed: 0, outstanding: 2, needsAttention: 2 });
  expect((await GET(request())).status).toBe(503);
  expect(mocks.finish).toHaveBeenLastCalledWith("1:a", 0);
  mocks.dispatch.mockRejectedValue(new Error("private provider content"));
  const response = await GET(request());
  expect(response.status).toBe(503);
  expect(await response.text()).not.toContain("private provider");
  expect(mocks.mark).toHaveBeenCalledTimes(1);
});
