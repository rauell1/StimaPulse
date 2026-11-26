import { logger } from "@/lib/observability/logger";
import { runtimeConfig } from "@/lib/config/runtime";

interface MemoryEntry {
  value: unknown;
  expiresAt: number;
}

const memoryCache = new Map<string, MemoryEntry>();
const memoryRateLimit = new Map<string, { count: number; windowStart: number }>();

function getRedisCredentials(): { url?: string; token?: string } {
  const { UPSTASH_REDIS_REST_URL: url, UPSTASH_REDIS_REST_TOKEN: token } = runtimeConfig();
  if (url && token) return { url, token };
  return {};
}

/**
 * Gets a cached value by key.
 * Tries Upstash Redis REST if configured; falls back seamlessly to in-memory store.
 */
export async function cacheGet<T>(key: string): Promise<T | null> {
  const { url, token } = getRedisCredentials();
  if (url && token) {
    try {
      const response = await fetch(`${url}/get/${encodeURIComponent(key)}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
        signal: AbortSignal.timeout(3_000),
      });
      if (response.ok) {
        const json = (await response.json()) as { result?: string | null };
        if (json.result) {
          return JSON.parse(json.result) as T;
        }
        return null;
      }
    } catch (error) {
      logger.warn("redis cache get failed, falling back to memory", {
        reason: error instanceof Error ? error.message : "unknown",
      });
    }
  }

  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    memoryCache.delete(key);
    return null;
  }
  return entry.value as T;
}

/**
 * Sets a cached value by key with TTL in seconds.
 * Stores in Upstash Redis REST if configured; also updates local memory cache.
 */
export async function cacheSet<T>(
  key: string,
  value: T,
  ttlSeconds: number,
): Promise<void> {
  const expiresAt = Date.now() + ttlSeconds * 1000;
  memoryCache.set(key, { value, expiresAt });

  const { url, token } = getRedisCredentials();
  if (url && token) {
    try {
      const payload = JSON.stringify(value);
      await fetch(
        `${url}/set/${encodeURIComponent(key)}/${encodeURIComponent(payload)}/EX/${ttlSeconds}`,
        {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
          signal: AbortSignal.timeout(3_000),
        },
      );
    } catch (error) {
      logger.warn("redis cache set failed", {
        reason: error instanceof Error ? error.message : "unknown",
      });
    }
  }
}

/**
 * Evaluates rate limiting against Redis pipeline or in-memory window.
 */
export async function checkDistributedRateLimit(
  scope: string,
  subject: string,
  limit: number,
  windowMs: number,
): Promise<{ allowed: boolean; remaining: number; resetAt: number }> {
  const key = `ratelimit:${scope}:${subject.toLowerCase().trim()}`;
  const now = Date.now();

  const { url, token } = getRedisCredentials();
  if (url && token) {
    try {
      const windowSeconds = Math.ceil(windowMs / 1000);
      const res = await fetch(`${url}/pipeline`, {
        signal: AbortSignal.timeout(3_000),
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify([
          ["INCR", key],
          ["EXPIRE", key, windowSeconds, "NX"],
          ["TTL", key],
        ]),
        cache: "no-store",
      });
      if (res.ok) {
        const results = (await res.json()) as Array<{ result?: number }>;
        const count = results[0]?.result ?? 1;
        const ttl = results[2]?.result ?? windowSeconds;
        const resetAt = now + (ttl > 0 ? ttl * 1000 : windowMs);
        const allowed = count <= limit;
        const remaining = Math.max(0, limit - count);
        return { allowed, remaining, resetAt };
      }
    } catch (error) {
      logger.warn("redis rate limit failed, using memory fallback", {
        reason: error instanceof Error ? error.message : "unknown",
      });
    }
  }

  // Memory fallback
  const state = memoryRateLimit.get(key);
  if (!state || now - state.windowStart >= windowMs) {
    memoryRateLimit.set(key, { count: 1, windowStart: now });
    return {
      allowed: true,
      remaining: limit - 1,
      resetAt: now + windowMs,
    };
  }

  state.count += 1;
  const resetAt = state.windowStart + windowMs;
  if (state.count > limit) {
    return { allowed: false, remaining: 0, resetAt };
  }
  return { allowed: true, remaining: limit - state.count, resetAt };
}
