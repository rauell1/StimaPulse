/**
 * What the assistant is told about a design that has been calculated in the
 * browser but not saved as a run. Every number comes from the StimaPulse
 * engine; the assistant only explains them.
 *
 * The money and design fields are optional so an older caller that only knows
 * the energy totals still validates.
 */
export interface PreviewAssistantContext {
  authority: "preview";
  solarKwh: number;
  demandKwh: number;
  gridImportKwh: number;
  batteryThroughputKwh: number;
  renewablePct: number | null;
  selfConsumptionPct: number | null;
  curtailedKwh: number;
  unservedKwh: number;
  pvKwp: number;
  batteryKwh: number;
  inverterKw: number;
  warnings: string[];
  /** ISO 4217 code for every money field below, in whole currency units. */
  currency?: string;
  capexMajor?: number;
  savingsYear1Major?: number;
  simplePaybackYears?: number | null;
  npvMajor?: number;
  irrPct?: number | null;
  lcoePerKwhMajor?: number | null;
  architecture?: "grid-tied" | "hybrid" | "off-grid";
  designGrade?: string;
  designScore?: number;
  dailyLoadKwh?: number;
  peakLoadKw?: number;
  panelCount?: number;
}

/** A one-line description of the design, for the "what am I answering from" label. */
export function previewHeadline(preview: PreviewAssistantContext): string {
  const parts = [`${preview.pvKwp.toFixed(1)} kWp solar`];
  parts.push(preview.batteryKwh > 0 ? `${preview.batteryKwh.toFixed(1)} kWh battery` : "no battery");
  parts.push(`${preview.inverterKw.toFixed(1)} kW inverter`);
  return parts.join(", ");
}
