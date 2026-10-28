"use client";

import { useState, useTransition } from "react";
import { MONTH_NAMES, solarResourceFor } from "@/domain/solar-resource";
import { lookupSolarResourceAction } from "@/features/workspace/run-actions";
import type { PlanDraft } from "@/features/workspace/plan-draft";
import type { LngLat } from "../geo";

interface Props {
  draft: PlanDraft;
  site: LngLat | null;
  onDraftChange: (patch: Partial<PlanDraft>) => void;
}

/** Monthly sunshine at the site: market climatology, a NASA POWER lookup, or manual values. */
export function SolarResourceCard({ draft, site, onDraftChange }: Props) {
  const market = solarResourceFor(draft.countryCode);
  const monthly = draft.monthlyPeakSunHours ?? market.monthlyPeakSunHours;
  const temps = draft.monthlyAmbientTempC ?? market.monthlyAmbientTempC;
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const annual = monthly.reduce((sum, psh, month) => sum + psh * DAYS[month], 0);
  const max = Math.max(7, ...monthly);
  const source = draft.solarSource ?? "StimaPulse market climatology";

  const lookup = () => {
    if (!site) return;
    const form = new FormData();
    form.set("latitude", site[1].toFixed(5));
    form.set("longitude", site[0].toFixed(5));
    form.set("provider", "nasa");
    startTransition(async () => {
      const result = await lookupSolarResourceAction({}, form);
      if (result.error || !result.monthlyPeakSunHours || !result.source) {
        setMessage(result.error ?? "The NASA POWER lookup returned no data. The current values are unchanged.");
        return;
      }
      setMessage(result.note ?? `Loaded ${result.source}.`);
      onDraftChange({
        monthlyPeakSunHours: result.monthlyPeakSunHours,
        monthlyAmbientTempC: result.monthlyAmbientTempC ?? draft.monthlyAmbientTempC,
        solarSource: result.source,
        solarDatasetVersion: result.datasetVersion ?? null,
        solarIrradianceBasis: result.provider === "google" ? "panel-plane" : "horizontal",
        solarStudy: null,
      });
    });
  };

  const setMonth = (month: number, value: number) => {
    const next = [...monthly];
    next[month] = Math.min(14, Math.max(0, value));
    onDraftChange({ monthlyPeakSunHours: next, solarSource: "user-input", solarDatasetVersion: "manual", solarStudy: null });
  };

  return (
    <div className="studio-stack">
      <p className="studio-answer">
        The site gets about <strong>{(annual / 365).toFixed(1)} hours of full sunshine a day</strong> on average:
        {" "}most in {MONTH_NAMES[monthly.indexOf(Math.max(...monthly))]}, least in {MONTH_NAMES[monthly.indexOf(Math.min(...monthly))]}.
      </p>
      <figure className="studio-chart">
        <svg viewBox="0 0 720 220" role="img" aria-label={`Monthly peak sun hours from ${source}`}>
          {monthly.map((psh, month) => {
            const h = (psh / max) * 160;
            return (
              <g key={month}>
                <rect x={30 + month * 56} y={180 - h} width={40} height={h} rx={3} className="studio-solar-bar" />
                <text x={50 + month * 56} y={172 - h} textAnchor="middle" className="studio-axis">{psh.toFixed(1)}</text>
                <text x={50 + month * 56} y={200} textAnchor="middle" className="studio-axis">{MONTH_NAMES[month].slice(0, 3)}</text>
                <text x={50 + month * 56} y={214} textAnchor="middle" className="studio-axis studio-axis-muted">{temps[month].toFixed(0)}°C</text>
              </g>
            );
          })}
        </svg>
        <figcaption>Hours of full sunshine per day (peak sun hours) and daytime temperature, by month. Source: {source}.</figcaption>
      </figure>
      <div className="studio-actions">
        <button type="button" className="studio-button" onClick={lookup} disabled={!site || pending}>
          {pending ? "Fetching satellite data..." : "Use NASA satellite data for this site"}
        </button>
        <button type="button" className="studio-button-quiet" onClick={() => onDraftChange({ monthlyPeakSunHours: null, monthlyAmbientTempC: null, solarSource: null, solarDatasetVersion: null, solarIrradianceBasis: "panel-plane", solarStudy: null })}>
          Use typical Kenya sunshine
        </button>
        {!site && <span className="studio-note">Draw the site in step 1 to use satellite data for it.</span>}
        {message && <span className="studio-note" role="status">{message}</span>}
      </div>
      <details className="studio-details">
        <summary>Enter monthly values yourself</summary>
        <p className="studio-note">{draft.solarIrradianceBasis === "horizontal" ? "Satellite values are for flat ground; we tilt them to the panels." : "Values are for the panel surface."} Annual total {Math.round(annual).toLocaleString("en-KE")} kWh/m².</p>
        <div className="studio-hour-grid">
          {monthly.map((psh, month) => (
            <label key={month}>
              <span>{MONTH_NAMES[month].slice(0, 3)}</span>
              <input type="number" min={0} max={14} step={0.05} value={psh} onChange={event => setMonth(month, Number(event.target.value) || 0)} />
            </label>
          ))}
        </div>
      </details>
    </div>
  );
}

const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function Kpi({ label, value, tone }: { label: string; value: string; tone?: "good" | "warn" | "bad" }) {
  return (
    <div className="studio-kpi" data-tone={tone}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
