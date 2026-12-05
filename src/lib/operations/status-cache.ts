import "server-only";
import { Redis } from "@upstash/redis";
import { runtimeConfig } from "@/lib/config/runtime";
import { logger } from "@/lib/observability/logger";
import { sharedWakeSlotStart } from "@/lib/jobs/work-signal";
import { MAINTENANCE_COMPONENT, MAINTENANCE_OVERDUE_AFTER_MS } from "./heartbeat";
import type { loadOperationsStatus } from "./jobs";

/**
 * Redis clean-snapshot gate for /api/cron/monitor-operations.
 *
 * The hourly monitor previously ran three SQL queries 24 times a day, costing
 * roughly 0.5 CU-h/day (15 CU-h/month) even while the platform was completely
 * idle. When the previous SQL check within the current six-hour UTC slot had
 * zero open jobs, scans, or alert reasons, and neither background jobs nor
 * uploads/heartbeats have marked state dirty, subsequent hourly ticks reuse the
 * clean status from Redis while still checking maintenance overdue deadlines
 * in memory.
 *
 * OPS_CLEAR_AFTER_MS (12 minutes) exceeds both the 4-minute document-analysis
 * lease and the 10-minute overdue-scan threshold, so an upload just before an
 * hourly tick is always re-checked on the following hour too.
 */
export const OPS_DIRTY_KEY = "stimapulse:ops:dirty";
export const OPS_SNAPSHOT_KEY = "stimapulse:ops:clean-snapshot";
const JOBS_PENDING_KEY = "stimapulse:jobs:work-pending";
export const OPS_CLEAR_AFTER_MS = 12 * 60 * 1000;
const SNAPSHOT_TTL_SECONDS = 7 * 60 * 60;

const CLEAR_IF_UNCHANGED = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0`;

type CleanOperationsSnapshot = {
  checkedAt: number;
  maintenanceLastRunAt: string | null;
};

type OperationsLoader = () => Promise<Awaited<ReturnType<typeof loadOperationsStatus>>>;

function redis(): Redis | null {
  try {
    const config = runtimeConfig();
    if (!config.UPSTASH_REDIS_REST_URL || !config.UPSTASH_REDIS_REST_TOKEN) return null;
    return new Redis({ url: config.UPSTASH_REDIS_REST_URL, token: config.UPSTASH_REDIS_REST_TOKEN });
  } catch {
    return null;
  }
}

/** Best effort: marks operational state dirty so the next hourly monitor queries Postgres. */
export async function markOperationsDirty(now = Date.now()): Promise<void> {
  const client = redis();
  if (!client) return;
  try {
    await client.set(OPS_DIRTY_KEY, `${now}:${crypto.randomUUID()}`);
  } catch (error) {
    logger.warn("operations dirty marker write failed", { message: error instanceof Error ? error.message : "unknown" });
  }
}

/** Keep cached maintenance timestamp current when daily-maintenance records an ok heartbeat. */
export async function recordHeartbeatInCache(component: string, status: string, lastSeenAt: Date): Promise<void> {
  if (status !== "ok") {
    await markOperationsDirty(lastSeenAt.getTime());
    return;
  }
  if (component !== MAINTENANCE_COMPONENT) return;
  const client = redis();
  if (!client) return;
  try {
    const existing = await client.get<CleanOperationsSnapshot | string>(OPS_SNAPSHOT_KEY);
    if (!existing) return;
    const parsed: CleanOperationsSnapshot = typeof existing === "string" ? JSON.parse(existing) : existing;
    await client.set(
      OPS_SNAPSHOT_KEY,
      JSON.stringify({ ...parsed, maintenanceLastRunAt: lastSeenAt.toISOString() }),
      { ex: SNAPSHOT_TTL_SECONDS },
    );
  } catch {
    // Best effort; full SQL runs on the next six-hour slot or on error.
  }
}

function maintenanceNowOverdue(snapshot: CleanOperationsSnapshot, now: number): boolean {
  if (!snapshot.maintenanceLastRunAt) return false;
  const ts = Date.parse(snapshot.maintenanceLastRunAt);
  return Number.isFinite(ts) && now - ts > MAINTENANCE_OVERDUE_AFTER_MS;
}

function isCleanReport(report: Awaited<ReturnType<typeof loadOperationsStatus>>): boolean {
  if (!Array.isArray(report.reasons) || report.reasons.length > 0) return false;
  const jobs = report.jobs as Record<string, unknown> | undefined;
  if (!jobs) return true;
  return Number(jobs.queued ?? 0) === 0 && Number(jobs.failed ?? 0) === 0 && Number(jobs.expired ?? 0) === 0;
}

export async function loadScheduledOperationsReasons(
  options: { test?: boolean },
  loadStatus: OperationsLoader,
  now = Date.now(),
): Promise<string[]> {
  if (options.test) return (await loadStatus()).reasons;

  const client = redis();
  if (!client) return (await loadStatus()).reasons;

  let dirtyToken: string | null = null;
  try {
    const [jobsPending, opsDirty, rawSnapshot] = await Promise.all([
      client.get<string>(JOBS_PENDING_KEY),
      client.get<string>(OPS_DIRTY_KEY),
      client.get<CleanOperationsSnapshot | string>(OPS_SNAPSHOT_KEY),
    ]);
    dirtyToken = opsDirty ? String(opsDirty) : null;
    const snapshot: CleanOperationsSnapshot | null = rawSnapshot
      ? (typeof rawSnapshot === "string" ? JSON.parse(rawSnapshot) : rawSnapshot)
      : null;

    const inCurrentSlot = Boolean(snapshot && snapshot.checkedAt >= sharedWakeSlotStart(now));
    if (!jobsPending && !dirtyToken && snapshot && inCurrentSlot && !maintenanceNowOverdue(snapshot, now)) {
      return [];
    }
  } catch {
    return (await loadStatus()).reasons;
  }

  const report = await loadStatus();
  try {
    if (isCleanReport(report)) {
      const nextSnapshot: CleanOperationsSnapshot = {
        checkedAt: now,
        maintenanceLastRunAt: report.maintenance?.lastRunAt ?? null,
      };
      await client.set(OPS_SNAPSHOT_KEY, JSON.stringify(nextSnapshot), { ex: SNAPSHOT_TTL_SECONDS });
      const markedAt = dirtyToken ? Number(dirtyToken.split(":")[0]) : NaN;
      if (dirtyToken && Number.isFinite(markedAt) && now - markedAt >= OPS_CLEAR_AFTER_MS) {
        await client.eval(CLEAR_IF_UNCHANGED, [OPS_DIRTY_KEY], [dirtyToken]);
      }
    } else {
      await client.del(OPS_SNAPSHOT_KEY);
    }
  } catch (error) {
    logger.warn("operations status cache update failed", { message: error instanceof Error ? error.message : "unknown" });
  }
  return report.reasons;
}
