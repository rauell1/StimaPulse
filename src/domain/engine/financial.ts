import type {
  DispatchSummary,
  FinancialSummary,
  HourFlow,
  PreviewInputs,
} from "../schema";

/**
 * Financial KPIs from dispatch output. Definitions (tested in
 * financial.test.ts — the V1 correction: no mixing of daily, annual,
 * nominal, and discounted values):
 *
 * - Baseline cost: the same demand served entirely by grid (or generator
 *   during outages / off-grid), priced on the same tariff.
 * - Savings year y: (baseline − system) daily cost × 365, escalated by the
 *   tariff escalation rate, with the solar-attributable share degraded by
 *   the PV degradation rate (documented simplification: savings scale with
 *   solar output).
 * - NPV: −capex + Σ_y (savings_y − O&M − replacements_y) / (1+r)^y.
 * - IRR: rate where NPV = 0, found by bisection; null when no sign change.
 * - LCOE: discounted lifecycle system costs ÷ discounted PV energy.
 * - Simple payback: capex ÷ year-1 net savings; null when not positive.
 * - CO₂ avoided: energy shifted off grid/generator × supplied emission
 *   factors; null when the regional factor is not provided (never invented).
 */

export interface EmissionContext {
  gridKgCo2PerKwh: number | null;
}

function round(value: number): number {
  return Math.round(value);
}

export function computeBaselineCostDayMinor(
  inputs: PreviewInputs,
  hours: HourFlow[],
): number {
  let costMinor = 0;
  for (const h of hours) {
    const demandKwh = h.loadKw + h.evKw;
    const gridUp =
      inputs.grid.available && !inputs.grid.outageHours.includes(h.hour);
    if (gridUp) {
      costMinor += demandKwh * h.priceMinorPerKwh;
    } else if (inputs.generator) {
      costMinor +=
        demandKwh *
        inputs.generator.litersPerKwh *
        inputs.generator.fuelCostPerLMinor;
    }
    // No grid and no generator: baseline simply cannot serve this demand;
    // it contributes no cost (and the system's value shows as resilience,
    // not money).
  }
  return round(costMinor);
}

export function computeSystemCostDayMinor(
  inputs: PreviewInputs,
  hours: HourFlow[],
): number {
  let costMinor = 0;
  for (const h of hours) {
    costMinor += h.gridImportKw * h.priceMinorPerKwh;
    if (inputs.generator) {
      costMinor +=
        h.generatorKw *
        inputs.generator.litersPerKwh *
        inputs.generator.fuelCostPerLMinor;
    }
    if (inputs.tariff.exportPricePerKwhMinor !== null) {
      costMinor -= h.gridExportKw * inputs.tariff.exportPricePerKwhMinor;
    }
  }
  return round(costMinor);
}

export function npvMinor(
  cashflowsByYear: number[], // index 0 = year 0 (capex, negative)
  discountRateFrac: number,
): number {
  return round(
    cashflowsByYear.reduce(
      (acc, cf, year) => acc + cf / (1 + discountRateFrac) ** year,
      0,
    ),
  );
}

export function irrFrac(cashflowsByYear: number[]): number | null {
  const npvAt = (r: number) =>
    cashflowsByYear.reduce((acc, cf, y) => acc + cf / (1 + r) ** y, 0);
  let lo = -0.99;
  let hi = 10;
  let fLo = npvAt(lo);
  const fHi = npvAt(hi);
  if (fLo * fHi > 0) return null;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    const fMid = npvAt(mid);
    if (Math.abs(fMid) < 1e-9 || hi - lo < 1e-7) return mid;
    if (fLo * fMid <= 0) {
      hi = mid;
    } else {
      lo = mid;
      fLo = fMid;
    }
  }
  return (lo + hi) / 2;
}

export function computeFinancialSummary(
  inputs: PreviewInputs,
  hours: HourFlow[],
  dispatch: DispatchSummary,
  emissions: EmissionContext,
): FinancialSummary {
  const fin = inputs.financial;
  const baselineDay = computeBaselineCostDayMinor(inputs, hours);
  const systemDay = computeSystemCostDayMinor(inputs, hours);
  const savingsDay = baselineDay - systemDay;

  const cashflows: number[] = [-fin.capexMinor];
  let year1Savings = 0;
  for (let y = 1; y <= fin.analysisYears; y++) {
    const escalation = (1 + fin.tariffEscalationFracPerYear) ** (y - 1);
    const degradation = (1 - inputs.pv.degradationFracPerYear) ** (y - 1);
    const savingsYear = savingsDay * 365 * escalation * degradation;
    if (y === 1) year1Savings = savingsYear;
    const replacement = fin.replacements
      .filter((r) => r.year === y)
      .reduce((a, r) => a + r.costMinor, 0);
    cashflows.push(savingsYear - fin.omPerYearMinor - replacement);
  }

  // LCOE over discounted PV production.
  let discountedCosts = fin.capexMinor;
  let discountedPvKwh = 0;
  for (let y = 1; y <= fin.analysisYears; y++) {
    const disc = (1 + fin.discountRateFrac) ** y;
    const replacement = fin.replacements
      .filter((r) => r.year === y)
      .reduce((a, r) => a + r.costMinor, 0);
    discountedCosts += (fin.omPerYearMinor + replacement) / disc;
    discountedPvKwh +=
      (dispatch.solarKwhDay *
        365 *
        (1 - inputs.pv.degradationFracPerYear) ** (y - 1)) /
      disc;
  }

  const netYear1 = year1Savings - fin.omPerYearMinor;

  const displacedGridKwhDay = Math.max(
    0,
    dispatch.solarKwhDay - dispatch.gridExportKwhDay - dispatch.curtailedKwhDay,
  );
  const co2AvoidedKgYear =
    emissions.gridKgCo2PerKwh === null
      ? null
      : displacedGridKwhDay * 365 * emissions.gridKgCo2PerKwh;

  return {
    currency: fin.currency,
    baselineCostDayMinor: baselineDay,
    systemCostDayMinor: systemDay,
    savingsDayMinor: round(savingsDay),
    savingsYear1Minor: round(year1Savings),
    npvMinor: npvMinor(cashflows, fin.discountRateFrac),
    irrFrac: fin.capexMinor > 0 ? irrFrac(cashflows) : null,
    lcoeMinorPerKwh:
      discountedPvKwh > 0 ? discountedCosts / discountedPvKwh : null,
    simplePaybackYears:
      netYear1 > 0 && fin.capexMinor > 0 ? fin.capexMinor / netYear1 : null,
    co2AvoidedKgYear,
  };
}
