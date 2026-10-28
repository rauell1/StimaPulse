import { describe, expect, it } from "vitest";
import type { DesignAssessment } from "./design-assessment";
import { assessmentSummary, investmentVerdict, sensitivitySummary } from "./plain-language";
import type { FinancialSummary } from "./schema";
import type { SensitivityResult } from "./sensitivity";

const money = (minor: number) => `KES ${Math.round(minor / 100).toLocaleString("en-KE")}`;
const financial = (patch: Partial<FinancialSummary>): FinancialSummary => ({
  currency: "KES", baselineCostDayMinor: 500_000, systemCostDayMinor: 100_000, savingsDayMinor: 400_000, savingsYear1Minor: 146_000_000,
  npvMinor: 300_000_000, irrFrac: 0.2, mirrFrac: 0.15, lcoeMinorPerKwh: 1_500, simplePaybackYears: 4.9, discountedPaybackYears: 6,
  lifetimeSavingsMinor: 2_000_000_000, co2AvoidedKgYear: null, ...patch,
});

describe("investment verdict", () => {
  it("calls a fast, positive project a strong investment", () => {
    const verdict = investmentVerdict(financial({}), money);
    expect(verdict.tone).toBe("good");
    expect(verdict.headline).toBe("A strong investment: pays for itself in 4.9 years");
    expect(verdict.detail).toContain("KES 1,460,000 in the first year");
  });

  it("separates slow-but-positive, negative and unpriced cases", () => {
    expect(investmentVerdict(financial({ simplePaybackYears: 11 }), money).tone).toBe("fair");
    const poor = investmentVerdict(financial({ npvMinor: -50_000_000, simplePaybackYears: 16 }), money);
    expect(poor.tone).toBe("poor");
    expect(poor.detail).toContain("KES 500,000 more than it saves");
    expect(investmentVerdict(financial({ savingsYear1Minor: -1 }), money).headline).toBe("Not worth it at today's prices");
    expect(investmentVerdict(financial({ baselineCostDayMinor: 0 }), money).tone).toBe("unknown");
  });
});

describe("assessment summary", () => {
  const dimension = (id: DesignAssessment["dimensions"][number]["id"], score: number | null) => ({ id, label: id, score, rating: null, evidence: "", basis: "" });

  it("names strengths and the weakest areas in plain words", () => {
    const text = assessmentSummary({ score: 63, grade: "C", dimensions: [dimension("reliability", 100), dimension("curtailment", 100), dimension("renewable-fraction", 48), dimension("battery-utilization", 5), dimension("generator-efficiency", null)] });
    expect(text).toBe("Design grade C (63 out of 100). It keeps the power on and uses nearly all the solar it makes. Worth a look: the battery is rarely used and most power still comes from the grid or generator.");
  });

  it("says when nothing needs attention", () => {
    expect(assessmentSummary({ score: 92, grade: "A", dimensions: [dimension("reliability", 100), dimension("cost-efficiency", 84)] })).toContain("Nothing needs attention.");
  });
});

describe("sensitivity summary", () => {
  const result = (base: number, cases: Record<string, [number, number]>): SensitivityResult => ({
    base: { label: "Base case", step: 0, npvMinor: base, lcoeMinorPerKwh: 1, irrFrac: 0.1, simplePaybackYears: 5 },
    rows: Object.entries(cases).map(([id, [low, high]]) => ({ id: id as never, label: id, cases: [low, high].map((npvMinor, i) => ({ label: String(i), step: i, npvMinor, lcoeMinorPerKwh: 1, irrFrac: 0.1, simplePaybackYears: 5 })) })),
  });

  it("names the two biggest drivers and confirms a robust project", () => {
    expect(sensitivitySummary(result(1_000_000, { "electricity-tariff": [400_000, 1_600_000], "discount-rate": [600_000, 1_300_000], "pv-cost": [900_000, 1_100_000] }), money))
      .toBe("Savings depend most on the electricity price and the cost of money (discount rate). The project stays worthwhile in every case tested.");
  });

  it("warns which changes could make it lose money", () => {
    expect(sensitivitySummary(result(100_000, { "electricity-tariff": [-300_000, 500_000], "battery-cost": [50_000, 150_000] }), money))
      .toBe("Savings depend most on the electricity price and battery prices. It could lose money if the electricity price moves against it (worst case KES -3,000).");
  });
});
