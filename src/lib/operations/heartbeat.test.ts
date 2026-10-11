import { expect, it } from "vitest";
import { evaluateOperations, type QueueCounts, type HeartbeatRow } from "./heartbeat";

const now = Date.parse("2026-09-29T06:00:00Z");
const empty: QueueCounts = { pending_scans: 0, overdue_scans: 0, recent_failed_scans: 0, interrupted_analyses: 0, recent_failed_analyses: 0 };
const scanner = (ageMs: number, details: Record<string, unknown> = { engine: "ClamAV 1.4.3", definitionsAt: new Date(now - 3_600_000).toISOString() }): HeartbeatRow =>
  ({ component: "scan-worker", lastSeenAt: new Date(now - ageMs), status: "ok", details });
const maintenance = (ageMs: number, status = "ok"): HeartbeatRow =>
  ({ component: "daily-maintenance", lastSeenAt: new Date(now - ageMs), status, details: {} });

it("flags a failed tariff scan without discarding its prior success proof", () => {
  const tariff: HeartbeatRow = { component: "kplc-tariff-scan", status: "failed", lastSeenAt: new Date(now),
    details: { lastSuccessfulAt: new Date(now - 86_400_000).toISOString() } };
  expect(evaluateOperations(empty, [tariff, maintenance(0)], now).reasons).toEqual(["kplc_tariff_scan_failed"]);
});
it("flags an overdue tariff scan and an abandoned scan lease", () => {
  const tariff: HeartbeatRow = { component: "kplc-tariff-scan", status: "running", lastSeenAt: new Date(now - 130_000),
    details: { lastSuccessfulAt: new Date(now - 19 * 86_400_000).toISOString() } };
  expect(evaluateOperations(empty, [tariff, maintenance(0)], now).reasons).toEqual(["kplc_tariff_scan_failed", "kplc_tariff_scan_overdue"]);
});

it("treats an offline local scanner with no waiting files as expected, not healthy-by-empty-queue", () => {
  const report = evaluateOperations(empty, [scanner(10 * 60_000), maintenance(60_000)], now);
  expect(report.status).toBe("ok");
  expect(report.scanner.state).toBe("offline");
});
it("detects the offline worker as soon as a file waits, before the 10-minute overdue threshold", () => {
  const report = evaluateOperations({ ...empty, pending_scans: 1 }, [scanner(91_000), maintenance(60_000)], now);
  expect(report.reasons).toEqual(["scanner_offline_with_pending_files"]);
});
it("does not flag a pending file while the worker is polling", () => {
  expect(evaluateOperations({ ...empty, pending_scans: 1 }, [scanner(5_000), maintenance(0)], now).status).toBe("ok");
});
it("flags stale or unknown definitions and repeated worker errors", () => {
  const stale = scanner(5_000, { engine: "ClamAV 1.4.3", definitionsAt: new Date(now - 49 * 3_600_000).toISOString() });
  expect(evaluateOperations(empty, [stale, maintenance(0)], now).reasons).toEqual(["scanner_definitions_stale"]);
  expect(evaluateOperations(empty, [scanner(5_000, {}), maintenance(0)], now).reasons).toEqual(["scanner_health_details_missing"]);
  expect(evaluateOperations(empty, [scanner(5_000, { definitionsAt: new Date(now).toISOString() }), maintenance(0)], now).reasons).toEqual(["scanner_health_details_missing"]);
  const erroring = scanner(5_000, { engine: "ClamAV 1.4.3", definitionsAt: new Date(now).toISOString(), lastError: "clamd_unavailable", consecutiveErrors: 3 });
  expect(evaluateOperations(empty, [erroring, maintenance(0)], now).reasons).toEqual(["scanner_reporting_errors"]);
});
it("reports failed and overdue maintenance separately from never-run", () => {
  expect(evaluateOperations(empty, [maintenance(0, "failed")], now).reasons).toContain("maintenance_failed");
  expect(evaluateOperations(empty, [maintenance(27 * 3_600_000)], now).reasons).toContain("maintenance_overdue");
  expect(evaluateOperations(empty, [], now).maintenance.state).toBe("never_reported");
});
it("keeps every queue signal actionable", () => {
  const report = evaluateOperations({ pending_scans: 0, overdue_scans: 1, recent_failed_scans: 1, interrupted_analyses: 1, recent_failed_analyses: 1 }, [scanner(0), maintenance(0)], now);
  expect(report.reasons).toEqual(["overdue_scans", "recent_failed_scans", "interrupted_analyses", "recent_failed_analyses"]);
});
it("reports an unavailable local ClamAV engine even while the worker process is polling", () => {
  const row = { ...scanner(5_000), status: "engine_unavailable", details: { lastError: "clamd_unavailable", consecutiveErrors: 1 } };
  expect(evaluateOperations(empty, [row, maintenance(0)], now).reasons).toContain("scanner_engine_unavailable");
});
