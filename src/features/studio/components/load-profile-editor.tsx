"use client";

import { useRef, type PointerEvent as ReactPointerEvent } from "react";
import { designLoadCurve, LOAD_PRESETS, presetCurve } from "../load-presets";
import type { StudioLoad } from "../types";
import { Kpi } from "./kpi";

export interface EvSettings { chargerCount: number; chargerPowerKw: number; daytimeFlexibleKwh: number; eveningKwh: number }

interface Props {
  load: StudioLoad;
  onLoadChange: (load: StudioLoad) => void;
  ev: EvSettings;
  onEvChange: (ev: EvSettings) => void;
}

const CHART = { width: 720, height: 240, left: 44, right: 12, top: 14, bottom: 28 } as const;

/** 24-hour demand builder: presets, drag-to-shape bars, growth and EV fleet charging. */
export function LoadProfileEditor({ load, onLoadChange, ev, onEvChange }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);
  const design = designLoadCurve(load.kwByHour, load.growthPctPerYear, load.designYears);
  const daily = load.kwByHour.reduce((a, b) => a + b, 0);
  const peak = Math.max(...load.kwByHour);
  const average = daily / 24;
  const designDaily = design.reduce((a, b) => a + b, 0);
  const max = Math.max(1, ...design, ...load.kwByHour) * 1.15;
  const plotW = CHART.width - CHART.left - CHART.right;
  const plotH = CHART.height - CHART.top - CHART.bottom;
  const barW = plotW / 24;
  const y = (kw: number) => CHART.top + plotH - (kw / max) * plotH;

  const setHour = (hour: number, kw: number) => {
    const next = [...load.kwByHour];
    next[hour] = Math.max(0, Math.round(kw * 100) / 100);
    onLoadChange({ ...load, presetId: "custom", kwByHour: next });
  };

  const fromPointer = (event: ReactPointerEvent<SVGSVGElement>) => {
    const rect = svgRef.current!.getBoundingClientRect();
    const sx = ((event.clientX - rect.left) / rect.width) * CHART.width;
    const sy = ((event.clientY - rect.top) / rect.height) * CHART.height;
    const hour = Math.floor((sx - CHART.left) / barW);
    if (hour < 0 || hour > 23) return;
    setHour(hour, ((CHART.top + plotH - sy) / plotH) * max);
  };

  const applyPreset = (id: string) => {
    const preset = LOAD_PRESETS.find(item => item.id === id);
    if (!preset) return;
    onLoadChange({ ...load, presetId: preset.id, kwByHour: presetCurve(preset) });
    onEvChange(preset.ev ?? { chargerCount: 0, chargerPowerKw: ev.chargerPowerKw, daytimeFlexibleKwh: 0, eveningKwh: 0 });
  };

  const scaleTo = (target: number) => {
    if (!(target > 0) || !(daily > 0)) return;
    onLoadChange({ ...load, kwByHour: load.kwByHour.map(kw => Math.round((kw * target / daily) * 1000) / 1000) });
  };

  const area = `M ${CHART.left} ${y(0)} ` + design.map((kw, hour) => `L ${CHART.left + hour * barW + barW / 2} ${y(kw)}`).join(" ") + ` L ${CHART.left + plotW} ${y(0)} Z`;

  return (
    <div className="studio-stack">
      <div className="studio-presets" role="group" aria-label="Load presets">
        {LOAD_PRESETS.map(preset => (
          <button key={preset.id} type="button" aria-pressed={load.presetId === preset.id} onClick={() => applyPreset(preset.id)} title={preset.description}>
            <strong>{preset.label}</strong>
            <small>{preset.dailyKwh} kWh/day{preset.ev ? " + EV" : ""}</small>
          </button>
        ))}
      </div>

      <figure className="studio-chart">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${CHART.width} ${CHART.height}`}
          role="img"
          aria-label={`Hourly load curve, ${daily.toFixed(1)} kWh per day today, peak ${Math.max(...load.kwByHour).toFixed(1)} kW. Drag bars to reshape.`}
          onPointerDown={event => { dragging.current = true; svgRef.current?.setPointerCapture(event.pointerId); fromPointer(event); }}
          onPointerMove={event => { if (dragging.current) fromPointer(event); }}
          onPointerUp={() => { dragging.current = false; }}
          onPointerCancel={() => { dragging.current = false; }}
        >
          {[0, 0.25, 0.5, 0.75, 1].map(fraction => (
            <g key={fraction}>
              <line x1={CHART.left} x2={CHART.left + plotW} y1={y(max * fraction)} y2={y(max * fraction)} className="studio-grid-line" />
              <text x={CHART.left - 6} y={y(max * fraction) + 4} textAnchor="end" className="studio-axis">{(max * fraction).toFixed(max < 10 ? 1 : 0)}</text>
            </g>
          ))}
          {load.designYears > 0 && load.growthPctPerYear !== 0 && <path d={area} className="studio-load-area" />}
          {load.kwByHour.map((kw, hour) => (
            <rect key={hour} x={CHART.left + hour * barW + 2} y={y(kw)} width={barW - 4} height={Math.max(0, y(0) - y(kw))} rx={2} className="studio-load-bar" />
          ))}
          {[0, 3, 6, 9, 12, 15, 18, 21].map(hour => (
            <text key={hour} x={CHART.left + hour * barW + barW / 2} y={CHART.height - 8} textAnchor="middle" className="studio-axis">{String(hour).padStart(2, "0")}:00</text>
          ))}
          <text x={8} y={CHART.top + 4} className="studio-axis">kW</text>
        </svg>
        <figcaption>
          Bars: power used in each hour today. {load.designYears > 0 && load.growthPctPerYear !== 0 ? `Shaded: power use after ${load.designYears} years of ${load.growthPctPerYear}% growth a year (${designDaily.toFixed(1)} kWh a day). The system is sized for this.` : "Drag across the bars to change the day."}
        </figcaption>
      </figure>

      <div className="studio-kpis">
        <Kpi label="Peak demand" value={`${peak.toFixed(1)} kW`} />
        <Kpi label="Average load" value={`${average.toFixed(1)} kW`} />
        <Kpi label="Load factor" value={peak > 0 ? `${Math.round((average / peak) * 100)}%` : "n/a"} />
        <Kpi label="Power used per year" value={`${Math.round(daily * 365).toLocaleString("en-KE")} kWh`} />
      </div>

      <details className="studio-details">
        <summary>Type the hourly values</summary>
        <div className="studio-hour-grid">
          {load.kwByHour.map((kw, hour) => (
            <label key={hour}>
              <span>{String(hour).padStart(2, "0")}:00</span>
              <input type="number" min={0} step={0.1} value={kw} onChange={event => setHour(hour, Number(event.target.value) || 0)} />
            </label>
          ))}
        </div>
      </details>

      <div className="studio-field-grid">
        <label>
          <span>Power used per day (kWh)</span>
          <input type="number" min={1} step={1} value={Math.round(daily * 10) / 10} onChange={event => scaleTo(Number(event.target.value))} />
        </label>
        <label>
          <span>Growth per year (%)</span>
          <input type="number" min={-10} max={30} step={0.5} value={load.growthPctPerYear} onChange={event => onLoadChange({ ...load, growthPctPerYear: clamp(Number(event.target.value), -10, 30) })} />
        </label>
        <label>
          <span>Plan for growth over (years)</span>
          <input type="number" min={0} max={25} step={1} value={load.designYears} onChange={event => onLoadChange({ ...load, designYears: clamp(Math.round(Number(event.target.value)), 0, 25) })} />
        </label>
      </div>

      <details className="studio-details" open={ev.chargerCount > 0 || undefined}>
        <summary>Electric vehicle charging{ev.chargerCount > 0 ? ` (${ev.chargerCount} chargers)` : ""}</summary>
        <p className="studio-note">For e-boda battery swaps, buses or staff cars. Charging during the day is timed to use spare solar.</p>
        <div className="studio-field-grid">
          <label><span>Number of chargers</span><input type="number" min={0} max={200} step={1} value={ev.chargerCount} onChange={event => onEvChange({ ...ev, chargerCount: clamp(Math.round(Number(event.target.value)), 0, 200) })} /></label>
          <label><span>Charger power (kW)</span><input type="number" min={1} max={350} step={0.5} value={ev.chargerPowerKw} onChange={event => onEvChange({ ...ev, chargerPowerKw: clamp(Number(event.target.value), 1, 350) })} /></label>
          <label><span>Daytime charging (kWh a day)</span><input type="number" min={0} step={1} value={ev.daytimeFlexibleKwh} onChange={event => onEvChange({ ...ev, daytimeFlexibleKwh: Math.max(0, Number(event.target.value) || 0) })} /></label>
          <label><span>Evening charging (kWh a day)</span><input type="number" min={0} step={1} value={ev.eveningKwh} onChange={event => onEvChange({ ...ev, eveningKwh: Math.max(0, Number(event.target.value) || 0) })} /></label>
        </div>
      </details>
    </div>
  );
}

const clamp = (value: number, min: number, max: number) => Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
