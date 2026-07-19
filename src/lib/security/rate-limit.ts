/**
 * Rate-limit policy boundary.
 *
 * The interface is the stable contract; the in-memory implementation below is
 * DEVELOPMENT-ONLY. Process memory is not shared across serverless instances,
 * so it provides no real protection in a multi-instance deployment. Before
 * exposing abuse-sensitive endpoints in production, bind this interface to a
 * shared store (e.g. Upstash Redis) - see docs/THREAT_MODEL.md.
 */

import { checkDistributedRateLimit } from "@/lib/cache/redis";

export interface RateLimitPolicy {
  /** Maximum number of allowed requests per window. */
  limit: number;
  /** Window length in milliseconds. */
  windowMs: number;
}

export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  /** Epoch milliseconds at which the current window resets. */
  resetAt: number;
}

export interface RateLimiter {
  check(key: string): Promise<RateLimitDecision>;
}

/**
 * Builds a stable rate-limit key. Scope prevents collisions between
 * endpoints; the subject is a user id or client IP.
 */
export function rateLimitKey(scope: string, subject: string): string {
  return `${scope}:${subject.toLowerCase().trim()}`;
}

interface WindowState {
  count: number;
  windowStart: number;
}

/** Fixed-window limiter with Redis support and process-memory fallback. */
export function createInMemoryRateLimiter(
  policy: RateLimitPolicy,
  scope = "default",
): RateLimiter {
  const windows = new Map<string, WindowState>();

  return {
    async check(key: string): Promise<RateLimitDecision> {
      // If Redis credentials are trace-available, use distributed store
      if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
        return checkDistributedRateLimit(scope, key, policy.limit, policy.windowMs);
      }

      const now = Date.now();
      const state = windows.get(key);
      if (!state || now - state.windowStart >= policy.windowMs) {
        windows.set(key, { count: 1, windowStart: now });
        return {
          allowed: true,
          remaining: policy.limit - 1,
          resetAt: now + policy.windowMs,
        };
      }
      state.count += 1;
      const resetAt = state.windowStart + policy.windowMs;
      if (state.count > policy.limit) {
        return { allowed: false, remaining: 0, resetAt };
      }
      return { allowed: true, remaining: policy.limit - state.count, resetAt };
    },
  };
}

/**
 * Extracts client IP address from request headers.
 */
export function getClientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0].trim();
    if (first) return first;
  }
  const realIp = headers.get("x-real-ip");
  if (realIp?.trim()) return realIp.trim();
  const cfIp = headers.get("cf-connecting-ip");
  if (cfIp?.trim()) return cfIp.trim();
  return "127.0.0.1";
}

/**
 * Constructs a standardized HTTP 429 Too Many Requests response.
 */
export function tooManyRequestsResponse(
  decision: RateLimitDecision,
  message = "Too many requests. Please try again later.",
): Response {
  const retryAfterSeconds = Math.max(
    1,
    Math.ceil((decision.resetAt - Date.now()) / 1000),
  );
  return Response.json(
    {
      code: "TOO_MANY_REQUESTS",
      message,
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(retryAfterSeconds),
        "X-RateLimit-Remaining": "0",
        "X-RateLimit-Reset": String(Math.ceil(decision.resetAt / 1000)),
      },
    },
  );
}

/** Pre-configured rate limiters for abuse protection. */
export const signUpRateLimiter = createInMemoryRateLimiter({
  limit: 5,
  windowMs: 15 * 60 * 1000, // 5 requests per 15 minutes per IP
});

export const authRateLimiter = createInMemoryRateLimiter({
  limit: 10,
  windowMs: 60 * 1000, // 10 requests per 1 minute per IP
});

export const newsletterRateLimiter = createInMemoryRateLimiter({
  limit: 5,
  windowMs: 60 * 1000, // 5 requests per 1 minute per IP
});

export const apiRateLimiter = createInMemoryRateLimiter({
  limit: 60,
  windowMs: 60 * 1000, // 60 requests per 1 minute per IP
});

