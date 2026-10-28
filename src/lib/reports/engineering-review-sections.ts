import type { DesignAssessment } from "@/domain/design-assessment";
import { assessmentSummary, sensitivitySummary } from "@/domain/plain-language";
import { tornadoBars, type SensitivityResult, type TornadoBar } from "@/domain/sensitivity";
import type { SldLayout, SldPrimitive } from "@/features/studio/sld";
import type { DocumentSection } from "./run-document";

/**
 * Proposal chapters for the design assessment and the economic sensitivity
 * saved with the run. Both present stored values only; nothing here
 * re-runs the engine.
 */

export function designAssessmentSection(assessment: DesignAssessment): DocumentSection {
  return {
    title: "System design assessment",
    paragraphs: [assessmentSummary(assessment)],
    rows: [["Overall design grade", `${assessment.grade} (${assessment.score}/100)`], ...assessment.dimensions.map(item => [item.label, item.score === null ? "Not applicable" : `${item.score}/100, ${item.rating}`] as [string, string])],
    tables: [{
      title: "Sub-score breakdown",
      columns: ["Dimension", "Score", "Rating", "Evidence from the saved run", "Scale"],
      widths: [1.4, 1.15, 1.25, 2.8, 2.2],
      rows: assessment.dimensions.map(item => [item.label, item.score === null ? "n/a" : `${item.score}/100`, item.rating ?? "Not applicable", item.evidence, item.basis]),
    }],
    note: "The grade averages the sub-scores that apply to this design (A 85 and above, B 70, C 55, D 40, F below 40). Dimensions that do not apply, such as a generator that is not installed, are excluded rather than scored as zero. Scores rate the modelled design; they are not a performance guarantee.",
  };
}

export function sensitivitySection(result: SensitivityResult, money: (minor: number) => string): DocumentSection {
  const npvBars = tornadoBars(result, "npv");
  const lcoeBars = tornadoBars(result, "lcoe");
  const lcoe = (value: number | null) => value === null ? "n/a" : `${money(value)}/kWh`;
  const pct = (value: number | null) => value === null ? "n/a" : `${(value * 100).toFixed(1)}%`;
  return {
    title: "Sensitivity analysis",
    paragraphs: [sensitivitySummary(result, money)],
    rows: [
      ["Base case NPV", money(result.base.npvMinor)],
      ["Base case LCOE", lcoe(result.base.lcoeMinorPerKwh)],
      ["Base case IRR", pct(result.base.irrFrac)],
      ["Base case simple payback", result.base.simplePaybackYears === null ? "Not within the analysis period" : `${result.base.simplePaybackYears.toFixed(1)} years`],
      ...(npvBars[0] ? [["Largest NPV driver", `${npvBars[0].label} (${pct(npvBars[0].impactFrac)} of base NPV)`] as [string, string]] : []),
    ],
    diagrams: npvBars.length ? [{
      title: "NPV sensitivity (tornado)",
      caption: "Each bar varies one input across the steps in the detailed table while every other input stays at the base case. Blue spans values below the base case, orange values above it. Values are the saved results of separate engine runs made with this calculation.",
      layout: tornadoLayout(npvBars, result.base.npvMinor, money),
    }] : [],
    tables: [
      { title: "NPV range by parameter", columns: ["Parameter", "Low NPV", "High NPV", "Range", "Impact"], widths: [1.6, 1.6, 1.6, 1.6, 0.9], rows: npvBars.map(bar => [bar.label, `${money(bar.low)} (${bar.lowLabel})`, `${money(bar.high)} (${bar.highLabel})`, money(bar.range), pct(bar.impactFrac)]) },
      { title: "LCOE range by parameter", columns: ["Parameter", "Low LCOE", "High LCOE", "Range", "Impact"], widths: [1.6, 1.6, 1.6, 1.6, 0.9], rows: lcoeBars.map(bar => [bar.label, lcoe(bar.low), lcoe(bar.high), lcoe(bar.range), pct(bar.impactFrac)]) },
      { title: "Detailed sensitivity results", columns: ["Parameter", "Variation", "LCOE", "NPV", "IRR", "Payback"], widths: [1.4, 1, 1.3, 1.6, 0.8, 0.9], rows: result.rows.flatMap(row => row.cases.map(item => [row.label, item.label, lcoe(item.lcoeMinorPerKwh), money(item.npvMinor), pct(item.irrFrac), item.simplePaybackYears === null ? "n/a" : `${item.simplePaybackYears.toFixed(1)} yr`])) },
    ],
    note: "One-at-a-time sensitivity: interactions between inputs are not modelled. PV and battery cost steps move only those items' share of the sized bill of materials (battery steps also scale the scheduled replacement). LCOE here is the discounted lifecycle cost per kWh of solar generation, so tariff and diesel changes move NPV and payback but not LCOE.",
  };
}

/** Horizontal tornado bars as vector primitives on a fixed-width sheet. */
export function tornadoLayout(bars: TornadoBar[], base: number, format: (value: number) => string): SldLayout {
  const width = 1120, left = 270, right = 60, top = 70, row = 58, bottom = 64;
  const height = top + bars.length * row + bottom;
  const min = Math.min(base, ...bars.map(bar => bar.low));
  const max = Math.max(base, ...bars.map(bar => bar.high));
  const span = max - min || Math.abs(max) || 1;
  const x = (value: number) => left + ((value - min) / span) * (width - left - right);
  const baseX = x(base);
  const p: SldPrimitive[] = [{ kind: "text", x: baseX, y: top - 24, text: `Base case ${format(base)}`, size: 18, anchor: "middle", tone: "muted" }];
  bars.forEach((bar, index) => {
    const y = top + index * row;
    const lo = x(bar.low), hi = x(bar.high);
    p.push({ kind: "text", x: left - 16, y: y + 30, text: bar.label, size: 20, bold: true, anchor: "end" });
    if (baseX - lo > 0.5) p.push({ kind: "rect", x: lo, y: y + 8, w: baseX - lo, h: 32, stroke: "ac", fill: "ac", width: 0.5 });
    if (hi - baseX > 0.5) p.push({ kind: "rect", x: baseX, y: y + 8, w: hi - baseX, h: 32, stroke: "dc", fill: "dc", width: 0.5 });
  });
  p.push({ kind: "line", x1: baseX, y1: top - 8, x2: baseX, y2: top + bars.length * row + 4, stroke: "ink", width: 2, dashed: true });
  p.push({ kind: "text", x: left, y: height - 20, text: format(min), size: 17, tone: "muted" });
  p.push({ kind: "text", x: width - right, y: height - 20, text: format(max), size: 17, tone: "muted", anchor: "end" });
  return { width, height, primitives: p };
}
