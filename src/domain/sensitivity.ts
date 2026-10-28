import { runPreview } from "./engine";
import type { FinancialSummary, PreviewInputs } from "./schema";
import type { BuildableSystem } from "./sizing";

/**
 * One-at-a-time sensitivity of the project economics, re-running the same
 * deterministic preview engine for each perturbed input. Cost shares for PV
 * and storage come from the sized bill of materials, so a "battery cost"
 * change moves exactly the battery lines (and the scheduled replacement),
 * not the whole investment.
 */

export type SensitivityParameterId = "discount-rate" | "battery-cost" | "pv-cost" | "solar-resource" | "electricity-tariff" | "diesel-price";
export type SensitivityMetric = "npv" | "lcoe" | "payback";

export interface SensitivityCase {
  label: string;
  /** Signed step: a fraction for relative changes, percentage points for the discount rate. */
  step: number;
  npvMinor: number;
  lcoeMinorPerKwh: number | null;
  irrFrac: number | null;
  simplePaybackYears: number | null;
}

export interface SensitivityRow {
  id: SensitivityParameterId;
  label: string;
  cases: SensitivityCase[];
}

export interface SensitivityResult {
  base: SensitivityCase;
  rows: SensitivityRow[];
}

interface Parameter {
  id: SensitivityParameterId;
  label: string;
  steps: number[];
  unit: "fraction" | "pp";
  applies: (inputs: PreviewInputs) => boolean;
  apply: (inputs: PreviewInputs, step: number, shares: CostShares) => void;
}

interface CostShares { pvFrac: number; batteryFrac: number }

const scaleCapex = (inputs: PreviewInputs, shareFrac: number, step: number) => {
  inputs.financial.capexMinor = Math.max(0, Math.round(inputs.financial.capexMinor * (1 + shareFrac * step)));
};

export const SENSITIVITY_PARAMETERS: readonly Parameter[] = [
  {
    id: "discount-rate", label: "Discount rate", steps: [-0.03, -0.015, 0.015, 0.03], unit: "pp",
    applies: () => true,
    apply: (inputs, step) => { inputs.financial.discountRateFrac = clamp(inputs.financial.discountRateFrac + step, 0, 0.5); },
  },
  {
    id: "battery-cost", label: "Battery cost", steps: [-0.25, -0.12, 0.12, 0.25], unit: "fraction",
    applies: inputs => inputs.battery.usableKwh > 0,
    apply: (inputs, step, shares) => {
      scaleCapex(inputs, shares.batteryFrac, step);
      inputs.financial.replacements = inputs.financial.replacements.map(item => ({ ...item, costMinor: Math.round(item.costMinor * (1 + step)) }));
    },
  },
  {
    id: "pv-cost", label: "PV cost", steps: [-0.2, -0.1, 0.1, 0.2], unit: "fraction",
    applies: () => true,
    apply: (inputs, step, shares) => scaleCapex(inputs, shares.pvFrac, step),
  },
  {
    id: "solar-resource", label: "Solar resource", steps: [-0.1, -0.05, 0.05, 0.1], unit: "fraction",
    applies: () => true,
    apply: (inputs, step) => {
      const scale = (value: number) => clamp(value * (1 + step), 0, 14);
      inputs.solarResource.peakSunHours = scale(inputs.solarResource.peakSunHours);
      if (inputs.solarResource.monthlyPeakSunHours) inputs.solarResource.monthlyPeakSunHours = inputs.solarResource.monthlyPeakSunHours.map(scale);
      // A measured study fixes its own irradiance; the scaled monthly values must drive this case.
      inputs.solarResource.study = undefined;
    },
  },
  {
    id: "electricity-tariff", label: "Electricity tariff", steps: [-0.2, -0.1, 0.1, 0.2], unit: "fraction",
    applies: inputs => inputs.grid.available,
    apply: (inputs, step) => {
      inputs.tariff.windows = inputs.tariff.windows.map(window => ({ ...window, pricePerKwhMinor: Math.round(window.pricePerKwhMinor * (1 + step)) }));
    },
  },
  {
    id: "diesel-price", label: "Diesel price", steps: [-0.3, -0.15, 0.15, 0.3], unit: "fraction",
    applies: inputs => Boolean(inputs.generator),
    apply: (inputs, step) => {
      if (inputs.generator) inputs.generator.fuelCostPerLMinor = Math.round(inputs.generator.fuelCostPerLMinor * (1 + step));
    },
  },
];

