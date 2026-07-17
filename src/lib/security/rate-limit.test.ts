import { describe, expect, it, vi, afterEach } from "vitest";
import { createInMemoryRateLimiter, rateLimitKey } from "./rate-limit";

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
