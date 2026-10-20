import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf-8");

const home = read("src/app/(marketing)/page.tsx");
const howItWorks = read("src/app/(marketing)/how-it-works/page.tsx");
const calculator = read("src/features/marketing/components/solar-calculator.tsx");

describe("marketing depth levels", () => {
  it("shows the three ways to use StimaPulse on the home page", () => {
    expect(home).toContain("Choose how deep to go");
    expect(home).toContain("Quick estimate");
    expect(home).toContain("#estimate");
    expect(home).toContain("Quick quote");
    expect(home).toContain("/workspace/quick-sizing");
    expect(home).toContain("Full assessment");
    expect(home).toContain("/workspace/plan");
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
