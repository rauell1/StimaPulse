import { describe, expect, it } from "vitest";
import { moneyInputToMinor } from "./money-input";

describe("normal currency amounts at the form boundary", () => {
  it("converts decimal amounts exactly, including fractional precision", () => {
    expect(moneyInputToMinor("120000.50", "KES")).toBe(12000050);
    expect(moneyInputToMinor("0.29", "KES")).toBe(29);
    expect(moneyInputToMinor("120000", "UGX")).toBe(120000);
    expect(moneyInputToMinor("1.234", "LYD")).toBe(1234);
    expect(moneyInputToMinor("0", "KES")).toBe(0);
  });
  it("rejects missing, negative, malformed, unsafe and overprecise amounts", () => {
    for (const value of [null, "", "-1", "1e3", "NaN", "1,000", "0.001", "9007199254740992"]) {
      expect(() => moneyInputToMinor(value, "KES")).toThrow();
    }
    expect(() => moneyInputToMinor("1.5", "UGX")).toThrow("whole numbers");
    expect(() => moneyInputToMinor("1", "UNKNOWN")).toThrow("supported currency");
  });
});
