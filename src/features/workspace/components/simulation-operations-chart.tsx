"use client";

import type { HourFlow, PreviewResult } from "@/domain/schema";
import { interpolatedFlow } from "@/features/workspace/playback";

function formatHour(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}

export function SimulationOperationsChart({ result, cursor, dayNumber, onPick }: {
  result: PreviewResult;
  cursor: number;
  dayNumber: number;
  onPick: (hour: number) => void;
}) {
  const width = 920;
  const height = 260;
  const pad = { left: 38, right: 12, top: 18, bottom: 34 };
  const innerWidth = width - pad.left - pad.right;
  const innerHeight = height - pad.top - pad.bottom;
  const maxKw = Math.max(1, ...result.hours.flatMap(point => [point.solarAcKw, point.loadKw + point.evKw, point.gridImportKw]));
  const x = (index: number) => pad.left + (index / 23) * innerWidth;
  const yPower = (value: number) => pad.top + innerHeight - (value / maxKw) * innerHeight;
  const ySoc = (value: number) => pad.top + innerHeight - value * innerHeight;
  const visibleCursor = Math.min(cursor, 23);
  const tip = interpolatedFlow(result.hours, visibleCursor);
  const points = (read: (point: HourFlow) => number, y: (value: number) => number) => [
    ...result.hours.filter(point => point.hour <= visibleCursor).map(point => `${x(point.hour)},${y(read(point))}`),
    `${x(visibleCursor)},${y(read(tip))}`,
  ].join(" ");

  return <figure className="sim-chart">
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Calculated 24-hour state for day ${dayNumber}`}>
      <text x={width - pad.right - 16} y={pad.top + 6} className="sim-axis-label is-day" textAnchor="end" dominantBaseline="hanging">DAY {dayNumber}</text>
      {[0, 0.25, 0.5, 0.75, 1].map(ratio => <line key={ratio} x1={pad.left} x2={width - pad.right} y1={pad.top + innerHeight * ratio} y2={pad.top + innerHeight * ratio} className="sim-gridline" />)}
      <polyline className="sim-line sim-line-solar" points={points(point => point.solarAcKw, yPower)} />
      <polyline className="sim-line sim-line-load" points={points(point => point.loadKw + point.evKw, yPower)} />
      <polyline className="sim-line sim-line-grid" points={points(point => point.gridImportKw, yPower)} />
      <polyline className="sim-line sim-line-soc" points={points(point => point.socFrac, ySoc)} />
      <line className="sim-cursor" x1={x(visibleCursor)} x2={x(visibleCursor)} y1={pad.top} y2={pad.top + innerHeight} />
      {[0, 6, 12, 18, 23].map(tick => <text key={tick} x={x(tick)} y={height - 10} className="sim-axis-label" textAnchor={tick === 0 ? "start" : tick === 23 ? "end" : "middle"}>{formatHour(tick)}</text>)}
      <text x={pad.left} y={4} className="sim-axis-label" textAnchor="start" dominantBaseline="hanging">{maxKw.toFixed(1)} kW max</text>
    </svg>
    <div className="sim-chart-hit" aria-label="Select simulation hour">
      {result.hours.map(point => <button key={point.hour} type="button" onClick={() => onPick(point.hour)} aria-label={`View ${formatHour(point.hour)}`} />)}
    </div>
    <figcaption><span className="sim-key solar">Solar</span><span className="sim-key load">Demand</span><span className="sim-key grid">Grid import</span><span className="sim-key soc">Battery SOC</span></figcaption>
  </figure>;
}
