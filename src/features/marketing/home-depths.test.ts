import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf-8");

const home = read("src/app/(marketing)/page.tsx");
const howItWorks = read("src/app/(marketing)/how-it-works/page.tsx");
const calculator = read("src/features/marketing/components/solar-calculator.tsx");

describe("marketing depth levels", () => {
  it("walks the home page through the four-step journey", () => {
    expect(home).toContain("How it works");
    expect(home).toContain("Estimate from your bill");
    expect(home).toContain("#estimate");
    expect(home).toContain("Design your site");
    expect(home).toContain("/workspace/studio");
    expect(home).toContain("Final results and proposal");
    expect(home).toContain("Compare supplier quotes");
  });

  it("opens the Design studio from each industry starting point", () => {
    for (const template of ["hospital-50kw", "tea-factory-100kw", "school-20kw", "petrol-station-15kw"]) {
      expect(home).toContain(`template: "${template}"`);
    }
    expect(home).toContain("/workspace/studio?template=");
  });

  it("says which steps need an account", () => {
    expect(home).toContain('tag: "Free, no account"');
    expect(home).toContain('tag: "Free account"');
    expect(calculator).toContain("Both need a free account.");
  });

  it("keeps supplier quote comparison on the home page", () => {
    expect(home).toContain("compare quotes (Pro)");
  });

  it("keeps internal level numbers and engineering jargon off public pages", () => {
    for (const source of [home, howItWorks, calculator]) {
      expect(source).not.toMatch(/Level [123]/);
      expect(source).not.toContain("8,760");
      expect(source).not.toContain("dispatch");
    }
  });

  it("offers both next steps from the calculator results", () => {
    expect(calculator).toContain("Want more than an estimate?");
    expect(calculator).toContain("/workspace/quick-sizing");
    expect(calculator).toContain("quickQuoteHref");
    expect(calculator).toContain("Get a quick quote");
    expect(calculator).toContain("/workspace/plan");
    expect(calculator).toContain("Full assessment");
  });
});
