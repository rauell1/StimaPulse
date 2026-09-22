import { describe, expect, it } from "vitest";
import { matchesQuery } from "./matches-query";

describe("matchesQuery", () => {
  const inverter = ["deye-hv-60", "Deye", "SUN-60K-SG01HP3", "hybrid", "3P", 60];

  it("matches everything when the query is empty or blank", () => {
    expect(matchesQuery("", ...inverter)).toBe(true);
    expect(matchesQuery("   ", ...inverter)).toBe(true);
  });

  it("ignores case", () => {
    expect(matchesQuery("DEYE", ...inverter)).toBe(true);
    expect(matchesQuery("deye", ...inverter)).toBe(true);
  });

  it("matches on numeric fields", () => {
    expect(matchesQuery("60", ...inverter)).toBe(true);
  });

  it("requires every term, so extra words narrow the result", () => {
    expect(matchesQuery("deye hybrid", ...inverter)).toBe(true);
    expect(matchesQuery("deye grid-tied", ...inverter)).toBe(false);
  });

  it("matches terms across different fields in any order", () => {
    expect(matchesQuery("3p deye", ...inverter)).toBe(true);
  });

  it("tolerates repeated whitespace between terms", () => {
    expect(matchesQuery("  deye    3p  ", ...inverter)).toBe(true);
  });

  it("does not match a term absent from every field", () => {
    expect(matchesQuery("huawei", ...inverter)).toBe(false);
  });
});
