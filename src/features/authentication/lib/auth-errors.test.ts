import { describe, expect, it } from "vitest";
import { isEmailNotVerified, normalizeAuthError } from "./auth-errors";

describe("auth error normalization", () => {
  it("recognizes explicit verification codes in returned and thrown shapes", () => {
    expect(isEmailNotVerified({ code: "EMAIL_NOT_VERIFIED", status: 403 })).toBe(true);
    expect(isEmailNotVerified({ error: { code: "EMAIL_NOT_CONFIRMED" } })).toBe(true);
  });

  it("does not treat every 403 as an unverified email", () => {
    expect(isEmailNotVerified({ code: "INVALID_ORIGIN", status: 403 })).toBe(false);
    expect(isEmailNotVerified({ status: 403 })).toBe(false);
  });

  it("normalizes nested SDK errors", () => {
    expect(normalizeAuthError({ error: { code: "FAILED", status: 400, message: "No" } })).toEqual({
      code: "FAILED",
      status: 400,
      message: "No",
    });
  });
});
