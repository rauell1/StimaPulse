import "server-only";
import { Redis } from "@upstash/redis";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { runtimeConfig } from "@/lib/config/runtime";
import { logger } from "@/lib/observability/logger";

/**
 * Redis-backed erasure check for auth.getSession().
 *
 * Neon Auth caches verified sessions in a signed HttpOnly cookie so workspace
 * navigations do not hit the auth server on every request, but checking
 * erasure_requests in Postgres on every getSession() woke Neon compute anyway.
 *
 * When Redis is configured:
 * - deleteAccount() sets BLOCKED_PREFIX + userId (30 days) and deletes
 *   CLEAR_PREFIX + userId immediately when an erasure request is recorded.
 * - isUserErasureBlocked() checks both keys in one MGET; on a miss it queries
 *   erasure_requests once and caches negative results for 15 minutes.
 * - Missing or failing Redis falls straight through to Postgres.
 */
export const ERASURE_BLOCKED_PREFIX = "stimapulse:erasure:blocked:";
export const ERASURE_CLEAR_PREFIX = "stimapulse:erasure:clear:";
const BLOCKED_TTL_SECONDS = 30 * 24 * 60 * 60;
const CLEAR_TTL_SECONDS = 15 * 60;

function redis(): Redis | null {
  try {
    const config = runtimeConfig();
    if (!config.UPSTASH_REDIS_REST_URL || !config.UPSTASH_REDIS_REST_TOKEN) return null;
    return new Redis({ url: config.UPSTASH_REDIS_REST_URL, token: config.UPSTASH_REDIS_REST_TOKEN });
  } catch {
    return null;
  }
}

export async function markUserErased(authUserId: string): Promise<void> {
  const client = redis();
  if (!client) return;
  try {
    await Promise.all([
      client.set(`${ERASURE_BLOCKED_PREFIX}${authUserId}`, "1", { ex: BLOCKED_TTL_SECONDS }),
      client.del(`${ERASURE_CLEAR_PREFIX}${authUserId}`),
    ]);
  } catch (error) {
    logger.warn("erasure cache write failed", { message: error instanceof Error ? error.message : "unknown" });
  }
}

export async function isUserErasureBlocked(authUserId: string): Promise<boolean> {
  const client = redis();
  const blockedKey = `${ERASURE_BLOCKED_PREFIX}${authUserId}`;
  const clearKey = `${ERASURE_CLEAR_PREFIX}${authUserId}`;

  if (client) {
    try {
      const [blockedFlag, clearFlag] = await client.mget<[string | number | null, string | number | null]>(blockedKey, clearKey);
      if (blockedFlag) return true;
      if (clearFlag) return false;
    } catch {
      // Fall open to authoritative Postgres check below.
    }
  }

  const blocked = await db().execute(sql`SELECT 1 FROM erasure_requests WHERE auth_user_id=${authUserId} LIMIT 1`);
  const isBlocked = blocked.rows.length > 0;

  if (client) {
    try {
      if (isBlocked) {
        await client.set(blockedKey, "1", { ex: BLOCKED_TTL_SECONDS });
      } else {
        await client.set(clearKey, "1", { ex: CLEAR_TTL_SECONDS });
      }
    } catch {
      // Best effort cache population.
    }
  }

  return isBlocked;
}
