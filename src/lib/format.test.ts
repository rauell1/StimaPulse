import { describe, expect, it } from "vitest";
import { formatMoneyMinor, formatNumber, localeForCountry } from "./format";

describe("regional formatting", () => {
  it("selects a locale for every supported market and falls back safely", () => {
    expect(localeForCountry("KE")).toBe("en-KE");
    expect(localeForCountry("XX")).toBe("en");
  });

  it("respects minor unit exponents", () => {
    expect(formatMoneyMinor(123_456, "KES", 2, "KE")).toContain("1,234.56");
    expect(formatMoneyMinor(123_456, "RWF", 0, "RW")).toContain("123,456");
    expect(formatMoneyMinor(1_234, "LYD", 3, "LY")).toContain("1.234");
  });

  it("formats regional numbers deterministically", () => {
    expect(formatNumber(12_345.6, "UG", { maximumFractionDigits: 1 })).toBe(
      "12,345.6",
    );
  });
});
