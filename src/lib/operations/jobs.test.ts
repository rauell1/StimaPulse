import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ execute: vi.fn(), heartbeats: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/db", () => ({ db: () => ({ execute: mocks.execute }) }));
vi.mock("./heartbeat-store", () => ({ loadHeartbeats: mocks.heartbeats }));
import { loadOperationsStatus } from "./jobs";
beforeEach(() => {
  vi.resetAllMocks();
  mocks.execute.mockResolvedValueOnce({ rows: [{ queued: 0, failed: 0, expired: 0, oldest_seconds: 0 }] });
  mocks.execute.mockResolvedValueOnce({ rows: [{ pending_scans: 0, overdue_scans: 0, recent_failed_scans: 0, interrupted_analyses: 0, recent_failed_analyses: 0 }] });
  mocks.heartbeats.mockResolvedValue([{ component: "scan-worker", lastSeenAt: new Date(), status: "online", details: {} }]);
});
it("keeps scanner failures visible without misreporting background execution", async () => {
  const report = await loadOperationsStatus();
  expect(report.reasons).toContain("scanner_health_details_missing");
  expect(report.status).toBe("attention_required");
  expect(report.background).toEqual({ status: "ok", reasons: [] });
});
it("reports exhausted jobs independently of scanner failures", async () => {
  mocks.execute.mockReset();
  mocks.execute.mockResolvedValueOnce({ rows: [{ queued: 0, failed: 1, expired: 0, oldest_seconds: 0 }] });
  mocks.execute.mockResolvedValueOnce({ rows: [{ pending_scans: 0, overdue_scans: 0, recent_failed_scans: 0, interrupted_analyses: 0, recent_failed_analyses: 0 }] });
  const report = await loadOperationsStatus();
  expect(report.background).toEqual({ status: "attention_required", reasons: ["exhausted_jobs"] });
  expect(report.reasons).toContain("scanner_health_details_missing");
});
