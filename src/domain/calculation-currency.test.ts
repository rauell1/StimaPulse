import { describe, expect, it } from "vitest";
import { calculationOutdated, outdatedCalculationNotice } from "./calculation-currency";

describe("saved calculation currency", () => {
  it("flags runs from engines before 1.3.0 and unreadable versions", () => {
    expect(calculationOutdated("1.2.0")).toBe(true);
    expect(calculationOutdated("1.1.0")).toBe(true);
    expect(calculationOutdated("1.0.9")).toBe(true);
    expect(calculationOutdated("0.9.0")).toBe(true);
    expect(calculationOutdated("")).toBe(true);
    expect(calculationOutdated(null)).toBe(true);
    expect(calculationOutdated("v-next")).toBe(true);
  });
  it("accepts the audited engine and later", () => {
    expect(calculationOutdated("1.3.0")).toBe(false);
    expect(calculationOutdated("1.10.0")).toBe(false);
    expect(calculationOutdated("2.0.0")).toBe(false);
  });
  it("names the old version in the notice", () => {
    expect(outdatedCalculationNotice("1.1.0")).toMatch(/earlier engine \(1\.1\.0\)/);
  });
});
