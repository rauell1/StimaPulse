import { z } from "zod";

export const financingStructureSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("cash"), equityMinor: z.number().int().min(0) }),
  z.object({
    type: z.literal("loan"),
    equityMinor: z.number().int().min(0),
    principalMinor: z.number().int().positive(),
    annualInterestFrac: z.number().min(0).max(1),
    tenorYears: z.number().int().positive().max(30),
  }),
  z.object({
    type: z.enum(["lease", "ppa", "energy-as-a-service", "pay-as-you-drive", "battery-as-a-service"]),
    upfrontMinor: z.number().int().min(0),
    annualPaymentMinor: z.number().int().min(0),
    termYears: z.number().int().positive().max(40),
  }),
]);

export interface FinanceCaseInput {
  projectCapexMinor: number;
  annualRevenueMinor: number;
  annualOperatingCostMinor: number;
  analysisYears: number;
  discountRateFrac: number;
  structure: z.infer<typeof financingStructureSchema>;
}

/**
 * The stored finance-case payload, ready for report-style display.
 * `money` formats a minor-unit figure (the caller supplies the market
 * currency) so the domain stays currency-agnostic and testable.
 */
export interface FinanceCaseDisplayPayload {
  assumptions: {
    "Project CAPEX": string | null;
    "Annual revenue": string | null;
    "Annual operating cost": string | null;
    "Analysis years": number;
    "Discount rate": string;
    Structure: string;
  };
  results: {
    "Project NPV": string | null;
    "Minimum DSCR": string | null;
    Cashflows: Array<{
      year: number;
      project: string | null;
      equity: string | null;
      debtService: string | null;
      dscr: string | null;
    }>;
  };
}

function minorOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function formatFinanceCaseForDisplay(
  stored: { assumptions: unknown; results: unknown },
  money: (minor: number) => string,
): FinanceCaseDisplayPayload {
  const assumptions = (stored.assumptions ?? {}) as Record<string, unknown>;
  const results = (stored.results ?? {}) as Record<string, unknown>;
  const structure = (assumptions.structure ?? {}) as Record<string, unknown>;
  const cashflows = Array.isArray(results.cashflows) ? results.cashflows : [];
  const minimumDscr = typeof results.minimumDscr === "number"
    ? (Number.isFinite(results.minimumDscr) ? results.minimumDscr : null)
    : null;

  return {
    assumptions: {
      "Project CAPEX": minorOrNull(assumptions.projectCapexMinor) === null ? null : money(minorOrNull(assumptions.projectCapexMinor)!),
      "Annual revenue": minorOrNull(assumptions.annualRevenueMinor) === null ? null : money(minorOrNull(assumptions.annualRevenueMinor)!),
      "Annual operating cost": minorOrNull(assumptions.annualOperatingCostMinor) === null ? null : money(minorOrNull(assumptions.annualOperatingCostMinor)!),
      "Analysis years": typeof assumptions.analysisYears === "number" ? assumptions.analysisYears : 0,
      "Discount rate": typeof assumptions.discountRateFrac === "number" ? `${(assumptions.discountRateFrac * 100).toFixed(0)}%` : "-",
      Structure: typeof structure.type === "string" ? structure.type : "-",
    },
    results: {
      "Project NPV": minorOrNull(results.projectNpvMinor) === null ? null : money(minorOrNull(results.projectNpvMinor)!),
      "Minimum DSCR": minimumDscr === null ? null : minimumDscr.toFixed(2),
      Cashflows: cashflows.map((row) => {
        const cash = (row ?? {}) as Record<string, unknown>;
        const dscr = typeof cash.dscr === "number" && Number.isFinite(cash.dscr) ? cash.dscr : null;
        return {
          year: typeof cash.year === "number" ? cash.year : 0,
          project: minorOrNull(cash.projectMinor) === null ? null : money(minorOrNull(cash.projectMinor)!),
          equity: minorOrNull(cash.equityMinor) === null ? null : money(minorOrNull(cash.equityMinor)!),
          debtService: minorOrNull(cash.debtServiceMinor) === null ? null : money(minorOrNull(cash.debtServiceMinor)!),
          dscr: dscr === null ? null : dscr.toFixed(2),
        };
      }),
    },
  };
}

