import { projectCashflows } from "../project-cashflows";
import type {
  DispatchSummary,
  FinancialSummary,
  HourFlow,
  PreviewInputs,
} from "../schema";

/**
 * Financial KPIs from dispatch output. Definitions (tested in
 * financial.test.ts - the V1 correction: no mixing of daily, annual,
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
 * - Simple payback: first interpolated cumulative cash-flow crossing; null if absent.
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
  // The representative day is the settlement period for the preview.
  // Import/export energy is bucketed per price band so net-metering offsets
  // exports against imports within the same window; feed-in credits each
  // exported kWh at the export price independently of imports.
  const buckets = new Map<number, { importKwh: number; exportKwh: number }>();
  let generatorCostMinor = 0;
  for (const h of hours) {
    const bucket = buckets.get(h.priceMinorPerKwh) ?? { importKwh: 0, exportKwh: 0 };
    bucket.importKwh += h.gridImportKw;
    bucket.exportKwh += h.gridExportKw;
    buckets.set(h.priceMinorPerKwh, bucket);
    if (inputs.generator) {
      generatorCostMinor +=
        h.generatorKw *
        inputs.generator.litersPerKwh *
        inputs.generator.fuelCostPerLMinor;
    }
  }
  const exportPrice = inputs.tariff.exportPricePerKwhMinor;
  let energyCostMinor = 0;
  for (const [price, bucket] of buckets) {
    if (inputs.tariff.netting === "net-metering") {
      const netKwh = bucket.importKwh - bucket.exportKwh;
      if (netKwh > 0) {
        energyCostMinor += netKwh * price;
      } else if (exportPrice !== null) {
        energyCostMinor += netKwh * exportPrice; // negative: surplus credit
      }
    } else {
      energyCostMinor += bucket.importKwh * price;
      if (exportPrice !== null) {
        energyCostMinor -= bucket.exportKwh * exportPrice;
      }
    }
  }
  return round(energyCostMinor + generatorCostMinor);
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

export function mirrFrac(
  cashflowsByYear: number[],
  financeRateFrac: number,
  reinvestRateFrac: number,
): number | null {
  const years = cashflowsByYear.length - 1;
  if (years < 1) return null;
  let negativePresentValue = 0;
  let positiveFutureValue = 0;
  for (let year = 0; year <= years; year += 1) {
    const cashflow = cashflowsByYear[year];
    if (cashflow < 0) {
      negativePresentValue += cashflow / (1 + financeRateFrac) ** year;
    } else {
      positiveFutureValue += cashflow * (1 + reinvestRateFrac) ** (years - year);
    }
  }
  if (negativePresentValue >= 0 || positiveFutureValue <= 0) return null;
  return (positiveFutureValue / -negativePresentValue) ** (1 / years) - 1;
}

function paybackYears(cashflows: number[], discountRateFrac = 0): number | null {
  let cumulative = cashflows[0] ?? 0;
  for (let year = 1; year < cashflows.length; year += 1) {
    const current = cashflows[year] / (1 + discountRateFrac) ** year;
    if (cumulative + current >= 0 && current > 0) {
      return year - 1 + -cumulative / current;
    }
    cumulative += current;
  }
  return null;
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

  const ledger = projectCashflows(savingsDay, fin, inputs.pv.degradationFracPerYear);
  const cashflows = ledger.map(row => row.netMinor);
  const year1Savings = ledger[1]?.grossSavingMinor ?? 0;

  // LCOE over discounted PV production.
  let discountedCosts = fin.capexMinor;
  let discountedPvKwh = 0;
  for (let y = 1; y <= fin.analysisYears; y++) {
    const disc = (1 + fin.discountRateFrac) ** y;
    const replacement = fin.replacements
      .filter((r) => r.year === y)
      .reduce((a, r) => a + r.costMinor, 0);
    const om =
      fin.omPerYearMinor * (1 + fin.omEscalationFracPerYear) ** (y - 1);
    discountedCosts += (om + replacement) / disc;
    discountedPvKwh +=
      (dispatch.solarKwhDay *
        365 *
        (1 - inputs.pv.degradationFracPerYear) ** (y - 1)) /
      disc;
  }

  // Calculate generator baseline energy and diesel fuel displaced.
  let baselineGeneratorKwhDay = 0;
  if (inputs.generator) {
    for (const h of hours) {
      const demandKwh = h.loadKw + h.evKw;
      const gridUp = inputs.grid.available && !inputs.grid.outageHours.includes(h.hour);
      if (!gridUp) {
        baselineGeneratorKwhDay += demandKwh;
      }
    }
  }
  const generatorKwhSavedDay = Math.max(0, baselineGeneratorKwhDay - dispatch.generatorKwhDay);
  const dieselDisplacedLitersYear = inputs.generator && generatorKwhSavedDay > 0
    ? round(generatorKwhSavedDay * inputs.generator.litersPerKwh * 365)
    : null;

  const generatorCo2Factor = inputs.generator?.co2KgPerL ?? 2.68;
  const dieselCo2AvoidedKgYear = dieselDisplacedLitersYear
    ? dieselDisplacedLitersYear * generatorCo2Factor
    : 0;


  const displacedGridKwhDay = Math.max(
    0,
    dispatch.solarKwhDay - dispatch.gridExportKwhDay - dispatch.curtailedKwhDay,
  );
  const gridCo2AvoidedKgYear =
    emissions.gridKgCo2PerKwh === null
      ? null
      : displacedGridKwhDay * 365 * emissions.gridKgCo2PerKwh;

  const co2AvoidedKgYear =
    gridCo2AvoidedKgYear === null && dieselCo2AvoidedKgYear === 0
      ? null
      : round((gridCo2AvoidedKgYear ?? 0) + dieselCo2AvoidedKgYear);

  return {
    currency: fin.currency,
    baselineCostDayMinor: baselineDay,
    systemCostDayMinor: systemDay,
    savingsDayMinor: round(savingsDay),
    savingsYear1Minor: round(year1Savings),
    npvMinor: npvMinor(cashflows, fin.discountRateFrac),
    irrFrac: fin.capexMinor > 0 ? irrFrac(cashflows) : null,
    mirrFrac:
      fin.capexMinor > 0
        ? mirrFrac(cashflows, fin.discountRateFrac, fin.discountRateFrac)
        : null,
    lcoeMinorPerKwh:
      discountedPvKwh > 0 ? discountedCosts / discountedPvKwh : null,
    simplePaybackYears:
      fin.capexMinor > 0 ? paybackYears(cashflows) : null,
    discountedPaybackYears:
      fin.capexMinor > 0 ? paybackYears(cashflows, fin.discountRateFrac) : null,
    lifetimeSavingsMinor: round(cashflows.slice(1).reduce((sum, value) => sum + value, 0)),
    co2AvoidedKgYear,
    dieselDisplacedLitersYear,
  };
}

/**
 * EPRA (Energy and Petroleum Regulatory Authority) Kenya monthly surcharge scenarios.
 * Fuel energy cost (FEC) and foreign exchange fluctuation adjustment (FERFA)
 * vary monthly in Kenya gazettes, shifting effective electricity savings.
 */
