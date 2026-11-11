import type { PreviewAssistantContext } from "@/features/assistant/preview-context";
import type { StudioRun } from "./simulation";

const round = (value: number, digits = 0) => Math.round(value * 10 ** digits) / 10 ** digits;
const pct = (frac: number | null | undefined) =>
  frac === null || frac === undefined ? null : Math.min(100, Math.max(0, round(frac * 100, 1)));

/**
 * Describes a calculated Studio design to the assistant. Energy totals come
 * from the 8,760-hour year, money from the same financial summary the live
 * result shows, so the assistant and the screen can never disagree.
 */
export function studioAssistantPreview(run: StudioRun): PreviewAssistantContext {
  const year = run.annual.annual;
  const money = run.preview.financial;
  const { sizing } = run;
  const load = run.inputs.loadKwByHour;
  return {
    authority: "preview",
    solarKwh: Math.max(0, round(year.solarKwh)),
    demandKwh: Math.max(0, round(year.loadKwh + year.evKwh)),
    gridImportKwh: Math.max(0, round(year.gridImportKwh)),
    batteryThroughputKwh: Math.max(0, round(year.batteryThroughputKwh)),
    renewablePct: pct(year.renewableFrac),
    selfConsumptionPct: pct(year.selfConsumptionFrac),
    curtailedKwh: Math.max(0, round(year.curtailedKwh)),
    unservedKwh: Math.max(0, round(year.unservedKwh, 1)),
    pvKwp: round(sizing.pv.actualKwp, 2),
    batteryKwh: sizing.battery.product ? round(sizing.battery.nameplateKwh, 2) : 0,
    inverterKw: round(sizing.inverter.acKw, 2),
    warnings: [
      ...sizing.warnings,
      ...run.preview.warnings.filter(warning => warning.severity !== "info").map(warning => warning.message),
    ]
      .slice(0, 20)
      .map(message => message.slice(0, 500)),
    currency: money.currency,
    capexMajor: Math.max(0, round(run.inputs.financial.capexMinor / 100)),
    savingsYear1Major: round(money.savingsYear1Minor / 100),
    simplePaybackYears: money.simplePaybackYears === null ? null : round(money.simplePaybackYears, 1),
    npvMajor: round(money.npvMinor / 100),
    irrPct: money.irrFrac === null ? null : round(money.irrFrac * 100, 1),
    lcoePerKwhMajor: money.lcoeMinorPerKwh === null ? null : round(money.lcoeMinorPerKwh / 100, 2),
    architecture: sizing.architecture,
    designGrade: run.assessment.grade,
    designScore: run.assessment.score,
    dailyLoadKwh: round(load.reduce((total, kw) => total + kw, 0), 1),
    peakLoadKw: round(Math.max(...load), 1),
    panelCount: sizing.pv.panelCount,
  };
}
