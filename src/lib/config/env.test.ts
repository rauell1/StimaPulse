import { describe, expect, it } from "vitest";
import { parseServerEnv } from "./env";

const VALID = {
  NEON_AUTH_BASE_URL: "https://ep-test.neonauth.aws.neon.tech",
  NEON_AUTH_COOKIE_SECRET: "a".repeat(32),
  DATABASE_URL: "postgresql://user:pass@ep-test-pooler.aws.neon.tech/neondb",
  NODE_ENV: "test",
};

describe("parseServerEnv", () => {
  it("treats blank optional values as unset and applies defaults", () => {
    const env = parseServerEnv({
      ...VALID,
      APP_BASE_URL: "",
      RESEND_API_KEY: "",
      EMAIL_FROM: "",
      PUBLIC_REGISTRATIONS_ENABLED: "",
      BACKGROUND_JOBS_MODE: "",
      REPORT_ARTIFACTS_MODE: "",
      QSTASH_TOKEN: "",
      BLOB_READ_WRITE_TOKEN: "",
    });

    expect(env.APP_BASE_URL).toBeUndefined();
    expect(env.RESEND_API_KEY).toBeUndefined();
    expect(env.PUBLIC_REGISTRATIONS_ENABLED).toBe(false);
    expect(env.BACKGROUND_JOBS_MODE).toBe("inline");
    expect(env.REPORT_ARTIFACTS_MODE).toBe("dynamic");
  });

  it("accepts a valid environment", () => {
    const env = parseServerEnv(VALID);
    expect(env.NEON_AUTH_BASE_URL).toBe(VALID.NEON_AUTH_BASE_URL);
    expect(env.PUBLIC_REGISTRATIONS_ENABLED).toBe(false);
  });

  it("enables public registrations only when explicitly set", () => {
    const env = parseServerEnv({
      ...VALID,
      PUBLIC_REGISTRATIONS_ENABLED: "true",
    });
    expect(env.PUBLIC_REGISTRATIONS_ENABLED).toBe(true);
  });

  it("requires complete QStash configuration when queue mode is enabled", () => {
    expect(() =>
      parseServerEnv({ ...VALID, BACKGROUND_JOBS_MODE: "qstash" }),
    ).toThrow(/QSTASH_TOKEN/);
  });

  it("accepts complete QStash configuration", () => {
    const env = parseServerEnv({
      ...VALID,
      BACKGROUND_JOBS_MODE: "qstash",
      APP_BASE_URL: "https://app.example.com",
      QSTASH_TOKEN: "token",
      QSTASH_CURRENT_SIGNING_KEY: "current",
      QSTASH_NEXT_SIGNING_KEY: "next",
    });
    expect(env.BACKGROUND_JOBS_MODE).toBe("qstash");
  });

  it("rejects partial Redis credentials", () => {
    expect(() =>
      parseServerEnv({
        ...VALID,
        UPSTASH_REDIS_REST_URL: "https://redis.example.com",
      }),
    ).toThrow(/must be set together/);
  });

  it("requires Redis credentials in production", () => {
    expect(() =>
      parseServerEnv({ ...VALID, NODE_ENV: "production" }),
    ).toThrow(/UPSTASH_REDIS_REST_URL/);
  });

  it("accepts a production environment with Redis fully configured", () => {
    const env = parseServerEnv({
      ...VALID,
      NODE_ENV: "production",
      UPSTASH_REDIS_REST_URL: "https://redis.upstash.io",
      UPSTASH_REDIS_REST_TOKEN: "token",
    });
    expect(env.UPSTASH_REDIS_REST_URL).toBe("https://redis.upstash.io");
  });

  it("rejects a missing base URL and names the variable", () => {
    expect(() =>
      parseServerEnv({ ...VALID, NEON_AUTH_BASE_URL: undefined }),
    ).toThrow(/NEON_AUTH_BASE_URL/);
  });

  it("rejects a non-https base URL", () => {
    expect(() =>
      parseServerEnv({ ...VALID, NEON_AUTH_BASE_URL: "http://insecure.example" }),
    ).toThrow(/https/);
  });

  it("rejects a cookie secret shorter than 32 characters", () => {
    expect(() =>
      parseServerEnv({ ...VALID, NEON_AUTH_COOKIE_SECRET: "short" }),
    ).toThrow(/32/);
  });

  it("rejects a non-postgres DATABASE_URL", () => {
    expect(() =>
      parseServerEnv({ ...VALID, DATABASE_URL: "https://not-a-db.example" }),
    ).toThrow(/postgres/);
  });

  it("never echoes the received secret value in the error", () => {
    try {
      parseServerEnv({ ...VALID, NEON_AUTH_COOKIE_SECRET: "supersecretvalue" });
      expect.unreachable("should have thrown");
    } catch (error) {
      expect(String(error)).not.toContain("supersecretvalue");
    }
  });
  it("keeps proposal videos off unless enabled with their credentials", () => {
    expect(parseServerEnv(VALID).PROPOSAL_VIDEOS_MODE).toBe("off");
    expect(() => parseServerEnv({ ...VALID, PROPOSAL_VIDEOS_MODE: "hyperframes-cloud" })).toThrow(/HEYGEN_API_KEY.*PROPOSAL_VIDEOS_MODE/);
    const env = parseServerEnv({
      ...VALID, PROPOSAL_VIDEOS_MODE: "hyperframes-cloud", HEYGEN_API_KEY: "hg_test",
      APP_BASE_URL: "https://app.example.test", BLOB_READ_WRITE_TOKEN: "blob_test",
    });
    expect(env.PROPOSAL_VIDEOS_MODE).toBe("hyperframes-cloud");
    expect(env.HEYGEN_API_URL).toBe("https://api.heygen.com");
  });
});
