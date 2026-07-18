"use client";

import type { MultiDayResult } from "@/features/workspace/multi-day";

/**
 * Continuous multi-day timeline: the single-day series (solar, demand, grid
 * import, battery SOC) drawn across every day in the span, so day-to-day
 * variation and the battery's daily cycling are visible in one screen.
 */
export function MultiDayTimeline({ data }: { data: MultiDayResult }) {
  const width = 960;
  const height = 240;
  const pad = { top: 16, right: 12, bottom: 22, left: 12 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const span = data.days * 24;

  const maxKw = Math.max(
    1,
    ...data.points.map((p) => Math.max(p.solarAcKw, p.demandKw, p.gridImportKw)),
  );
  const x = (t: number) => pad.left + (t / span) * innerW;
  const yKw = (v: number) => pad.top + innerH - (v / maxKw) * innerH;
  const ySoc = (v: number) => pad.top + innerH - v * innerH;

  const line = (read: (p: MultiDayResult["points"][number]) => number, y: (v: number) => number) =>
    data.points.map((p) => `${x(p.t).toFixed(1)},${y(read(p)).toFixed(1)}`).join(" ");

  // Day separators, labelled sparsely so a 30-day span stays readable.
  const labelEvery = Math.ceil(data.days / 12);
  const dayMarks = Array.from({ length: data.days }, (_, d) => d);

  return (
    <figure className="sim-multiday-chart">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Solar, demand, grid import and battery state across ${data.days} days`}>
        {[0, 0.25, 0.5, 0.75, 1].map((r) => (
          <line key={r} x1={pad.left} x2={width - pad.right} y1={pad.top + innerH * r} y2={pad.top + innerH * r} className="sim-gridline" />
        ))}
        {dayMarks.map((d) => (
          <line key={d} x1={x(d * 24)} x2={x(d * 24)} y1={pad.top} y2={pad.top + innerH} className="sim-multiday-daysep" />
        ))}
        <polyline className="sim-line sim-line-solar" points={line((p) => p.solarAcKw, yKw)} />
        <polyline className="sim-line sim-line-load" points={line((p) => p.demandKw, yKw)} />
        <polyline className="sim-line sim-line-grid" points={line((p) => p.gridImportKw, yKw)} />
        <polyline className="sim-line sim-line-soc" points={line((p) => p.socFrac, ySoc)} />
        {dayMarks.filter((d) => d % labelEvery === 0).map((d) => (
          <text key={d} x={x(d * 24 + 12)} y={height - 7} className="sim-axis-label" textAnchor="middle">D{d + 1}</text>
        ))}
        <text x={pad.left} y={12} className="sim-axis-label">{maxKw.toFixed(1)} kW max</text>
      </svg>
      <figcaption>
        <span className="sim-key solar">Solar</span>
        <span className="sim-key load">Demand</span>
        <span className="sim-key grid">Grid import</span>
        <span className="sim-key soc">Battery SOC</span>
      </figcaption>
    </figure>
  );
}
