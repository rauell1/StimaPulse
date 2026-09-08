import { describe, expect, it } from "vitest";
import { firstSearchParam, recoveryFailureMessage } from "./recovery-response";

describe("recoveryFailureMessage", () => {
  it("reports invalid and expired reset links consistently", () => {
    expect(recoveryFailureMessage({ code: "INVALID_TOKEN" }, "Fallback")).toMatch(
      /invalid or expired/i,
    );
  });

  it("does not expose provider errors", () => {
    expect(
      recoveryFailureMessage({ message: "Reset password isn't enabled" }, "Fallback"),
    ).toBe("Fallback");
  });

  it("uses the safe fallback when no provider message is available", () => {
    expect(recoveryFailureMessage(undefined, "Fallback")).toBe("Fallback");
  });
});

describe("firstSearchParam", () => {
  it("accepts Next.js string and array search parameters", () => {
    expect(firstSearchParam("token-one")).toBe("token-one");
    expect(firstSearchParam(["token-one", "token-two"])).toBe("token-one");
    expect(firstSearchParam(undefined)).toBeNull();
  });
});
