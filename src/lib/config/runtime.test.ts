import { describe, expect, it, vi } from "vitest";
import { configuredAdminEmails, runtimeConfig } from "./runtime";

describe("runtimeConfig", () => {
  it("parses bounded AI prices and complete Redis credentials", () => {
    const config = runtimeConfig({
      NODE_ENV: "production",
      UPSTASH_REDIS_REST_URL: "https://redis.example.com",
      UPSTASH_REDIS_REST_TOKEN: "token",
      AI_INPUT_MICROUSD_PER_MILLION_TOKENS: "1000",
      AI_OUTPUT_MICROUSD_PER_MILLION_TOKENS: "2000",
      AI_DAILY_BUDGET_MICROUSD: "3000",
    });
    expect(config.AI_DAILY_BUDGET_MICROUSD).toBe(3000);
  });

  it("rejects partial Redis settings and invalid operational secrets", () => {
    expect(() => runtimeConfig({ UPSTASH_REDIS_REST_URL: "https://redis.example.com" })).toThrow(/together/);
    expect(() => runtimeConfig({ CRON_SECRET: "short" })).toThrow(/CRON_SECRET/);
  });

  it("normalizes the server-side administrator allowlist", () => {
    expect(configuredAdminEmails({ ADMIN_EMAILS: " OWNER@EXAMPLE.COM, admin@example.com " }))
      .toEqual(["owner@example.com", "admin@example.com"]);
  });

  it("turns pasted Redis settings into the REST URL the client accepts", () => {
    const config = runtimeConfig({
      UPSTASH_REDIS_REST_URL: ' "https://eu1-example.upstash.io/" ',
      UPSTASH_REDIS_REST_TOKEN: " 'token' ",
    });
    expect(config.UPSTASH_REDIS_REST_URL).toBe("https://eu1-example.upstash.io");
    expect(config.UPSTASH_REDIS_REST_TOKEN).toBe("token");
    expect(runtimeConfig({
      UPSTASH_REDIS_REST_URL: "rediss://default:secret@eu1-example.upstash.io:6379",
      UPSTASH_REDIS_REST_TOKEN: "token",
    }).UPSTASH_REDIS_REST_URL).toBe("https://eu1-example.upstash.io");
  });

  it("disables Redis instead of crashing when the address is unusable", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const config = runtimeConfig({ UPSTASH_REDIS_REST_URL: "ftp://redis.example.com", UPSTASH_REDIS_REST_TOKEN: "token" });
    expect(config.UPSTASH_REDIS_REST_URL).toBeUndefined();
    expect(config.UPSTASH_REDIS_REST_TOKEN).toBeUndefined();
    expect(error.mock.calls[0]?.[0]).not.toContain("redis.example.com");
    error.mockRestore();
  });
});
