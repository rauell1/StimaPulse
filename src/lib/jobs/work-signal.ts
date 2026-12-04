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

const CLEAR_IF_UNCHANGED = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0`;

function redis(): Redis | null {
  const config = runtimeConfig();
  if (!config.UPSTASH_REDIS_REST_URL || !config.UPSTASH_REDIS_REST_TOKEN) return null;
  return new Redis({ url: config.UPSTASH_REDIS_REST_URL, token: config.UPSTASH_REDIS_REST_TOKEN });
}

/** Best effort: a failed mark is covered by the periodic full reconciliation. */
export async function markWorkPending(now = Date.now()): Promise<void> {
  const client = redis();
  if (!client) return;
  try {
    await client.set(PENDING_KEY, `${now}:${crypto.randomUUID()}`);
  } catch (error) {
    logger.warn("job work marker write failed", { message: error instanceof Error ? error.message : "unknown" });
  }
}

export type ReconcileDecision =
  | { skip: true }
  | { skip: false; token: string | null; reason: "no_redis" | "redis_error" | "work_pending" | "periodic" };

export async function reconcileDecision(now = Date.now()): Promise<ReconcileDecision> {
  const client = redis();
  if (!client) return { skip: false, token: null, reason: "no_redis" };
  try {
    const [token, lastFull] = await Promise.all([client.get<string>(PENDING_KEY), client.get<number>(FULL_RUN_KEY)]);
    if (token) return { skip: false, token: String(token), reason: "work_pending" };
    if (!lastFull || now - Number(lastFull) >= FULL_RECONCILE_EVERY_MS) return { skip: false, token: null, reason: "periodic" };
    return { skip: true };
  } catch {
    return { skip: false, token: null, reason: "redis_error" };
  }
}

export async function finishReconcile(token: string | null, remaining: number, now = Date.now()): Promise<void> {
  const client = redis();
  if (!client) return;
  try {
    await client.set(FULL_RUN_KEY, now);
    const markedAt = token ? Number(token.split(":")[0]) : NaN;
    if (remaining === 0 && token && Number.isFinite(markedAt) && now - markedAt >= CLEAR_AFTER_MS) {
      await client.eval(CLEAR_IF_UNCHANGED, [PENDING_KEY], [token]);
    }
  } catch (error) {
    logger.warn("job work marker update failed", { message: error instanceof Error ? error.message : "unknown" });
  }
}
