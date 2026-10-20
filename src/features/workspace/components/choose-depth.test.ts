import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { PLANS } from "@/lib/billing/plans";
import { formatNumber } from "@/lib/format";

const source = fs.readFileSync(
  path.join(process.cwd(), "src/features/workspace/components/choose-depth.tsx"),
  "utf-8",
);

describe("choose depth section", () => {
  it("formats plan allowances without hardcoding numbers", () => {
    expect(formatNumber(PLANS.free.calculationsPerMonth, "KE")).toBe("3");
    expect(formatNumber(PLANS.pro.calculationsPerMonth, "KE")).toBe("1,000");
    expect(source).toContain("plan.calculationsPerMonth");
  });

  it("uses the shared level vocabulary for the step up to the Quick quote", () => {
    expect(source).toContain("getLevelInfo(1).nextStepLabel");
    expect(source).not.toContain("See the full quote");
    expect(source).toContain("Everything from the Quick quote carries into the full assessment.");
  });

  it("keeps the estimate card honest about what is saved", () => {
    expect(source).toContain("Estimate only, not saved.");
  });
});
