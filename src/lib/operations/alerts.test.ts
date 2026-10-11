import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ load: vi.fn(), eval: vi.fn(), send: vi.fn(), env: { RESEND_API_KEY: "test-key", EMAIL_FROM: "test@example.com" } }));
vi.mock("./jobs", () => ({ loadOperationsStatus: mocks.load }));
vi.mock("./alert-store", async original => ({ ...await original<typeof import("./alert-store")>(), alertRedis: () => ({ eval: mocks.eval }) }));
vi.mock("@/lib/config/env", () => ({ serverEnv: () => mocks.env }));
vi.mock("@/lib/email/client", () => ({ sendEmail: mocks.send }));
import { monitorOperations, OPERATIONS_ALERT_RECIPIENTS } from "./alerts";
import { CLAIM_ALERT } from "./alert-store";
beforeEach(() => {
  vi.resetAllMocks();
  mocks.env.RESEND_API_KEY = "test-key";
  mocks.load.mockResolvedValue({ reasons: ["job_backlog_over_5_minutes", "scanner_health_details_missing"] });
  mocks.eval.mockImplementation(async (script: string, _keys: string[], args: unknown[]) => script === CLAIM_ALERT ? args[1] : 1);
  mocks.send.mockResolvedValue({ status: "sent", id: "fixture" });
});
it("sends both admins actionable branded emails without job content or credentials", async () => {
  expect((await monitorOperations()).notifications).toEqual({ sent: 2, suppressed: 0, failed: 0 });
  expect(mocks.send.mock.calls.map(call => call[0].to)).toEqual([...OPERATIONS_ALERT_RECIPIENTS]);
  const email = mocks.send.mock.calls[0][0];
  expect(email.subject).toContain("Action required");
  expect(email.text).toContain("setup-windows.ps1");
  expect(email.text).toContain("reconcile-jobs");
  expect(email.html).toContain('src="cid:');
  expect(email.text).not.toContain("test-key");
  expect(email.idempotencyKey).toMatch(/^operations\//);
});
it("does not send when the shared store suppresses an incident", async () => {
  mocks.eval.mockResolvedValue(null);
  expect((await monitorOperations()).notifications.suppressed).toBe(2);
  expect(mocks.send).not.toHaveBeenCalled();
});
it("reports database unavailability through email rather than leaking its exception", async () => {
  mocks.load.mockRejectedValue(new Error("sensitive database details"));
  expect((await monitorOperations()).reasons).toEqual(["operations_status_unavailable"]);
  expect(mocks.send.mock.calls[0][0].text).not.toContain("sensitive");
});
it("retains the claimed event and idempotency key when retrying uncertain deliveries", async () => {
  mocks.eval.mockImplementation(async (script: string) => script === CLAIM_ALERT
    ? JSON.stringify({ id: "stable-event", fingerprint: "error", checkedAt: "2026-10-10T00:00:00Z", lines: ["Stable incident content"] }) : 1);
  mocks.send.mockRejectedValueOnce(new Error("timeout"));
  expect((await monitorOperations()).notifications).toEqual({ sent: 1, suppressed: 0, failed: 1 });
  await monitorOperations();
  expect(mocks.send.mock.calls[0][0]).toEqual(mocks.send.mock.calls[2][0]);
});
it("sends recovery content when the store permits a recovery event", async () => {
  mocks.load.mockResolvedValue({ reasons: [] });
  expect((await monitorOperations()).status).toBe("ok");
  expect(mocks.send.mock.calls[0][0].subject).toContain("Recovered");
});
it("can verify both inboxes on a healthy system without changing incident state", async () => {
  mocks.load.mockResolvedValue({ reasons: [] });
  await monitorOperations({ test: true });
  expect(mocks.send.mock.calls[0][0].subject).toContain("[Test]");
  expect(mocks.send.mock.calls[0][0].text).toContain("currently healthy");
  expect(mocks.eval.mock.calls[0][1][0]).toContain("operations-email:test:");
});
it("fails closed on shared storage failure and missing email configuration", async () => {
  mocks.eval.mockRejectedValue(new Error("Redis offline"));
  expect((await monitorOperations()).notifications.failed).toBe(2);
  expect(mocks.send).not.toHaveBeenCalled();
  mocks.env.RESEND_API_KEY = "";
  await expect(monitorOperations()).rejects.toThrow("not configured");
});
