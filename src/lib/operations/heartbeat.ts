import { z } from "zod";

/** The worker polls every 10 seconds; three missed polls means offline. */
export const SCANNER_OFFLINE_AFTER_MS = 90_000;
/** ClamAV publishes several definition updates per day; two days is stale. */
export const DEFINITIONS_STALE_AFTER_MS = 48 * 60 * 60 * 1000;
/** Daily maintenance runs once a day; allow two hours of scheduling slack. */
export const MAINTENANCE_OVERDUE_AFTER_MS = 26 * 60 * 60 * 1000;

export const SCAN_WORKER_COMPONENT = "scan-worker";
export const MAINTENANCE_COMPONENT = "daily-maintenance";

/** Worker-reported status. Short codes only: never file names, content or credentials. */
export const workerStatusSchema = z.object({
  workerVersion: z.string().regex(/^[\w.+-]{1,32}$/).optional(),
  engine: z.string().regex(/^[\w ./:+-]{1,80}$/).optional(),
  definitionsAt: z.iso.datetime({ offset: true }).optional(),
  lastError: z.string().regex(/^[a-z0-9_]{1,48}$/).optional(),
  consecutiveErrors: z.number().int().min(0).max(1_000_000).optional(),
}).strict();
export type WorkerStatus = z.infer<typeof workerStatusSchema>;

export type QueueCounts = {
  pending_scans: number;
  overdue_scans: number;
  recent_failed_scans: number;
  interrupted_analyses: number;
  recent_failed_analyses: number;
};
export type HeartbeatRow = { component: string; lastSeenAt: Date; status: string; details: Record<string, unknown> };

export type OperationsReport = {
  status: "ok" | "attention_required";
  reasons: string[];
  scanner: {
    state: "online" | "offline" | "never_reported";
    reportedStatus: string | null;
    lastSeenAt: string | null;
    engine: string | null;
    definitionsAt: string | null;
    definitionsStale: boolean | null;
    lastError: string | null;
    consecutiveErrors: number;
  };
  maintenance: { state: "ok" | "failed" | "overdue" | "never_reported"; lastRunAt: string | null; failedTasks: string[] };
};

const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : 0);
const str = (value: unknown) => (typeof value === "string" ? value : null);

/**
 * Pure evaluation of queue counts and heartbeats. Scanner offline is expected
 * for the owner's local-only deployment while the PC is off, so it only needs
 * attention when files are actually waiting or the worker reports errors.
 */
export function evaluateOperations(counts: QueueCounts, heartbeats: HeartbeatRow[], now = Date.now()): OperationsReport {
  const reasons: string[] = [];
  const scan = heartbeats.find(row => row.component === SCAN_WORKER_COMPONENT);
  const maint = heartbeats.find(row => row.component === MAINTENANCE_COMPONENT);

  const scannerState = !scan ? "never_reported" : now - scan.lastSeenAt.getTime() > SCANNER_OFFLINE_AFTER_MS ? "offline" : "online";
  const definitionsAt = str(scan?.details.definitionsAt);
  const definitionsTime = definitionsAt ? Date.parse(definitionsAt) : Number.NaN;
  const definitionsStale = scan ? (Number.isFinite(definitionsTime) ? now - definitionsTime > DEFINITIONS_STALE_AFTER_MS : true) : null;
  const consecutiveErrors = num(scan?.details.consecutiveErrors);

  if (counts.pending_scans > 0 && scannerState !== "online") reasons.push("scanner_offline_with_pending_files");
  if (counts.overdue_scans > 0) reasons.push("overdue_scans");
  if (counts.recent_failed_scans > 0) reasons.push("recent_failed_scans");
  if (counts.interrupted_analyses > 0) reasons.push("interrupted_analyses");
  if (counts.recent_failed_analyses > 0) reasons.push("recent_failed_analyses");
  if (scannerState === "online" && (!Number.isFinite(definitionsTime) || !str(scan?.details.engine))) reasons.push("scanner_health_details_missing");
  else if (scannerState === "online" && definitionsStale) reasons.push("scanner_definitions_stale");
  if (scannerState === "online" && scan?.status === "engine_unavailable") reasons.push("scanner_engine_unavailable");
  else if (scannerState === "online" && consecutiveErrors >= 3) reasons.push("scanner_reporting_errors");

  const failedTasks = Array.isArray(maint?.details.failedTasks)
    ? (maint.details.failedTasks as unknown[]).filter((task): task is string => typeof task === "string").slice(0, 20)
    : [];
  const maintenanceState = !maint ? "never_reported"
    : maint.status === "failed" ? "failed"
    : now - maint.lastSeenAt.getTime() > MAINTENANCE_OVERDUE_AFTER_MS ? "overdue" : "ok";
  if (maintenanceState === "failed") reasons.push("maintenance_failed");
  if (maintenanceState === "overdue") reasons.push("maintenance_overdue");

  const tariffScan = heartbeats.find(row => row.component === "kplc-tariff-scan");
  if (tariffScan) {
    const lastSuccessful = typeof tariffScan.details.lastSuccessfulAt === "string"
      ? Date.parse(tariffScan.details.lastSuccessfulAt) : Number.NaN;
    if (tariffScan.status === "failed" || (tariffScan.status === "running" && now - tariffScan.lastSeenAt.getTime() > 120_000)) reasons.push("kplc_tariff_scan_failed");
    if (!Number.isFinite(lastSuccessful) || now - lastSuccessful > 18 * 86_400_000) reasons.push("kplc_tariff_scan_overdue");
  }

  return {
    status: reasons.length ? "attention_required" : "ok",
    reasons,
    scanner: {
      state: scannerState,
      reportedStatus: scan?.status ?? null,
      lastSeenAt: scan ? scan.lastSeenAt.toISOString() : null,
      engine: str(scan?.details.engine),
      definitionsAt,
      definitionsStale,
      lastError: str(scan?.details.lastError),
      consecutiveErrors,
    },
    maintenance: { state: maintenanceState, lastRunAt: maint ? maint.lastSeenAt.toISOString() : null, failedTasks },
  };
}
