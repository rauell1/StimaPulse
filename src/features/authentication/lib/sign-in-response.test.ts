import { describe, expect, it } from "vitest";
import { authFailureMessage, readAuthFailure } from "./sign-in-response";

describe("fresh sign-in response handling", () => {
  it("reads top-level and nested provider error codes", async () => {
    await expect(readAuthFailure(Response.json({ code: "invalid_origin" }, { status: 403 }))).resolves.toEqual({ code: "INVALID_ORIGIN" });
    await expect(readAuthFailure(Response.json({ error: { code: "email_not_verified" } }, { status: 403 }))).resolves.toEqual({ code: "EMAIL_NOT_VERIFIED" });
  });

  it("maps provider and availability failures without exposing upstream details", () => {
    expect(authFailureMessage(403, { code: "INVALID_ORIGIN" })).toMatch(/not configured/);
    expect(authFailureMessage(403, { code: "EMAIL_NOT_VERIFIED" })).toMatch(/Verify your email/);
    expect(authFailureMessage(429, {})).toMatch(/Too many/);
    expect(authFailureMessage(503, {})).toMatch(/temporarily unavailable/);
    expect(authFailureMessage(401, {})).toBe("Incorrect email or password.");
  });
});
