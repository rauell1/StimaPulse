import "server-only";
import { Redis } from "@upstash/redis";
import { runtimeConfig } from "@/lib/config/runtime";
import { logger } from "@/lib/observability/logger";

/**
 * A "work may be pending" marker in Redis, so the scheduled reconciliation
 * (/api/cron/reconcile-jobs) can skip the database when there is nothing to
 * do. Neon suspends the database after five idle minutes; a reconciliation
 * that queried it every few minutes kept it awake all month.
 *
 * Writers call markWorkPending() after creating or changing background work
 * (outbox rows, job claims and finishes, account erasure requests). The
 * reconciliation runs in full when the marker is set, when Redis is not
 * configured or fails, and at least every FULL_RECONCILE_EVERY_MS as a safety
 * net. After a full run it clears the marker only if no work is left and the
 * marker is the one it read (so a newer mark is never lost) and is older than
 * CLEAR_AFTER_MS (so a mark set just before its transaction committed is not
 * cleared before the row is visible).
 */
const PENDING_KEY = "stimapulse:jobs:work-pending";
const FULL_RUN_KEY = "stimapulse:jobs:last-full-reconcile";
export const FULL_RECONCILE_EVERY_MS = 6 * 60 * 60 * 1000;
export const CLEAR_AFTER_MS = 5 * 60 * 1000;

/**
 * Start of the current six-hour UTC slot (00:00, 06:00, 12:00, 18:00 UTC).
 * Aligning every periodic safety-net run to the same UTC boundary lets
 * reconcile-jobs, plan-notifications, and monitor-operations share a single
 * database wake on the :00 run instead of drifting onto separate minutes.
 */
export function sharedWakeSlotStart(now = Date.now()): number {
  return Math.floor(now / FULL_RECONCILE_EVERY_MS) * FULL_RECONCILE_EVERY_MS;
}

const CLEAR_IF_UNCHANGED = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0`;

function redis(): Redis | null {
  try {
    const config = runtimeConfig();
    if (!config.UPSTASH_REDIS_REST_URL || !config.UPSTASH_REDIS_REST_TOKEN) return null;
    return new Redis({ url: config.UPSTASH_REDIS_REST_URL, token: config.UPSTASH_REDIS_REST_TOKEN });
  } catch {
    return null;
  }
}

export type ReconcileDecision =
  | { skip: true }
  | { skip: false; token: string | null; reason: "no_redis" | "redis_error" | "work_pending" | "periodic" };

export function createWorkSignal(keys: { pendingKey: string; fullRunKey: string; label: string }) {
  async function markPending(now = Date.now()): Promise<void> {
    const client = redis();
    if (!client) return;
    try {
      await client.set(keys.pendingKey, `${now}:${crypto.randomUUID()}`);
    } catch (error) {
      logger.warn(`${keys.label} work marker write failed`, { message: error instanceof Error ? error.message : "unknown" });
    }
  }

  async function decide(now = Date.now()): Promise<ReconcileDecision> {
    const client = redis();
    if (!client) return { skip: false, token: null, reason: "no_redis" };
    try {
      const [token, lastFull] = await Promise.all([client.get<string>(keys.pendingKey), client.get<number>(keys.fullRunKey)]);
      if (token) return { skip: false, token: String(token), reason: "work_pending" };
      if (!lastFull || Number(lastFull) < sharedWakeSlotStart(now)) return { skip: false, token: null, reason: "periodic" };
      return { skip: true };
    } catch {
      return { skip: false, token: null, reason: "redis_error" };
    }
  }

  async function finish(token: string | null, remaining: number, now = Date.now()): Promise<void> {
    const client = redis();
    if (!client) return;
    try {
      await client.set(keys.fullRunKey, now);
      if (remaining > 0 && !token) {
        await client.set(keys.pendingKey, `${now}:${crypto.randomUUID()}`);
        return;
      }
      const markedAt = token ? Number(token.split(":")[0]) : NaN;
      if (remaining === 0 && token && Number.isFinite(markedAt) && now - markedAt >= CLEAR_AFTER_MS) {
        await client.eval(CLEAR_IF_UNCHANGED, [keys.pendingKey], [token]);
      }
    } catch (error) {
      logger.warn(`${keys.label} work marker update failed`, { message: error instanceof Error ? error.message : "unknown" });
    }
  }

  return { markPending, decide, finish };
}

const jobSignal = createWorkSignal({
  pendingKey: PENDING_KEY,
  fullRunKey: FULL_RUN_KEY,
  label: "job",
});

/** Best effort: a failed mark is covered by the periodic full reconciliation. */
export const markWorkPending = jobSignal.markPending;
export const reconcileDecision = jobSignal.decide;
export const finishReconcile = jobSignal.finish;
