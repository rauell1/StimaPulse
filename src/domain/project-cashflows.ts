import type { PreviewInputs } from "./schema";
export interface CashflowYear {
  year: number;
  grossSavingMinor: number;
  operatingCostMinor: number;
  replacementMinor: number;
  netMinor: number;
  cumulativeMinor: number;
  discountedMinor: number;
}
/** Yearly ledger from the average day of the priced year (the financial engine's basis). */
export function projectCashflows(
  savingsDayMinor: number,
  fin: PreviewInputs["financial"],
  degradation: number,
): CashflowYear[] {
  let cumulative = -fin.capexMinor;
  const rows: CashflowYear[] = [
    {
      year: 0,
      grossSavingMinor: 0,
      operatingCostMinor: 0,
      replacementMinor: 0,
      netMinor: -fin.capexMinor,
      cumulativeMinor: cumulative,
      discountedMinor: -fin.capexMinor,
    },
  ];
  for (let year = 1; year <= fin.analysisYears; year++) {
    const grossSavingMinor =
      savingsDayMinor *
      365 *
      (1 + fin.tariffEscalationFracPerYear) ** (year - 1) *
      (1 - degradation) ** (year - 1);
    const operatingCostMinor =
      fin.omPerYearMinor * (1 + fin.omEscalationFracPerYear) ** (year - 1);
    const replacementMinor = fin.replacements
      .filter((r) => r.year === year)
      .reduce((sum, r) => sum + r.costMinor, 0);
    const netMinor = grossSavingMinor - operatingCostMinor - replacementMinor;
    cumulative += netMinor;
    rows.push({
      year,
      grossSavingMinor,
      operatingCostMinor,
      replacementMinor,
      netMinor,
      cumulativeMinor: cumulative,
      discountedMinor: netMinor / (1 + fin.discountRateFrac) ** year,
    });
  }
  return rows;
}
export function chartScale(values: number[], height: number) {
  const min = Math.min(0, ...values),
    max = Math.max(0, ...values),
    span = Math.max(1, max - min);
  return {
    min,
    max,
    y: (value: number) => height - ((value - min) / span) * height,
  };
}