/** Share of the bill of materials attributable to the PV array and to storage. */
export function costShares(sizing: BuildableSystem): CostShares {
  const subtotal = sizing.bom.subtotal;
  if (!(subtotal > 0)) return { pvFrac: 0, batteryFrac: 0 };
  let pv = 0, battery = 0;
  for (const item of sizing.bom.lineItems) {
    const id = item.itemId.toLowerCase();
    if (item.itemId === sizing.pv.panel.id || id === "mounting" || id === "mc4" || id.startsWith("pv-")) pv += item.total;
    else if ((sizing.battery.product && item.itemId === sizing.battery.product.id) || id.startsWith("battery") || /battery/i.test(item.description)) battery += item.total;
  }
  return { pvFrac: Math.min(1, pv / subtotal), batteryFrac: Math.min(1, battery / subtotal) };
}

function summarize(label: string, step: number, financial: FinancialSummary): SensitivityCase {
  return { label, step, npvMinor: financial.npvMinor, lcoeMinorPerKwh: financial.lcoeMinorPerKwh, irrFrac: financial.irrFrac, simplePaybackYears: financial.simplePaybackYears };
}

export function stepLabel(step: number, unit: "fraction" | "pp"): string {
  const value = unit === "pp" ? `${(step * 100).toFixed(1)} pp` : `${(step * 100).toFixed(0)}%`;
  return step > 0 ? `+${value}` : value;
}

/**
 * Prices one perturbed case. `solarScale` is the solar-resource multiplier
 * (1 for every other parameter), for callers whose solar output is a fixed
 * hourly profile rather than the monthly sunshine in the inputs.
 */
export type SensitivityEvaluator = (inputs: PreviewInputs, solarScale: number) => FinancialSummary;

const previewEvaluator: SensitivityEvaluator = inputs => runPreview(inputs).financial;

export function runSensitivity(inputs: PreviewInputs, sizing: BuildableSystem, baseFinancial: FinancialSummary, evaluate: SensitivityEvaluator = previewEvaluator): SensitivityResult {
  const shares = costShares(sizing);
  const rows: SensitivityRow[] = [];
  for (const parameter of SENSITIVITY_PARAMETERS) {
    if (!parameter.applies(inputs)) continue;
    const cases = parameter.steps.map(step => {
      const perturbed = structuredClone(inputs);
      parameter.apply(perturbed, step, shares);
      return summarize(stepLabel(step, parameter.unit), step, evaluate(perturbed, parameter.id === "solar-resource" ? 1 + step : 1));
    });
    rows.push({ id: parameter.id, label: parameter.label, cases });
  }
  return { base: summarize("Base case", 0, baseFinancial), rows };
}

export function metricValue(item: SensitivityCase, metric: SensitivityMetric): number | null {
  return metric === "npv" ? item.npvMinor : metric === "lcoe" ? item.lcoeMinorPerKwh : item.simplePaybackYears;
}

export interface TornadoBar { id: SensitivityParameterId; label: string; low: number; high: number; lowLabel: string; highLabel: string; range: number; impactFrac: number | null }

/**
 * Bars for one metric, widest first. A case whose metric is undefined (for
 * example no payback within the period) is left out of that bar.
 */
export function tornadoBars(result: SensitivityResult, metric: SensitivityMetric): TornadoBar[] {
  const base = metricValue(result.base, metric);
  const bars: TornadoBar[] = [];
  for (const row of result.rows) {
    const values = row.cases.flatMap(item => { const value = metricValue(item, metric); return value === null ? [] : [{ value, label: item.label }]; });
    if (base !== null) values.push({ value: base, label: "base" });
    if (values.length === 0) continue;
    const low = values.reduce((a, b) => (b.value < a.value ? b : a));
    const high = values.reduce((a, b) => (b.value > a.value ? b : a));
    const range = high.value - low.value;
    bars.push({ id: row.id, label: row.label, low: low.value, high: high.value, lowLabel: low.label, highLabel: high.label, range, impactFrac: base !== null && base !== 0 ? range / Math.abs(base) : null });
  }
  return bars.sort((a, b) => b.range - a.range);
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
