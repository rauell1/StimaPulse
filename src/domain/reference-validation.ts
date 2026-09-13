import { csvNumber, readCsv } from "./delimited-text";
import type { AnnualSimulationResult } from "./annual-schema";
export const REFERENCE_METRICS = ["solarKwh", "loadKwh", "gridImportKwh", "gridExportKwh"] as const;
export type ReferenceMonth = { month: number } & Record<typeof REFERENCE_METRICS[number], number>;
export function parseReferenceMonths(csv: string): ReferenceMonth[] {
  const rows = readCsv(csv); const header = rows[0] ?? [];
  const keys = ["month", ...REFERENCE_METRICS];
  if (new Set(header).size !== header.length || keys.some(k => !header.includes(k))) throw new Error(`Required columns: ${keys.join(",")}`);
  const result = rows.slice(1).map(row => {
    const values = Object.fromEntries(keys.map(k => [k, csvNumber(row[header.indexOf(k)], k)])) as ReferenceMonth;
    if (!Number.isInteger(values.month) || values.month < 1 || values.month > 12 || REFERENCE_METRICS.some(k => values[k] < 0)) throw new Error("Months must be 1-12 and energy non-negative.");
    return values;
  });
  if (result.length !== 12 || new Set(result.map(r => r.month)).size !== 12) throw new Error("Provide exactly one row for each of the 12 months.");
  return result.sort((a,b) => a.month - b.month);
}
export function compareReference(actual: AnnualSimulationResult["months"], reference: ReferenceMonth[]) {
  return reference.flatMap(ref => REFERENCE_METRICS.map(metric => {
    const value = actual.find(m => m.month === ref.month)?.[metric];
    if (value === undefined || !Number.isFinite(value)) throw new Error("Simulation month is missing.");
    return { month: ref.month, metric, reference: ref[metric], actual: value, deltaKwh: value - ref[metric], deltaPercent: ref[metric] === 0 ? null : 100 * (value - ref[metric]) / ref[metric] };
  }));
}
export interface EngineeringAssumptions {
  nominalKwh: number; usableKwh: number; minSocPercent: number; maxSocPercent: number;
  voltage: number; ampHours: number; chargeKw: number; dischargeKw: number;
  productionYear: number; financialYears: number; carbonYears: number;
  pvDegradationPercent: number; financialDegradationPercent: number; carbonDegradationPercent: number;
  exportAllowed: boolean; exportKwh: number; exportRate: number; exportEvidence: string;
}
export function auditEngineeringAssumptions(a: EngineeringAssumptions): string[] {
  if (Object.values(a).some(v => typeof v === "number" && (!Number.isFinite(v) || v < 0))) throw new Error("Inputs must be finite and non-negative.");
  if (a.maxSocPercent > 100 || a.minSocPercent >= a.maxSocPercent) throw new Error("SOC range must increase within 0-100%.");
  if ([a.pvDegradationPercent,a.financialDegradationPercent,a.carbonDegradationPercent].some(v=>v>100)) throw new Error("Degradation must be within 0-100%.");
  const warnings: string[] = [];
  const nominal = a.voltage * a.ampHours / 1000;
  if (Math.abs(nominal - a.nominalKwh) > Math.max(0.1, a.nominalKwh * 0.02)) warnings.push("Voltage x Ah does not reconcile with nominal kWh; verify manufacturer definitions.");
  const usable = a.nominalKwh * (a.maxSocPercent - a.minSocPercent) / 100;
  if (Math.abs(usable - a.usableKwh) > Math.max(0.1, usable * 0.02)) warnings.push("Usable kWh does not reconcile with nominal capacity and SOC range.");
  if (a.usableKwh > 0 && (!a.chargeKw || !a.dischargeKw)) warnings.push("Battery charge and discharge power limits are required.");
  if (a.productionYear !== 1) warnings.push("Production is not year one: align the financial baseline and avoid counting degradation twice.");
  if (a.financialYears !== a.carbonYears) warnings.push("Financial and carbon analysis lifetimes differ.");
  if (a.pvDegradationPercent !== a.financialDegradationPercent || a.pvDegradationPercent !== a.carbonDegradationPercent) warnings.push("Production, finance and carbon degradation assumptions differ.");
  if (!a.exportAllowed && a.exportKwh > 0) warnings.push("Reference exports energy although the project prohibits export.");
  if (a.exportRate > 0 && (!a.exportAllowed || !a.exportEvidence.trim())) warnings.push("Export revenue needs project permission and a documented tariff source.");
  return warnings;
}
