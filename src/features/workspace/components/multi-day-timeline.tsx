"use client";

import { useState } from "react";
import type {
  MultiDayDailySummary,
  MultiDayPoint,
  MultiDayResult,
} from "@/features/workspace/multi-day";
import { DEMAND_COLOR, SERIES_COLOR } from "@/domain/chart-palette";

const LINE_COLORS = {
  solar: SERIES_COLOR.solar,
  demand: DEMAND_COLOR,
  grid: SERIES_COLOR.grid,
  soc: SERIES_COLOR.battery,
};

function dayPoints(data: MultiDayResult, day: number): MultiDayPoint[] {
  return data.points.filter((point) => point.day === day);
}

function weatherLabel(value: MultiDayDailySummary["weather"]): string {
  return value[0].toUpperCase() + value.slice(1);
}

function DayChart({
  data,
  summary,
  compact = false,
}: {
  data: MultiDayResult;
  summary: MultiDayDailySummary;
  compact?: boolean;
}) {
  const points = dayPoints(data, summary.day);
  const width = 300;
  const height = compact ? 128 : 170;
  const pad = { top: 12, right: 10, bottom: 16, left: 10 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const maxKw = Math.max(
    1,
    ...points.map((point) =>
      Math.max(point.solarAcKw, point.demandKw, point.gridImportKw),
    ),
  );
  const x = (hour: number) => pad.left + (hour / 23) * innerW;
  const yKw = (value: number) => pad.top + innerH - (value / maxKw) * innerH;
  const ySoc = (value: number) => pad.top + innerH - value * innerH;
  const line = (
    read: (point: MultiDayPoint) => number,
    y: (value: number) => number,
  ) => points.map((point) => `${x(point.t % 24)},${y(read(point))}`).join(" ");

  return (
    <article className={`sim-day-card weather-${summary.weather}`}>
      <header>
        <div>
          <strong>Day {summary.day}</strong>
          <span>{summary.dayType}</span>
        </div>
        <span className="sim-weather-badge">{weatherLabel(summary.weather)}</span>
      </header>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Day ${summary.day}, ${summary.weather}: ${summary.solarKwh.toFixed(1)} kilowatt-hours solar and ${summary.demandKwh.toFixed(1)} kilowatt-hours demand`}
      >
        {[0, 0.5, 1].map((ratio) => (
          <line
            key={ratio}
            x1={pad.left}
            x2={width - pad.right}
            y1={pad.top + innerH * ratio}
            y2={pad.top + innerH * ratio}
            className="sim-gridline"
          />
        ))}
        <polyline className="sim-line sim-line-solar" points={line((p) => p.solarAcKw, yKw)} />
        <polyline className="sim-line sim-line-load" points={line((p) => p.demandKw, yKw)} />
        <polyline className="sim-line sim-line-grid" points={line((p) => p.gridImportKw, yKw)} />
        <polyline className="sim-line sim-line-soc" points={line((p) => p.socFrac, ySoc)} />
        {!compact && (
          <>
            <text x={pad.left} y={10} className="sim-axis-label" textAnchor="start">
              {maxKw.toFixed(1)} kW
            </text>
            <text x={width - pad.right} y={10} className="sim-axis-label" textAnchor="end">
              SOC 100%
            </text>
          </>
        )}
      </svg>
      <dl>
        <div><dt>Solar</dt><dd>{summary.solarKwh.toFixed(1)} kWh</dd></div>
        <div><dt>Demand</dt><dd>{summary.demandKwh.toFixed(1)} kWh</dd></div>
        <div><dt>Grid</dt><dd>{summary.gridImportKwh.toFixed(1)} kWh</dd></div>
        <div><dt>SOC</dt><dd>{(summary.minSocFrac * 100).toFixed(0)}-{(summary.maxSocFrac * 100).toFixed(0)}%</dd></div>
      </dl>
    </article>
  );
}

function DailySummary({ data }: { data: MultiDayResult }) {
  const [selectedDay, setSelectedDay] = useState(1);
  const selected = data.daily.find((day) => day.day === selectedDay) ?? data.daily[0];
  const width = 960;
  const height = 250;
  const pad = { top: 20, right: 18, bottom: 30, left: 18 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const maxEnergy = Math.max(
    1,
    ...data.daily.flatMap((day) => [day.solarKwh, day.demandKwh, day.gridImportKwh]),
  );
  const groupW = innerW / data.days;
  const labelStep = Math.ceil(data.days / 10);
  const barW = Math.max(2, Math.min(9, groupW * 0.22));
  const yEnergy = (value: number) => pad.top + innerH - (value / maxEnergy) * innerH;
  const ySoc = (value: number) => pad.top + innerH - value * innerH;

  return (
    <div className="sim-daily-summary">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Daily solar, demand, grid import, and battery range across ${data.days} days`}
      >
        {[0, 0.5, 1].map((ratio) => (
          <line
            key={ratio}
            x1={pad.left}
            x2={width - pad.right}
            y1={pad.top + innerH * ratio}
            y2={pad.top + innerH * ratio}
            className="sim-gridline"
          />
        ))}
        {data.daily.map((day, index) => {
          const centre = pad.left + groupW * (index + 0.5);
          return (
            <g key={day.day} className={selected.day === day.day ? "selected" : ""}>
              <rect x={centre - barW * 1.6} y={yEnergy(day.solarKwh)} width={barW} height={pad.top + innerH - yEnergy(day.solarKwh)} fill={LINE_COLORS.solar} />
              <rect x={centre - barW * 0.5} y={yEnergy(day.demandKwh)} width={barW} height={pad.top + innerH - yEnergy(day.demandKwh)} fill={LINE_COLORS.demand} />
              <rect x={centre + barW * 0.6} y={yEnergy(day.gridImportKwh)} width={barW} height={pad.top + innerH - yEnergy(day.gridImportKwh)} fill={LINE_COLORS.grid} />
              <line x1={centre + barW * 2} x2={centre + barW * 2} y1={ySoc(day.minSocFrac)} y2={ySoc(day.maxSocFrac)} className="sim-soc-range" />
              {/* About ten day labels; one that would crowd the final day's label is skipped. */}
              {((index % labelStep === 0 && data.days - 1 - index >= labelStep) || index === data.days - 1) && (
                <text x={centre} y={height - 8} className="sim-axis-label" textAnchor={index === data.days - 1 && index > 0 ? "end" : undefined}>D{day.day}</text>
              )}
            </g>
          );
        })}
        {/* Hanging from the top edge, so larger label sizes on phones stay inside the chart. */}
        <text x={pad.left} y={4} className="sim-axis-label" textAnchor="start" dominantBaseline="hanging">{maxEnergy.toFixed(0)} kWh/day</text>
        <text x={width - pad.right} y={4} className="sim-axis-label" textAnchor="end" dominantBaseline="hanging">SOC range</text>
      </svg>
      <div className="sim-day-picker" aria-label="Select day details">
        {data.daily.map((day) => (
          <button
            key={day.day}
            type="button"
            className={selected.day === day.day ? "active" : ""}
            onClick={() => setSelectedDay(day.day)}
            title={`${weatherLabel(day.weather)}, ${day.dayType}`}
          >
            {day.day}
          </button>
        ))}
      </div>
      <DayChart data={data} summary={selected} />
    </div>
  );
}

export function MultiDayTimeline({ data }: { data: MultiDayResult }) {
  return (
    <figure className="sim-multiday-chart">
      {data.days <= 7 ? (
        <div className="sim-day-grid">
          {data.daily.map((day) => (
            <DayChart key={day.day} data={data} summary={day} compact />
          ))}
        </div>
      ) : (
        <DailySummary data={data} />
      )}
      <figcaption>
        <span className="sim-key solar">Solar energy or power</span>
        <span className="sim-key load">Demand energy or power</span>
        <span className="sim-key grid">Grid import</span>
        <span className="sim-key soc">Battery SOC or range</span>
      </figcaption>
    </figure>
  );
}
