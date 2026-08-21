import { describe, expect, it, vi, afterEach, beforeEach } from "vitest";
import {
  createInMemoryRateLimiter,
  getClientIp,
  rateLimitKey,
  rateLimitUnavailableResponse,
  tooManyRequestsResponse,
} from "./rate-limit";

afterEach(() => {
  vi.useRealTimers();
});

describe("rateLimitKey", () => {
  it("scopes and normalizes the subject", () => {
    expect(rateLimitKey("sign-in", " 203.0.113.9 ")).toBe(
      "sign-in:203.0.113.9",
    );
    expect(rateLimitKey("sign-in", "USER@EXAMPLE.COM")).toBe(
      "sign-in:user@example.com",
    );
  });
});

describe("createInMemoryRateLimiter", () => {
  // Force in-memory path: clear Redis env vars so the limiter doesn't attempt
  // a real network connection to a placeholder or production Upstash endpoint.
  let savedUrl: string | undefined;
  let savedToken: string | undefined;
  beforeEach(() => {
    savedUrl = process.env.UPSTASH_REDIS_REST_URL;
    savedToken = process.env.UPSTASH_REDIS_REST_TOKEN;
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
  });
  afterEach(() => {
    if (savedUrl !== undefined) process.env.UPSTASH_REDIS_REST_URL = savedUrl;
    else delete process.env.UPSTASH_REDIS_REST_URL;
    if (savedToken !== undefined) process.env.UPSTASH_REDIS_REST_TOKEN = savedToken;
    else delete process.env.UPSTASH_REDIS_REST_TOKEN;
  });

  it("allows up to the limit and then blocks", async () => {
    const limiter = createInMemoryRateLimiter({ limit: 2, windowMs: 60_000 });
    expect((await limiter.check("k")).allowed).toBe(true);
    expect((await limiter.check("k")).allowed).toBe(true);
    const third = await limiter.check("k");
    expect(third.allowed).toBe(false);
    expect(third.remaining).toBe(0);
  });

  it("tracks keys independently", async () => {
    const limiter = createInMemoryRateLimiter({ limit: 1, windowMs: 60_000 });
    expect((await limiter.check("a")).allowed).toBe(true);
    expect((await limiter.check("b")).allowed).toBe(true);
    expect((await limiter.check("a")).allowed).toBe(false);
  });

  it("resets after the window elapses", async () => {
    vi.useFakeTimers();
    const limiter = createInMemoryRateLimiter({ limit: 1, windowMs: 1_000 });
    expect((await limiter.check("k")).allowed).toBe(true);
    expect((await limiter.check("k")).allowed).toBe(false);
    vi.advanceTimersByTime(1_001);
    expect((await limiter.check("k")).allowed).toBe(true);
  });
});

describe("getClientIp", () => {
  it("extracts first IP from x-forwarded-for header", () => {
    const headers = new Headers({ "x-forwarded-for": "203.0.113.195, 70.41.3.18" });
    expect(getClientIp(headers)).toBe("203.0.113.195");
  });

  it("falls back to x-real-ip when x-forwarded-for is missing", () => {
    const headers = new Headers({ "x-real-ip": "198.51.100.42" });
    expect(getClientIp(headers)).toBe("198.51.100.42");
  });

  it("falls back to 127.0.0.1 when headers are missing", () => {
    const headers = new Headers();
    expect(getClientIp(headers)).toBe("127.0.0.1");
  });
});

describe("tooManyRequestsResponse", () => {
  it("returns HTTP 429 with rate limit headers", async () => {
    const resetAt = Date.now() + 30_000;
    const response = tooManyRequestsResponse({
      allowed: false,
      remaining: 0,
      resetAt,
    });

    expect(response.status).toBe(429);
    expect(response.headers.get("X-RateLimit-Remaining")).toBe("0");
    expect(response.headers.get("Retry-After")).toBeTruthy();
    const body = await response.json();
    expect(body.code).toBe("TOO_MANY_REQUESTS");
  });
});

describe("rateLimitUnavailableResponse", () => {
  it("returns HTTP 503 so callers do not confuse outages with quota exhaustion", async () => {
    const response = rateLimitUnavailableResponse();
    expect(response.status).toBe(503);
    expect(response.headers.get("Retry-After")).toBe("30");
    expect((await response.json()).code).toBe("RATE_LIMIT_UNAVAILABLE");
  });
});
