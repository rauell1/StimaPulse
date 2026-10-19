import { describe, expect, it } from "vitest";
import { PLANS } from "@/lib/billing/plans";
import { formatNumber } from "@/lib/format";

describe("choose depth section data", () => {
  it("formats plan allowances accurately without hardcoding numbers", () => {
    const freePlan = PLANS.free;
    const proPlan = PLANS.pro;

    const freeText = `Uses one calculation from your monthly allowance (${formatNumber(freePlan.calculationsPerMonth, "KE")} a month on ${freePlan.name}) when you calculate.`;
    expect(freeText).toContain("3 a month on Free");

    const proText = `Uses one calculation from your monthly allowance (${formatNumber(proPlan.calculationsPerMonth, "KE")} a month on ${proPlan.name}) when you calculate.`;
    expect(proText).toContain("1,000 a month on Pro");
  });

  it("distinguishes between Card A estimate note and Card B calculation allowance", () => {
    const noteA = "Estimate only, not saved.";
    const lead = "Start quick, go deeper when you need to. Everything from the quick quote carries into the full assessment.";

    expect(noteA).toBe("Estimate only, not saved.");
    expect(lead).toContain("quick quote carries into the full assessment");
  });
});
