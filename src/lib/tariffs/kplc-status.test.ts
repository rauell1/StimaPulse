import { describe, expect, it } from "vitest";
import { kplcStatus } from "./kplc-status";
import { parseStimaTracker } from "./stimatracker-parser";
import { tariffFixture } from "./stimatracker-fixture";

const now = new Date("2026-10-08T06:00:00Z");
const current = { version: 1, data: parseStimaTracker(tariffFixture(), now) };
const row = { component: "kplc-tariff-scan", status: "ok", lastSeenAt: now,
  details: { lastSuccessfulAt: now.toISOString(), runId: "test-run" } };
describe("quick job verification", () => {
  it("never treats an unconfigured or never-run job as healthy", () => {
    expect(kplcStatus(undefined, null, false, now.getTime()).status).toBe("not_configured");
    expect(kplcStatus(undefined, null, true, now.getTime()).status).toBe("never_run");
  });
  it("requires both recorded success and published prices", () => {
    expect(kplcStatus(row, current, true, now.getTime())).toMatchObject({ healthy: true, tariffCount: 9, scheduleVerified: false });
    expect(kplcStatus(row, null, true, now.getTime()).healthy).toBe(false);
  });
  it("detects failures, stale jobs and expired leases", () => {
    expect(kplcStatus({ ...row, status: "failed" }, current, true, now.getTime()).status).toBe("failed");
    expect(kplcStatus(row, current, true, now.getTime() + 19 * 86_400_000).status).toBe("overdue");
    expect(kplcStatus({ ...row, status: "running" }, current, true, now.getTime()).status).toBe("running");
    expect(kplcStatus({ ...row, status: "running" }, current, true, now.getTime() + 130_000).status).toBe("failed");
  });
});
