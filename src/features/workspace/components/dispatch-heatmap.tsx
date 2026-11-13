"use client";

import { useMemo, useState } from "react";
import type { PreviewInputs, PreviewResult } from "@/domain/schema";
import {
  buildDispatchHeatmap,
  type HeatmapMetric,
} from "./dispatch-heatmap-data";
import styles from "./dispatch-heatmap.module.css";

interface DispatchHeatmapProps {
  inputs: PreviewInputs;
  outputs: PreviewResult;
}

const METRIC_LABELS: Array<{ key: HeatmapMetric; label: string }> = [
  { key: "solar", label: "Solar AC" },
  { key: "import", label: "Grid import" },
  { key: "soc", label: "Battery SOC" },
  { key: "curtailed", label: "Curtailment" },
];

const BAR_CLASS: Record<HeatmapMetric, string> = {
  solar: styles.barSolar,
  import: styles.barImport,
  soc: styles.barSoc,
  curtailed: styles.barCurtailed,
};

function cellClass(metric: HeatmapMetric, ratio: number): string {
  const clamped = Math.max(0, Math.min(1, ratio));
  const bucket = Math.min(5, Math.floor(clamped * 5.99));
  return styles[`${metric}${bucket}` as keyof typeof styles] ?? "";
}

export function DispatchHeatmap({ inputs, outputs }: DispatchHeatmapProps) {
  const [metric, setMetric] = useState<HeatmapMetric>("solar");
  const [hovered, setHovered] = useState<{ month: string; hour: number; value: number } | null>(null);

  const matrix = useMemo(
    () => buildDispatchHeatmap(inputs, outputs, metric),
    [inputs, outputs, metric],
  );

  const span = Math.max(0.01, matrix.max - matrix.min);

  return (
    <section className={styles.card} aria-label="24-hour by 12-month dispatch heatmap">
      <div className={styles.head}>
        <div>
          <h3 className={styles.title}>{matrix.title}</h3>
          <p className={styles.subtitle}>{matrix.subtitle}</p>
        </div>
        <div className={styles.tabs} role="tablist" aria-label="Heatmap metric">
          {METRIC_LABELS.map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={metric === item.key}
              className={`${styles.tab} ${metric === item.key ? styles.tabActive : ""}`}
              onClick={() => {
                setMetric(item.key);
                setHovered(null);
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.scroll}>
        <table className={styles.grid}>
          <thead>
            <tr>
              <th className={styles.monthLabel}>Month</th>
              {matrix.hours.map((hour) => (
                <th key={hour} className={styles.hourHeader}>
                  {String(hour).padStart(2, "0")}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matrix.months.map((month, mIdx) => (
              <tr key={month}>
                <th scope="row" className={styles.monthLabel}>
                  {month}
                </th>
                {matrix.values[mIdx].map((value, hIdx) => {
                  const ratio = matrix.max <= matrix.min ? 0 : (value - matrix.min) / span;
                  const hour = matrix.hours[hIdx];
                  const label = `${month} ${String(hour).padStart(2, "0")}:00 - ${value.toFixed(1)} ${matrix.unit}`;
                  return (
                    <td
                      key={hour}
                      className={`${styles.cell} ${cellClass(metric, ratio)}`}
                      title={label}
                      aria-label={label}
                      onMouseEnter={() => setHovered({ month, hour, value })}
                    />
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className={styles.readout}>
        <span>
          {hovered
            ? `${hovered.month} at ${String(hovered.hour).padStart(2, "0")}:00: ${hovered.value.toFixed(1)} ${matrix.unit}`
            : "Hover any cell to inspect seasonal hourly magnitude."}
        </span>
        <span className={styles.scale}>
          <span>{matrix.min.toFixed(1)} {matrix.unit}</span>
          <span className={`${styles.swatchBar} ${BAR_CLASS[metric]}`} aria-hidden="true" />
          <span>{matrix.max.toFixed(1)} {matrix.unit}</span>
        </span>
      </div>
    </section>
  );
}
