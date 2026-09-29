import { expect, it } from "vitest";
import { evaluateFinancingCase } from "./project-finance";

// Independent reference values computed by hand (Python, closed-form annuity
// A = P r (1+r)^n / ((1+r)^n - 1) and NPV = -C + sum CF/(1+d)^t). Software check only.
it("matches a hand-computed loan annuity, DSCR and project NPV", () => {
  const result = evaluateFinancingCase({
    projectCapexMinor: 120_000_000, annualRevenueMinor: 40_000_000, annualOperatingCostMinor: 5_000_000,
    analysisYears: 10, discountRateFrac: 0.1,
    structure: { type: "loan", equityMinor: 20_000_000, principalMinor: 100_000_000, annualInterestFrac: 0.12, tenorYears: 5 },
  });
  expect(result.cashflows[0].debtServiceMinor).toBe(27_740_973);
  expect(result.minimumDscr).toBeCloseTo(1.261671, 5);
  expect(result.cashflows[5].debtServiceMinor).toBe(0); // loan repaid after the 5-year tenor
  expect(result.projectNpvMinor).toBe(95_059_849);
});