export function evaluateFinancingCase(input: FinanceCaseInput) {
  const structure = financingStructureSchema.parse(input.structure);
  const cashflows: Array<{ year: number; projectMinor: number; equityMinor: number; debtServiceMinor: number; dscr: number | null }> = [];
  const annualDebtService = structure.type === "loan"
    ? structure.annualInterestFrac === 0
      ? structure.principalMinor / structure.tenorYears
      : structure.principalMinor *
        (structure.annualInterestFrac * (1 + structure.annualInterestFrac) ** structure.tenorYears) /
        ((1 + structure.annualInterestFrac) ** structure.tenorYears - 1)
    : 0;
  let npvMinor = -input.projectCapexMinor;
  for (let year = 1; year <= input.analysisYears; year++) {
    const operatingCashflow = input.annualRevenueMinor - input.annualOperatingCostMinor;
    const debtService = structure.type === "loan" && year <= structure.tenorYears ? annualDebtService : 0;
    const servicePayment = "annualPaymentMinor" in structure && year <= structure.termYears
      ? structure.annualPaymentMinor
      : 0;
    const equityCashflow = operatingCashflow - debtService - servicePayment;
    npvMinor += operatingCashflow / (1 + input.discountRateFrac) ** year;
    cashflows.push({
      year,
      projectMinor: Math.round(operatingCashflow),
      equityMinor: Math.round(equityCashflow),
      debtServiceMinor: Math.round(debtService),
      dscr: debtService > 0 ? operatingCashflow / debtService : null,
    });
  }
  return {
    structure: structure.type,
    projectNpvMinor: Math.round(npvMinor),
    minimumDscr: Math.min(...cashflows.filter((row) => row.dscr !== null).map((row) => row.dscr as number), Number.POSITIVE_INFINITY),
    cashflows,
  };
}

export function evaluateRiskCases(
  base: FinanceCaseInput,
  cases: Array<{ id: string; revenueMultiplier: number; costMultiplier: number; capexMultiplier: number }>,
) {
  return cases.map((riskCase) => ({
    id: riskCase.id,
    ...evaluateFinancingCase({
      ...base,
      projectCapexMinor: Math.round(base.projectCapexMinor * riskCase.capexMultiplier),
      annualRevenueMinor: Math.round(base.annualRevenueMinor * riskCase.revenueMultiplier),
      annualOperatingCostMinor: Math.round(base.annualOperatingCostMinor * riskCase.costMultiplier),
    }),
  }));
}

export type LoanCoverageTone = "comfortable" | "tight" | "short";

export interface LoanCoverage {
  principalMinor: number;
  annualRepaymentMinor: number;
  /** Year-one savings less maintenance, over the yearly repayment. */
  minimumDscr: number;
  tone: LoanCoverageTone;
}

/** Lenders usually look for savings of at least 1.3 times the repayment. */
export const COMFORTABLE_DSCR = 1.3;

/**
 * Whether the savings repay a loan for part of the system, year by year.
 * Savings are held at their first-year level, so a rising electricity price
 * only makes the real cover better. Null when nothing is borrowed.
 */
export function loanCoverage(input: {
  capexMinor: number;
  debtFrac: number;
  annualInterestFrac: number;
  tenorYears: number;
  annualSavingsMinor: number;
  annualOperatingCostMinor: number;
}): LoanCoverage | null {
  const principalMinor = Math.round(input.capexMinor * input.debtFrac);
  if (!(principalMinor > 0) || !(input.tenorYears > 0)) return null;
  const result = evaluateFinancingCase({
    projectCapexMinor: input.capexMinor,
    annualRevenueMinor: input.annualSavingsMinor,
    annualOperatingCostMinor: input.annualOperatingCostMinor,
    analysisYears: input.tenorYears,
    discountRateFrac: 0,
    structure: {
      type: "loan",
      equityMinor: input.capexMinor - principalMinor,
      principalMinor,
      annualInterestFrac: input.annualInterestFrac,
      tenorYears: Math.round(input.tenorYears),
    },
  });
  const minimumDscr = result.minimumDscr;
  return {
    principalMinor,
    annualRepaymentMinor: result.cashflows[0]?.debtServiceMinor ?? 0,
    minimumDscr,
    tone: minimumDscr >= COMFORTABLE_DSCR ? "comfortable" : minimumDscr >= 1 ? "tight" : "short",
  };
}

/**
 * First-year tax saving from an investment allowance on the capital cost.
 *
 * NOT YET VERIFIED FOR CUSTOMER USE. The defaults assume a 100% first-year
 * deduction at a 30% corporate rate. The Second Schedule rate for machinery
 * has changed across recent Finance Acts (50% in the first year has applied
 * to most taxpayers, with 100% reserved for qualifying large investments),
 * and whether a solar plant qualifies depends on the taxpayer. Pass the rate
 * a tax adviser has confirmed for the customer, and do not show the default
 * figure in a proposal.
 */
export interface KenyaTaxShieldSummary {
  eligibleCapexMinor: number;
  deductionRateFrac: number;
  taxRateFrac: number;
  year1TaxSavingsMinor: number;
  effectiveNetCapexMinor: number;
}

export function computeKenyaTaxShield(
  capexMinor: number,
  deductionRateFrac = 1.0,
  taxRateFrac = 0.30,
): KenyaTaxShieldSummary {
  const eligibleCapexMinor = Math.max(0, capexMinor);
  const year1TaxSavingsMinor = Math.round(eligibleCapexMinor * deductionRateFrac * taxRateFrac);
  const effectiveNetCapexMinor = Math.max(0, eligibleCapexMinor - year1TaxSavingsMinor);
  return {
    eligibleCapexMinor,
    deductionRateFrac,
    taxRateFrac,
    year1TaxSavingsMinor,
    effectiveNetCapexMinor,
  };
}

