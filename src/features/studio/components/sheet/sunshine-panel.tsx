"use client";

import { useState, useTransition } from "react";
import { MONTH_NAMES, solarResourceFor } from "@/domain/solar-resource";
import { lookupSolarResourceAction } from "@/features/workspace/run-actions";
import type { PlanDraft } from "@/features/workspace/plan-draft";
import type { LngLat } from "../../geo";
import { KENYA_AVERAGE_SOURCE } from "../../sheet-helpers";
import { resolveStudioSunshineState } from "../../state-machines";
import { Kpi } from "../kpi";

interface Props {
  draft: PlanDraft;
  site: LngLat | null;
  onSunshineChange: (patch: Partial<PlanDraft>) => void;
  countyStatus: { state: "loading" | "failed"; county: string } | null;
}

const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function SunshinePanel({ draft, site, onSunshineChange, countyStatus }: Props) {
  const market = solarResourceFor(draft.countryCode);
  const monthly = draft.monthlyPeakSunHours ?? market.monthlyPeakSunHours;
  const temps = draft.monthlyAmbientTempC ?? market.monthlyAmbientTempC;
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  const annual = monthly.reduce((sum, psh, month) => sum + psh * DAYS[month]!, 0);
  const sunshineMachine = resolveStudioSunshineState(draft, countyStatus);
  const source = sunshineMachine.sourceLabel;
  const best = monthly.indexOf(Math.max(...monthly));
  const worst = monthly.indexOf(Math.min(...monthly));
  const meanTemp = temps.reduce((a, b) => a + b, 0) / temps.length;

  const lookupSiteSatellite = () => {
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
      onSunshineChange({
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
    onSunshineChange({
      monthlyPeakSunHours: next,
      solarSource: "user-input",
      solarDatasetVersion: "manual",
      solarStudy: null,
    });
  };

  return (
    <section
      id="sheet-panel-b"
      className="studio-sheet-panel"
      aria-labelledby="sheet-panel-b-title"
      data-sunshine-phase={sunshineMachine.phase}
    >
      <header className="studio-sheet-panel-head">
        <span className="studio-sheet-letter" aria-hidden="true">B</span>
        <div>
          <h3 id="sheet-panel-b-title">Sunshine</h3>
          <p className="studio-note">
            {sunshineMachine.isLoading
              ? `Loading satellite sunshine record for ${sunshineMachine.countyName} County...`
              : `Source: ${source}`}
          </p>
        </div>
      </header>

      <div className="studio-kpis">
        <Kpi label="Average full sunshine" value={`${(annual / 365).toFixed(1)} h a day`} />
        <Kpi label="Sunniest month" value={`${MONTH_NAMES[best]?.slice(0, 3)} ${monthly[best]?.toFixed(1)} h`} />
        <Kpi label="Least sunny month" value={`${MONTH_NAMES[worst]?.slice(0, 3)} ${monthly[worst]?.toFixed(1)} h`} />
        <Kpi label="Daytime temperature" value={`${meanTemp.toFixed(0)}°C`} />
      </div>

      <div className="studio-actions">
        {!draft.solarSource && (
          <button
            type="button"
            className="studio-button-quiet"
            onClick={() => onSunshineChange({ solarSource: KENYA_AVERAGE_SOURCE })}
          >
            Confirm Kenya average
          </button>
        )}
        <button
          type="button"
          className="studio-button-quiet"
          onClick={() =>
            onSunshineChange({
              monthlyPeakSunHours: null,
              monthlyAmbientTempC: null,
              solarSource: null,
              solarDatasetVersion: null,
              solarIrradianceBasis: "panel-plane",
              solarStudy: null,
            })
          }
        >
          Use county record
        </button>
        {site && (
          <button type="button" className="studio-button-quiet" onClick={lookupSiteSatellite} disabled={pending}>
            {pending ? "Fetching..." : "Use exact site satellite data"}
          </button>
        )}
        {message && <span className="studio-note" role="status">{message}</span>}
      </div>

      <details className="studio-details">
        <summary>Edit monthly sunshine hours (Jan to Dec)</summary>
        <div className="studio-details-body">
          <div className="studio-hour-grid">
            {monthly.map((psh, month) => (
              <label key={month}>
                <span>{MONTH_NAMES[month]?.slice(0, 3)}</span>
                <input
                  type="number"
                  min={0}
                  max={14}
                  step={0.05}
                  value={psh}
                  onChange={event => setMonth(month, Number(event.target.value) || 0)}
                />
              </label>
            ))}
          </div>
        </div>
      </details>
    </section>
  );
}
