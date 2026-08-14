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