export type EpraSurchargeScenario = "conservative" | "baseline" | "elevated";

export interface EpraSensitivityCase {
  scenario: EpraSurchargeScenario;
  label: string;
  surchargeMultiplier: number;
  savingsYear1Minor: number;
  simplePaybackYears: number | null;
  tenYearSavingsMinor: number;
}

export function computeEpraSurchargeSensitivity(
  baseSavingsYear1Minor: number,
  capexMinor: number,
  analysisYears = 10,
): EpraSensitivityCase[] {
  const scenarios: Array<{ scenario: EpraSurchargeScenario; label: string; mult: number }> = [
    { scenario: "conservative", label: "Low Surcharges (-10% FEC/FERFA)", mult: 0.90 },
    { scenario: "baseline", label: "Current EPRA Gazetted Surcharges", mult: 1.0 },
    { scenario: "elevated", label: "High Surcharges (+15% Fuel & Forex Escalation)", mult: 1.15 },
  ];

  return scenarios.map(({ scenario, label, mult }) => {
    const savingsYear1Minor = Math.round(baseSavingsYear1Minor * mult);
    const simplePaybackYears =
      savingsYear1Minor > 0 ? Math.round((capexMinor / savingsYear1Minor) * 10) / 10 : null;
    let tenYearSavingsMinor = 0;
    for (let y = 1; y <= analysisYears; y++) {
      tenYearSavingsMinor += Math.round(savingsYear1Minor * (1 + 0.05) ** (y - 1));
    }
    return {
      scenario,
      label,
      surchargeMultiplier: mult,
      savingsYear1Minor,
      simplePaybackYears,
      tenYearSavingsMinor,
    };
  });
}


