// serverEnv() reads these lazily; set them before importing the module.
process.env.NEON_AUTH_BASE_URL = "https://ep-test.neonauth.aws.neon.tech";
process.env.NEON_AUTH_COOKIE_SECRET = "x".repeat(40);
process.env.DATABASE_URL = "postgresql://u:p@ep-test-pooler.aws.neon.tech/neondb";

import { describe, expect, it } from "vitest";
import { createEmailToken, readEmailToken } from "./tokens";

const at = (ms: number) => () => ms;

describe("email tokens", () => {
  it("round-trips email and subject for the matching purpose", () => {
    const token = createEmailToken({
      purpose: "delete-account",
      email: "User@Example.com",
      subject: "user-123",
      ttlSeconds: 3600,
      now: at(0),
    });
    const result = readEmailToken(token, "delete-account", at(1000));
    expect(result).toEqual({
      ok: true,
      email: "user@example.com",
      subject: "user-123",
    });
  });

  it("rejects a token read with the wrong purpose", () => {
    const token = createEmailToken({
      purpose: "unsubscribe",
      email: "a@b.com",
      ttlSeconds: 3600,
      now: at(0),
    });
    const result = readEmailToken(token, "confirm-subscription", at(0));
    expect(result).toEqual({ ok: false, reason: "purpose" });
  });

  it("rejects an expired token", () => {
    const token = createEmailToken({
      purpose: "confirm-subscription",
      email: "a@b.com",
      ttlSeconds: 100,
      now: at(0),
    });
    // 200 seconds later, in milliseconds.
    const result = readEmailToken(token, "confirm-subscription", at(200_000));
    expect(result).toEqual({ ok: false, reason: "expired" });
  });

  it("rejects a tampered signature", () => {
    const token = createEmailToken({
      purpose: "unsubscribe",
      email: "a@b.com",
      ttlSeconds: 3600,
      now: at(0),
    });
    const [payload] = token.split(".");
    const forged = `${payload}.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA`;
    const result = readEmailToken(forged, "unsubscribe", at(0));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("bad-signature");
  });

  it("rejects a tampered payload (signature no longer matches)", () => {
    const token = createEmailToken({
      purpose: "unsubscribe",
      email: "a@b.com",
      ttlSeconds: 3600,
      now: at(0),
    });
    const [, signature] = token.split(".");
    const evil = Buffer.from(
      JSON.stringify({ p: "unsubscribe", e: "attacker@evil.com", x: 9e9 }),
    )
      .toString("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    const result = readEmailToken(`${evil}.${signature}`, "unsubscribe", at(0));
    expect(result.ok).toBe(false);
  });

  it("rejects a malformed token", () => {
    expect(readEmailToken("not-a-token", "unsubscribe", at(0))).toEqual({
      ok: false,
      reason: "malformed",
    });
  });
});
