import { describe, expect, it } from "vitest";
import { furthestReachableStep, missingRequirements, type RequirementInput } from "./step-requirements";

const complete: RequirementInput = {
  projectName: "Kisumu clinic",
  hasCounty: true,
  dailyKwh: 60,
  sunshineConfirmed: true,
  sunshineLoading: false,
  systemBuildable: true,
  gridAvailable: true,
  electricityPrice: 28,
  hasGenerator: false,
  dieselPrice: 0,
  exportAllowed: false,
  exportPrice: null,
  resultsCurrent: true,
};

describe("Studio step requirements", () => {
  it("opens every step once everything is filled in", () => {
    expect(furthestReachableStep(complete)).toBe(6);
  });

  it("needs a project name and a county before leaving the site step", () => {
    const missing = missingRequirements("project-setup", { ...complete, projectName: "  ", hasCounty: false });
    expect(missing.map(item => item.id)).toEqual(["name", "county"]);
    expect(furthestReachableStep({ ...complete, projectName: "" })).toBe(0);
  });

  it("locks later steps at the first one with something missing", () => {
    expect(furthestReachableStep({ ...complete, dailyKwh: 0 })).toBe(1);
    expect(furthestReachableStep({ ...complete, sunshineConfirmed: false })).toBe(2);
    expect(furthestReachableStep({ ...complete, sunshineLoading: true })).toBe(2);
    expect(furthestReachableStep({ ...complete, systemBuildable: false })).toBe(3);
    expect(furthestReachableStep({ ...complete, resultsCurrent: false })).toBe(5);
  });

  it("asks only for the prices the system actually uses", () => {
    expect(missingRequirements("financial-model", { ...complete, electricityPrice: 0 }).map(item => item.id)).toEqual(["electricity-price"]);
    expect(missingRequirements("financial-model", { ...complete, gridAvailable: false, electricityPrice: 0 })).toEqual([]);
    expect(missingRequirements("financial-model", { ...complete, hasGenerator: true, exportAllowed: true }).map(item => item.id)).toEqual(["diesel-price", "export-price"]);
  });
});
