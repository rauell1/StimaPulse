import type { PreviewInputs, PreviewResult } from "@/domain/schema";
import { MONTH_NAMES } from "@/domain/solar-resource";

export type HeatmapMetric = "solar" | "import" | "soc" | "curtailed";

export interface HeatmapMatrix {
  metric: HeatmapMetric;
  unit: string;
  title: string;
  subtitle: string;
  months: string[];
  hours: number[];
  /** 12 rows (Jan..Dec) x 24 columns (hour 0..23) */
  values: number[][];
  min: number;
  max: number;
}

const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const METRIC_META: Record<
  HeatmapMetric,
  { unit: string; title: string; subtitle: string }
> = {
  solar: {
    unit: "kW",
    title: "Solar AC generation (24h x 12 months)",
    subtitle: "Seasonal hourly solar AC output scaled from saved monthly yields and hourly shape.",
  },
  import: {
    unit: "kW",
    title: "Grid import power (24h x 12 months)",
    subtitle: "Seasonal grid draw peaking during evening tariff windows or low-insolation months.",
  },
  soc: {
    unit: "%",
    title: "Battery state of charge (24h x 12 months)",
    subtitle: "Estimated diurnal battery charge state accounting for seasonal solar availability.",
  },
  curtailed: {
    unit: "kW",
    title: "Curtailed solar power (24h x 12 months)",
    subtitle: "Midday surplus exceeding load, battery charge rate, and export cap.",
  },
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function buildDispatchHeatmap(
  inputs: PreviewInputs,
  outputs: PreviewResult,
  metric: HeatmapMetric,
): HeatmapMatrix {
  const meta = METRIC_META[metric];
  const hours = outputs.hours.map((h) => h.hour);
  const annualMonths = outputs.annual?.months;
  const monthlyPsh = inputs.solarResource.monthlyPeakSunHours;
  const basePsh = Math.max(0.1, inputs.solarResource.peakSunHours);
  const shadeMatrix = inputs.solarResource.shadeFactorByMonthHour;
  const values: number[][] = [];

  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;

  for (let m = 0; m < 12; m++) {
    const days = MONTH_DAYS[m];
    const mSummary = annualMonths?.[m];
    const solarScale =
      mSummary && outputs.dispatch.solarKwhDay > 0.001
        ? mSummary.solarKwh / (days * outputs.dispatch.solarKwhDay)
        : monthlyPsh?.[m] !== undefined
          ? monthlyPsh[m] / basePsh
          : 1;

    const importScale =
      mSummary && outputs.dispatch.gridImportKwhDay > 0.001
        ? mSummary.gridImportKwh / (days * outputs.dispatch.gridImportKwhDay)
        : 1;

    const curtailScale =
      mSummary && outputs.dispatch.curtailedKwhDay > 0.001
        ? mSummary.curtailedKwh / (days * outputs.dispatch.curtailedKwhDay)
        : 1;

    const row: number[] = [];
    for (let h = 0; h < outputs.hours.length; h++) {
      const hourData = outputs.hours[h];
      const shadeFactor = shadeMatrix?.[m]?.[h] ?? 1;
      let cell = 0;

      if (metric === "solar") {
        cell = round2(Math.max(0, hourData.solarAcKw * solarScale * shadeFactor));
      } else if (metric === "import") {
        if (outputs.dispatch.gridImportKwhDay > 0.001) {
          cell = round2(Math.max(0, hourData.gridImportKw * importScale));
        } else if (mSummary) {
          // Spread seasonal net deficit when representative day had zero import.
          const extraImportPerHour = Math.max(0, mSummary.gridImportKwh / (days * 24));
          cell = round2(extraImportPerHour);
        }
      } else if (metric === "soc") {
        const baseSocPct = hourData.socFrac * 100;
        const reservePct = inputs.battery.reserveFrac * 100;
        const delta = (solarScale - 1) * 12;
        cell = round2(clamp(baseSocPct + (hourData.solarAcKw > 0.05 ? delta : delta * 0.5), reservePct, 100));
      } else {
        cell = round2(Math.max(0, hourData.curtailedKw * curtailScale));
      }

      row.push(cell);
      if (cell < min) min = cell;
      if (cell > max) max = cell;
    }
    values.push(row);
  }

  return {
    metric,
    unit: meta.unit,
    title: meta.title,
    subtitle: meta.subtitle,
    months: MONTH_NAMES.map((name) => name.slice(0, 3)),
    hours,
    values,
    min: Number.isFinite(min) ? min : 0,
    max: Number.isFinite(max) ? max : 0,
  };
}
