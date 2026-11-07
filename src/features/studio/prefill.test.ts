import { describe, expect, it } from "vitest";
import { studioHrefWith, studioPrefillFromQuery } from "./prefill";

describe("Studio prefill from a quick estimate", () => {
  it("keeps the numbers the planner already gave", () => {
    expect(studioPrefillFromQuery({ daily: "80", backup: "4", essential: "3", tariff: "28.5" })).toEqual({ dailyKwh: 80, backupHours: 4, essentialKw: 3, tariffMajor: 28.5 });
  });

  it("drops values out of range and returns nothing when nothing is usable", () => {
    expect(studioPrefillFromQuery({ daily: "-5", backup: "500", tariff: "abc" })).toBeNull();
    expect(studioPrefillFromQuery({ daily: "40", backup: "999" })).toEqual({ dailyKwh: 40 });
  });

  it("round-trips through the link", () => {
    const href = studioHrefWith({ dailyKwh: 79.6, backupHours: 4, essentialKw: 3.04, tariffMajor: 28.53 });
    expect(href).toBe("/workspace/studio?daily=80&backup=4&essential=3&tariff=28.5");
    expect(studioHrefWith({})).toBe("/workspace/studio");
  });
});
