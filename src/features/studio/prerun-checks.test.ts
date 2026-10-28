import { describe, expect, it } from "vitest";
import { DEFAULT_SIZING_REQUEST, sizeSystem } from "@/domain/sizing";
import { defaultDraft } from "@/features/workspace/plan-draft";
import { COUNTIES } from "./county-sunshine";
import { capacityFromArea } from "./geo";
import { prerunChecks, readyToRun, type PrerunInput } from "./prerun-checks";

const kisumu = COUNTIES.find(county => county.slug === "kisumu")!;
const base: PrerunInput = {
  county: kisumu,
  capacity: capacityFromArea(400, "rooftop", 620),
  dailyKwh: 120,
  peakKw: 9,
  evChargers: 0,
  draft: { ...defaultDraft(), offPeakPriceMajor: 28, peakPriceMajor: 32, solarSource: "NASA POWER, Kisumu (Kisumu County)" },
  sizing: sizeSystem(DEFAULT_SIZING_REQUEST),
  sizingError: null,
};

describe("pre-run checklist", () => {
  it("is all ready for a complete design, one line per earlier step", () => {
    const checks = prerunChecks(base);
    expect(checks.map(check => check.step)).toEqual(["project-setup", "load-profile", "solar-resource", "system-design", "financial-model"]);
    expect(checks.every(check => check.state === "ready")).toBe(true);
    expect(checks.find(check => check.id === "site")!.detail).toContain("Kisumu County");
    expect(checks.find(check => check.id === "prices")!.detail).toBe("KES 28.00 per kWh, KES 32.00 at peak");
    expect(readyToRun(checks)).toBe(true);
  });

  it("flags gaps that only weaken the result without blocking it", () => {
    const checks = prerunChecks({ ...base, county: null, capacity: null, draft: { ...base.draft, solarSource: null, offPeakPriceMajor: 0 } });
    expect(checks.filter(check => check.state === "check").map(check => check.id)).toEqual(["site", "sunshine", "prices"]);
    expect(readyToRun(checks)).toBe(true);
  });

  it("blocks the run without demand or a buildable system", () => {
    const checks = prerunChecks({ ...base, dailyKwh: 0, sizing: null, sizingError: "Add some demand to the load profile before simulating." });
    expect(checks.filter(check => check.state === "missing").map(check => check.id)).toEqual(["power-use", "system"]);
    expect(checks.find(check => check.id === "system")!.detail).toContain("Add some demand");
    expect(readyToRun(checks)).toBe(false);
  });
});
