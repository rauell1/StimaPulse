import { describe, expect, it } from "vitest";
import { parseServerEnv } from "./env";

const VALID = {
  NEON_AUTH_BASE_URL: "https://ep-test.neonauth.aws.neon.tech",
  NEON_AUTH_COOKIE_SECRET: "a".repeat(32),
  DATABASE_URL: "postgresql://user:pass@ep-test-pooler.aws.neon.tech/neondb",
  NODE_ENV: "test",
};

describe("parseServerEnv", () => {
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
});
