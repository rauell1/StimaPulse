"use client";

import type { HourFlow } from "@/domain/schema";
import { DEMAND_COLOR, SERIES_COLOR } from "@/domain/chart-palette";

/**
 * Instantaneous power-flow diagram for one simulated hour.
 *
 * A central home hub with solar (top), battery (left), grid (right), and
 * generator (bottom) nodes. Each active flow is an animated line whose
 * thickness scales with power and whose moving dashes run in the direction
 * energy is travelling. Everything is derived from the persisted HourFlow;
 * nothing here invents a value.
 */

interface Point {
  x: number;
  y: number;
}

const HOME: Point = { x: 210, y: 150 };
const SOLAR: Point = { x: 210, y: 34 };
const BATTERY: Point = { x: 48, y: 150 };
const GRID: Point = { x: 372, y: 150 };
const GEN: Point = { x: 210, y: 266 };

const TONE = {
  solar: SERIES_COLOR.solar,
  battery: SERIES_COLOR.battery,
  grid: SERIES_COLOR.grid,
  home: DEMAND_COLOR,
  gen: SERIES_COLOR.generator,
} as const;

function Flow({
  from,
  to,
  power,
  maxPower,
  color,
}: {
  from: Point;
  to: Point;
  power: number;
  maxPower: number;
  color: string;
}) {
  if (power <= 0.01) return null;
  // Stroke width 2..8 by share of the largest active flow.
  const width = 2 + (power / maxPower) * 6;
  const d = `M ${from.x} ${from.y} L ${to.x} ${to.y}`;
  return (
    <g>
      <path d={d} stroke={color} strokeOpacity={0.18} strokeWidth={width} fill="none" strokeLinecap="round" />
      <path
        className="pf-stream"
        d={d}
        stroke={color}
        strokeWidth={width}
        fill="none"
        strokeLinecap="round"
        strokeDasharray="2 14"
      />
    </g>
  );
}

function Node({
  at,
  label,
  value,
  color,
  dim,
}: {
  at: Point;
  label: string;
  value: string;
  color: string;
  dim?: boolean;
}) {
  return (
    <g opacity={dim ? 0.4 : 1}>
      <circle cx={at.x} cy={at.y} r={30} fill="#fff" stroke={color} strokeWidth={2.5} />
      <text x={at.x} y={at.y - 4} textAnchor="middle" className="pf-node-label">
        {label}
      </text>
      <text x={at.x} y={at.y + 11} textAnchor="middle" className="pf-node-value">
        {value}
      </text>
    </g>
  );
}

export function PowerFlowDiagram({
  point,
  demandKw,
  hasGenerator,
}: {
  point: HourFlow;
  demandKw: number;
  hasGenerator: boolean;
}) {
  const solarToLoad = Math.min(point.solarAcKw, demandKw);
  const solarToBattery = Math.max(0, point.batteryKw);
  const solarToGrid = point.gridExportKw;
  const batteryToLoad = Math.max(0, -point.batteryKw);
  const gridToLoad = point.gridImportKw;
  const genToLoad = point.generatorKw;

  const maxPower = Math.max(
    0.01,
    solarToLoad,
    solarToBattery,
    solarToGrid,
    batteryToLoad,
    gridToLoad,
    genToLoad,
  );

  const batteryState =
    point.batteryKw > 0.01 ? "charging" : point.batteryKw < -0.01 ? "discharging" : "idle";
  const gridState =
    point.gridImportKw > 0.01 ? "importing" : point.gridExportKw > 0.01 ? "exporting" : "idle";

  const summary =
    `Solar ${point.solarAcKw.toFixed(1)} kW, demand ${demandKw.toFixed(1)} kW, ` +
    `battery ${(point.socFrac * 100).toFixed(0)}% ${batteryState}, grid ${gridState}.`;

  return (
    <svg className="power-flow" viewBox="0 0 420 300" role="img" aria-label={summary}>
      {/* Flows are drawn under the nodes. */}
      <Flow from={SOLAR} to={HOME} power={solarToLoad} maxPower={maxPower} color={TONE.solar} />
      <Flow from={SOLAR} to={BATTERY} power={solarToBattery} maxPower={maxPower} color={TONE.solar} />
      <Flow from={SOLAR} to={GRID} power={solarToGrid} maxPower={maxPower} color={TONE.solar} />
      <Flow from={BATTERY} to={HOME} power={batteryToLoad} maxPower={maxPower} color={TONE.battery} />
      <Flow from={GRID} to={HOME} power={gridToLoad} maxPower={maxPower} color={TONE.grid} />
      {hasGenerator && (
        <Flow from={GEN} to={HOME} power={genToLoad} maxPower={maxPower} color={TONE.gen} />
      )}

      <Node at={SOLAR} label="Solar" value={`${point.solarAcKw.toFixed(1)} kW`} color={TONE.solar} dim={point.solarAcKw <= 0.01} />
      <Node at={BATTERY} label="Battery" value={`${(point.socFrac * 100).toFixed(0)}%`} color={TONE.battery} />
      <Node at={GRID} label="Grid" value={gridState === "idle" ? "Idle" : `${(point.gridImportKw + point.gridExportKw).toFixed(1)} kW`} color={TONE.grid} dim={gridState === "idle"} />
      <Node at={HOME} label="Home" value={`${demandKw.toFixed(1)} kW`} color={TONE.home} />
      {hasGenerator && (
        <Node at={GEN} label="Generator" value={`${genToLoad.toFixed(1)} kW`} color={TONE.gen} dim={genToLoad <= 0.01} />
      )}
    </svg>
  );
}
