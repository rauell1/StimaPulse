import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("Marketing homepage and how it works depth levels (PR 7)", () => {
  it("showcases the 3 depth levels on the marketing home page", () => {
    const source = fs.readFileSync(
      path.join(process.cwd(), "src/app/(marketing)/page.tsx"),
      "utf-8",
    );

    expect(source).toContain("Choose how deep to go");
    expect(source).toContain("Three ways to use StimaPulse.");
    // Level 1: Quick estimate
    expect(source).toContain("Quick estimate");
    expect(source).toContain("Level 1 · Free, no account");
    expect(source).toContain("#estimate");
    // Level 2: Quick quote
    expect(source).toContain("Quick quote");
    expect(source).toContain("Level 2 · Single screen");
    expect(source).toContain("/workspace/quick-sizing");
    // Level 3: Full assessment
    expect(source).toContain("Full assessment");
    expect(source).toContain("Level 3 · Engineering depth");
    expect(source).toContain("/workspace/plan");
  });

  it("features step-up CTAs in solar calculator results", () => {
    const source = fs.readFileSync(
      path.join(process.cwd(), "src/features/marketing/components/solar-calculator.tsx"),
      "utf-8",
    );

    expect(source).toContain("Want the full picture? Create a workspace");
    expect(source).toContain("Ready to go deeper?");
    expect(source).toContain("/workspace/quick-sizing");
    expect(source).toContain("Get a quick quote");
    expect(source).toContain("/workspace/plan");
    expect(source).toContain("Full assessment");
  });

  it("aligns how-it-works steps with the 3 depths", () => {
    const source = fs.readFileSync(
      path.join(process.cwd(), "src/app/(marketing)/how-it-works/page.tsx"),
      "utf-8",
    );

    expect(source).toContain("Level 1 · Free calculator");
    expect(source).toContain("Level 2 · Single screen");
    expect(source).toContain("Level 3 · Engineering depth");
  });
});
