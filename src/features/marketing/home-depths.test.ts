import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf-8");

const home = read("src/app/(marketing)/page.tsx");
const howItWorks = read("src/app/(marketing)/how-it-works/page.tsx");
const calculator = read("src/features/marketing/components/solar-calculator.tsx");

describe("marketing depth levels", () => {
  it("walks the home page through the three-step open-source journey", () => {
    expect(home).toContain("From your bill to a clear solar plan");
    expect(home).toContain("Estimate from your bill");
    expect(home).toContain("/tools/solar-calculator");
    expect(home).toContain("Design your site");
    expect(home).toContain("/workspace/studio");
    expect(home).toContain("Share a proposal");
    expect(home).toContain("/deliverables");
    expect(home).not.toContain("Compare supplier quotes");
  });

  it("opens the Design studio from each industry starting point", () => {
    for (const template of ["hospital-50kw", "tea-factory-100kw", "school-20kw", "petrol-station-15kw", "water-pumping-15kw"]) {
      expect(home).toContain(`template: "${template}"`);
    }
    expect(home).toContain("/workspace/studio?template=");
  });

  it("communicates open-source free access without Pro paywall copy", () => {
    expect(home).toContain('cost: "Free, no account."');
    expect(home).toContain('cost: "Free open workspace."');
    expect(home).toContain('cost: "100% free exports."');
    expect(home).not.toContain("Pro PDF");
    expect(calculator).toContain("It needs a free account.");
  });

  it("uses three clear workflow steps without supplier exchange", () => {
    expect(home).toContain("Three clear steps");
    expect(home).not.toContain("supplier quote comparisons");
  });

  it("calculates the hero example instead of typing its figures in", () => {
    expect(home).toContain("estimateSolar(");
    expect(home).not.toMatch(/15\.5 kWp|49,9\d\d/);
  });

  it("keeps internal level numbers and engineering jargon off public pages", () => {
    for (const source of [home, howItWorks, calculator]) {
      expect(source).not.toMatch(/Level [123]/);
      expect(source).not.toContain("8,760");
      expect(source).not.toContain("dispatch");
    }
  });

  it("sends calculator results into the Design studio with their numbers", () => {
    expect(calculator).toContain("Want more than an estimate?");
    expect(calculator).toContain("studioHrefWith");
    expect(calculator).toContain("dailyKwh: estimate.dailyUseKwh");
    expect(calculator).toContain("Design your site");
    expect(calculator).not.toContain("/workspace/quick-sizing");
  });
});
