"use client";

import { useEffect, useRef, useState } from "react";
import { metricValue, tornadoBars, type SensitivityMetric, type SensitivityParameterId, type SensitivityResult } from "@/domain/sensitivity";

const METRICS: Array<{ id: SensitivityMetric; label: string }> = [
  { id: "npv", label: "Lifetime value" },
  { id: "payback", label: "Payback" },
  { id: "lcoe", label: "Cost per solar kWh" },
];

/** Short plain names for the chart; the detailed tables keep the technical names. */
const PLAIN_LABEL: Record<SensitivityParameterId, string> = {
  "discount-rate": "Cost of money",
  "battery-cost": "Battery prices",
  "pv-cost": "Panel prices",
  "solar-resource": "Sunshine",
  "electricity-tariff": "Electricity price",
  "diesel-price": "Diesel price",
};

/** Wide layout puts the names in a left gutter; the compact one (phones) puts them above each bar so the text stays readable. */
const WIDE = { width: 720, left: 150, right: 24, row: 34, top: 30, bottom: 30, barY: 4, labelAbove: false } as const;
const COMPACT = { width: 320, left: 8, right: 8, row: 42, top: 30, bottom: 30, barY: 18, labelAbove: true } as const;
const COMPACT_BELOW_PX = 480;

/** One-at-a-time sensitivity tornado with the detailed case table. */
export function SensitivityTornado({ result, money }: { result: SensitivityResult; money: (minor: number) => string }) {
  const [metric, setMetric] = useState<SensitivityMetric>("npv");
  const [compact, setCompact] = useState(false);
  const figureRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const figure = figureRef.current;
    if (!figure || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => setCompact(entry.contentRect.width < COMPACT_BELOW_PX));
    observer.observe(figure);
    return () => observer.disconnect();
  }, []);
  const CHART = compact ? COMPACT : WIDE;
  const bars = tornadoBars(result, metric);
  const base = metricValue(result.base, metric);
  const format = (value: number | null) => value === null ? "n/a" : metric === "npv" ? money(value) : metric === "lcoe" ? `${money(value)}/kWh` : `${value.toFixed(1)} yr`;

  const values = bars.flatMap(bar => [bar.low, bar.high]).concat(base === null ? [] : [base]);
  const min = values.length ? Math.min(...values) : 0;
  const max = values.length ? Math.max(...values) : 1;
  const span = max - min || Math.abs(max) || 1;
  const plotW = CHART.width - CHART.left - CHART.right;
  const x = (value: number) => CHART.left + ((value - min) / span) * plotW;
  const height = CHART.top + bars.length * CHART.row + CHART.bottom;
  const baseX = base === null ? null : x(base);

  return (
    <div className="studio-stack">
      <div className="studio-sld-toolbar">
        <p className="studio-note">Each bar shows how far the result moves if one thing changes, such as the electricity price going up or down by 20%.</p>
        <div className="studio-segmented" role="group" aria-label="Show the effect on">
          {METRICS.map(item => <button key={item.id} type="button" aria-pressed={metric === item.id} onClick={() => setMetric(item.id)}>{item.label}</button>)}
        </div>
      </div>
      {bars.length === 0 ? <p className="studio-note">This metric is not defined for these inputs (for example, no payback within the analysis period).</p> : (
        <figure className="studio-chart" ref={figureRef}>
          <svg viewBox={`0 0 ${CHART.width} ${height}`} role="img" aria-label={`${METRICS.find(item => item.id === metric)!.label} sensitivity tornado. ${bars.map(bar => `${PLAIN_LABEL[bar.id]} from ${format(bar.low)} to ${format(bar.high)}`).join("; ")}.`}>
            {bars.map((bar, index) => {
              const y = CHART.top + index * CHART.row;
              const left = x(bar.low), right = x(bar.high);
              const split = baseX === null ? left : Math.min(Math.max(baseX, left), right);
              return (
                <g key={bar.id}>
                  <text x={CHART.labelAbove ? CHART.left : CHART.left - 10} y={CHART.labelAbove ? y + 13 : y + 17} textAnchor={CHART.labelAbove ? "start" : "end"} className="studio-tornado-label">{PLAIN_LABEL[bar.id]}</text>
                  {split > left && <rect x={left} y={y + CHART.barY} width={split - left} height={20} className="studio-tornado-low" />}
                  {right > split && <rect x={split} y={y + CHART.barY} width={right - split} height={20} className="studio-tornado-high" />}
                  {right - left < 1 && <rect x={left - 1} y={y + CHART.barY} width={2} height={20} className="studio-tornado-flat" />}
                </g>
              );
            })}
            {baseX !== null && <line x1={baseX} x2={baseX} y1={CHART.top - 8} y2={height - CHART.bottom + 6} className="studio-tornado-base" />}
            {baseX !== null && <text x={Math.min(Math.max(baseX, CHART.left + 70), CHART.width - CHART.right - 70)} y={CHART.top - 12} textAnchor="middle" className="studio-axis">Base {format(base)}</text>}
            <text x={CHART.left} y={height - 8} className="studio-axis">{format(min)}</text>
            <text x={CHART.width - CHART.right} y={height - 8} textAnchor="end" className="studio-axis">{format(max)}</text>
          </svg>
          <figcaption><span className="studio-swatch studio-swatch-low" /> Lower than now <span className="studio-swatch studio-swatch-high" /> Higher than now. The dashed line is the result with today&apos;s assumptions.</figcaption>
        </figure>
      )}
      <details className="studio-details">
        <summary>See the numbers</summary>
        <div className="studio-details-body">
          <table className="studio-table">
            <thead><tr><th scope="col">Parameter</th><th scope="col">Low</th><th scope="col">High</th><th scope="col">Range</th><th scope="col">Impact</th></tr></thead>
            <tbody>
              {bars.map(bar => (
                <tr key={bar.id}>
                  <th scope="row">{bar.label}</th>
                  <td>{format(bar.low)}<small>{bar.lowLabel}</small></td>
                  <td>{format(bar.high)}<small>{bar.highLabel}</small></td>
                  <td>{metric === "payback" ? `${bar.range.toFixed(1)} yr` : metric === "lcoe" ? `${money(bar.range)}/kWh` : money(bar.range)}</td>
                  <td>{bar.impactFrac === null ? "n/a" : `${(bar.impactFrac * 100).toFixed(1)}%`}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <details className="studio-details">
            <summary>Every case tested</summary>
            <table className="studio-table">
              <thead><tr><th scope="col">Parameter</th><th scope="col">Variation</th><th scope="col">LCOE</th><th scope="col">NPV</th><th scope="col">IRR</th><th scope="col">Payback</th></tr></thead>
              <tbody>
                {result.rows.flatMap(row => row.cases.map(item => (
                  <tr key={`${row.id}-${item.step}`}>
                    <th scope="row">{row.label}</th>
                    <td>{item.label}</td>
                    <td>{item.lcoeMinorPerKwh === null ? "n/a" : money(item.lcoeMinorPerKwh)}</td>
                    <td>{money(item.npvMinor)}</td>
                    <td>{item.irrFrac === null ? "n/a" : `${(item.irrFrac * 100).toFixed(1)}%`}</td>
                    <td>{item.simplePaybackYears === null ? "n/a" : `${item.simplePaybackYears.toFixed(1)} yr`}</td>
                  </tr>
                )))}
              </tbody>
            </table>
          </details>
        </div>
      </details>
    </div>
  );
}
