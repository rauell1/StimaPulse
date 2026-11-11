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
 * - Periods: the year is priced as a set of periodic days, normally one per
 *   calendar month weighted by its day count (`FinancialPeriod`). Daily
 *   figures in the summary are the average day of that year.
 * - Baseline cost: the same demand served entirely by grid (or generator
 *   during outages / off-grid), priced on the same tariff, plus the demand
 *   charge on the month's peak import without the system.
 * - System cost: settled imports less export credits, generator fuel, plus
 *   the demand charge on the system's peak import.
 * - Savings year y: (baseline − system) average daily cost × 365, escalated
 *   by the tariff escalation rate and degraded by the PV degradation rate
 *   (documented simplification: savings scale with solar output).
 * - NPV: −capex + Σ_y (savings_y − O&M − replacements_y) / (1+r)^y.
 * - IRR: rate where NPV = 0, found by bisection; null when no sign change.
 * - LCOE: discounted lifecycle system costs ÷ discounted useful PV energy
 *   (generation less curtailment, and less exports that earn no credit).
 * - Simple payback: first interpolated cumulative cash-flow crossing; null if absent.
 * - CO₂ avoided: energy shifted off grid/generator × supplied emission
 *   factors; null when the regional factor is not provided (never invented).
 */

export interface EmissionContext {
  gridKgCo2PerKwh: number | null;
}

/** One periodic day standing for `days` days of the year. */
export interface FinancialPeriod {
  days: number;
  hours: HourFlow[];
  dispatch: DispatchSummary;
}

/** Average days per month, for converting a monthly demand charge to a day. */
const DAYS_PER_MONTH = 365 / 12;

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

/** Peak import the site would draw with no solar and no battery. */
function baselinePeakImportKw(inputs: PreviewInputs, hours: HourFlow[]): number {
  let peak = 0;
  for (const h of hours) {
    const gridUp = inputs.grid.available && !inputs.grid.outageHours.includes(h.hour);
    if (!gridUp) continue;
    const demand = h.loadKw + h.evKw;
    peak = Math.max(peak, Math.min(demand, inputs.grid.importLimitKw ?? demand));
  }
  return peak;
}

/** Solar energy that does useful work: used on site or exported for a credit. */
function usefulSolarKwh(inputs: PreviewInputs, dispatch: DispatchSummary): number {
  const uncreditedExport = inputs.tariff.exportPricePerKwhMinor === null ? dispatch.gridExportKwhDay : 0;
  return Math.max(0, dispatch.solarKwhDay - dispatch.curtailedKwhDay - uncreditedExport);
}

export function computeFinancialSummary(
  inputs: PreviewInputs,
  periods: FinancialPeriod | FinancialPeriod[],
  emissions: EmissionContext,
): FinancialSummary {
  const fin = inputs.financial;
  const list = Array.isArray(periods) ? periods : [periods];
  const totalDays = list.reduce((sum, period) => sum + period.days, 0);
  if (!(totalDays > 0)) throw new Error("Financial periods must cover at least one day.");
  const demandRate = inputs.tariff.demandChargePerKwMinor ?? 0;

  // Average-day figures across the periods, weighted by their day counts.
  let baselineSum = 0;
  let systemSum = 0;
  let usefulSolarSum = 0;
  let generatorSavedSum = 0;
  let displacedGridSum = 0;
  for (const period of list) {
    // A monthly demand charge spread over the month's days.
    const demandPerDay = demandRate / DAYS_PER_MONTH;
    const baselineDemand = baselinePeakImportKw(inputs, period.hours) * demandPerDay;
    const systemDemand = period.dispatch.peakImportKw * demandPerDay;
    baselineSum += period.days * (computeBaselineCostDayMinor(inputs, period.hours) + baselineDemand);
    systemSum += period.days * (computeSystemCostDayMinor(inputs, period.hours) + systemDemand);
    usefulSolarSum += period.days * usefulSolarKwh(inputs, period.dispatch);

    if (inputs.generator) {
      let baselineGeneratorKwhDay = 0;
      for (const h of period.hours) {
        const gridUp = inputs.grid.available && !inputs.grid.outageHours.includes(h.hour);
        if (!gridUp) baselineGeneratorKwhDay += h.loadKw + h.evKw;
      }
      generatorSavedSum += period.days * Math.max(0, baselineGeneratorKwhDay - period.dispatch.generatorKwhDay);
    }
    // Grid energy displaced: the baseline's grid purchases less the system's.
    // Solar used during outages displaces the generator instead, which is
    // already counted through the fuel saved, so it is not counted twice.
    let baselineGridKwh = 0;
    for (const h of period.hours) {
      const gridUp = inputs.grid.available && !inputs.grid.outageHours.includes(h.hour);
      if (gridUp) baselineGridKwh += h.loadKw + h.evKw;
    }
    displacedGridSum += period.days * Math.max(0, baselineGridKwh - period.dispatch.gridImportKwhDay);
  }
  const baselineDay = round(baselineSum / totalDays);
  const systemDay = round(systemSum / totalDays);
  const savingsDay = baselineSum / totalDays - systemSum / totalDays;
  const usefulSolarKwhDay = usefulSolarSum / totalDays;

  const ledger = projectCashflows(savingsDay, fin, inputs.pv.degradationFracPerYear);
  const cashflows = ledger.map(row => row.netMinor);
  const year1Savings = ledger[1]?.grossSavingMinor ?? 0;

  // LCOE over discounted useful PV energy.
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
      (usefulSolarKwhDay *
        365 *
        (1 - inputs.pv.degradationFracPerYear) ** (y - 1)) /
      disc;
  }

  const generatorKwhSavedDay = generatorSavedSum / totalDays;
  const dieselDisplacedLitersYear = inputs.generator && generatorKwhSavedDay > 0
    ? round(generatorKwhSavedDay * inputs.generator.litersPerKwh * 365)
    : null;

  const generatorCo2Factor = inputs.generator?.co2KgPerL ?? 2.68;
  const dieselCo2AvoidedKgYear = dieselDisplacedLitersYear
    ? dieselDisplacedLitersYear * generatorCo2Factor
    : 0;

  const gridCo2AvoidedKgYear =
    emissions.gridKgCo2PerKwh === null
      ? null
      : (displacedGridSum / totalDays) * 365 * emissions.gridKgCo2PerKwh;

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
