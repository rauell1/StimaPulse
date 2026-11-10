import { describe, expect, it } from "vitest";
import { computeKenyaTaxShield, evaluateFinancingCase, formatFinanceCaseForDisplay, loanCoverage } from "./project-finance";

describe("formatFinanceCaseForDisplay", () => {
  const money = (minor: number) => `${(minor / 100).toFixed(2)} KES`;

  const cashInput = {
    projectCapexMinor: 5_000_000,
    annualRevenueMinor: 1_200_000,
    annualOperatingCostMinor: 300_000,
    analysisYears: 20,
    discountRateFrac: 0.1,
    structure: { type: "cash" as const, equityMinor: 5_000_000 },
  };

  it("formats assumptions and headline results as money", () => {
    const stored = {
      assumptions: {
        projectCapexMinor: cashInput.projectCapexMinor,
        annualRevenueMinor: cashInput.annualRevenueMinor,
        annualOperatingCostMinor: cashInput.annualOperatingCostMinor,
        analysisYears: cashInput.analysisYears,
        discountRateFrac: cashInput.discountRateFrac,
        structure: cashInput.structure,
      },
      results: evaluateFinancingCase(cashInput),
    };
    const display = formatFinanceCaseForDisplay(stored, money);
    expect(display.assumptions["Project CAPEX"]).toBe("50000.00 KES");
    expect(display.assumptions["Annual revenue"]).toBe("12000.00 KES");
    expect(display.assumptions["Annual operating cost"]).toBe("3000.00 KES");
    expect(display.assumptions["Analysis years"]).toBe(20);
    expect(display.assumptions["Discount rate"]).toBe("10%");
    expect(display.assumptions.Structure).toBe("cash");
    // NPV = -capex + (revenue - opex) discounted at 10% over 20 years.
    const expectedNpv = Math.round(
      -5_000_000 + 900_000 * ((1 - 1.1 ** -20) / 0.1),
    );
    expect(display.results["Project NPV"]).toBe(money(expectedNpv));
    expect(display.results["Minimum DSCR"]).toBeNull();
    expect(display.results.Cashflows).toHaveLength(20);
    expect(display.results.Cashflows[0]).toMatchObject({
      year: 1,
      project: "9000.00 KES",
      equity: "9000.00 KES",
      debtService: "0.00 KES",
      dscr: null,
    });
  });

  it("renders the DSCR on loan structures and tolerates missing fields", () => {
    const loanInput = {
      projectCapexMinor: 5_000_000,
      annualRevenueMinor: 1_200_000,
      annualOperatingCostMinor: 300_000,
      analysisYears: 10,
      discountRateFrac: 0.1,
      structure: {
        type: "loan" as const,
        equityMinor: 1_000_000,
        principalMinor: 4_000_000,
        annualInterestFrac: 0.1,
        tenorYears: 5,
      },
    };
    const stored = {
      assumptions: {
        projectCapexMinor: loanInput.projectCapexMinor,
        annualRevenueMinor: loanInput.annualRevenueMinor,
        annualOperatingCostMinor: loanInput.annualOperatingCostMinor,
        analysisYears: loanInput.analysisYears,
        discountRateFrac: loanInput.discountRateFrac,
        structure: loanInput.structure,
      },
      results: evaluateFinancingCase(loanInput),
    };
    const display = formatFinanceCaseForDisplay(stored, money);
    expect(typeof display.results["Minimum DSCR"]).toBe("string");
    expect(display.results.Cashflows[0].debtService).not.toBeNull();
    expect(display.results.Cashflows[0].dscr).not.toBeNull();
  });

  it("degrades gracefully on empty or malformed payloads", () => {
    const display = formatFinanceCaseForDisplay(
      { assumptions: {}, results: {} },
      money,
    );
    expect(display.assumptions["Project CAPEX"]).toBeNull();
    expect(display.results["Project NPV"]).toBeNull();
    expect(display.results.Cashflows).toEqual([]);
    expect(display.assumptions["Discount rate"]).toBe("-");
  });
});

describe("loanCoverage", () => {
  const base = { capexMinor: 1_000_000_00, debtFrac: 0.7, annualInterestFrac: 0.12, tenorYears: 7, annualOperatingCostMinor: 10_000_00 };

  it("returns nothing when no part is borrowed", () => {
    expect(loanCoverage({ ...base, debtFrac: 0, annualSavingsMinor: 300_000_00 })).toBeNull();
  });

  it("works out the yearly repayment as an annuity", () => {
    const result = loanCoverage({ ...base, annualSavingsMinor: 300_000_00 })!;
    expect(result.principalMinor).toBe(700_000_00);
    // 700,000 at 12% over 7 years repays about 153,383 a year.
    expect(result.annualRepaymentMinor / 100).toBeCloseTo(153_383, -1);
  });

  it("grades the cover the way a lender would", () => {
    expect(loanCoverage({ ...base, annualSavingsMinor: 300_000_00 })!.tone).toBe("comfortable");
    expect(loanCoverage({ ...base, annualSavingsMinor: 175_000_00 })!.tone).toBe("tight");
    expect(loanCoverage({ ...base, annualSavingsMinor: 120_000_00 })!.tone).toBe("short");
  });

  it("calculates Kenya Section 15 capital deduction tax shield (30% corporate rate)", () => {
    const capexMinor = 10_000_000_00; // 10,000,000 KES
    const taxShield = computeKenyaTaxShield(capexMinor);
    expect(taxShield.eligibleCapexMinor).toBe(capexMinor);
    expect(taxShield.deductionRateFrac).toBe(1.0);
    expect(taxShield.taxRateFrac).toBe(0.30);
    // 30% of 10M = 3M KES tax savings in Year 1
    expect(taxShield.year1TaxSavingsMinor).toBe(3_000_000_00);
    // Effective net capex reduced to 7M KES
    expect(taxShield.effectiveNetCapexMinor).toBe(7_000_000_00);
  });
});
