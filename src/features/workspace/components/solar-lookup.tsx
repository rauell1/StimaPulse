"use client";

import { useState } from "react";
import { useActionState } from "react";
import {
  lookupSolarResourceAction,
  type SolarLookupState,
} from "@/features/workspace/run-actions";

export interface SolarLookupResult {
  latitude: number;
  longitude: number;
  irradianceBasis: "horizontal" | "panel-plane";
  peakSunHours: number;
  source: string;
  datasetVersion: string;
  monthlyPeakSunHours: number[];
  monthlyAmbientTempC?: number[];
  panelCount?: number;
  roofAreaM2?: number;
  annualProductionKwh?: number;
}

/**
 * Measured solar data lookup for the site step. NASA POWER is the always-on
 * provider; the Google Solar API (buildingInsights, rooftop layout) is
 * offered when the deployment configures a key. On success the caller
 * applies the measured seasonal profile to the draft; on failure the manual
 * value stays untouched and the degradation is stated in plain words.
 */
export function SolarLookup({
  onResult,
  googleAvailable = false,
  eeaRestricted = false,
}: {
  onResult: (result: SolarLookupResult) => void;
  googleAvailable?: boolean;
  eeaRestricted?: boolean;
}) {
  const [provider, setProvider] = useState<"nasa" | "google">("nasa");
  const [state, action, pending] = useActionState<SolarLookupState, FormData>(
    async (previous, formData) => {
      const result = await lookupSolarResourceAction(previous, formData);
      if (
        result.peakSunHours !== undefined &&
        result.source &&
        result.monthlyPeakSunHours
      ) {
        onResult({
          latitude: Number(formData.get("latitude")),
          longitude: Number(formData.get("longitude")),
          irradianceBasis: result.provider === "google" ? "panel-plane" : "horizontal",
          peakSunHours: result.peakSunHours,
          source: result.source,
          datasetVersion: result.datasetVersion ?? "",
          monthlyPeakSunHours: result.monthlyPeakSunHours,
          monthlyAmbientTempC: result.monthlyAmbientTempC,
          panelCount: result.panelCount,
          roofAreaM2: result.roofAreaM2,
          annualProductionKwh: result.annualProductionKwh,
        });
      }
      return result;
    },
    {},
  );

  const range =
    state.monthlyPeakSunHours && state.monthlyPeakSunHours.length === 12
      ? `${Math.min(...state.monthlyPeakSunHours).toFixed(1)}-${Math.max(...state.monthlyPeakSunHours).toFixed(1)}`
      : null;

  return (
    <form action={action} className="solar-lookup">
      <div className="solar-lookup-fields">
        <label>
          <span className="field-name">Latitude</span>
          <input name="latitude" type="number" step="0.0001" min={-90} max={90} placeholder="-1.2921" />
        </label>
        <label>
          <span className="field-name">Longitude</span>
          <input name="longitude" type="number" step="0.0001" min={-180} max={180} placeholder="36.8219" />
        </label>
        {googleAvailable && (
          <label>
            <span className="field-name">Data source</span>
            <select
              name="provider"
              value={provider}
              onChange={(e) => setProvider(e.target.value as "nasa" | "google")}
            >
              <option value="nasa">NASA POWER</option>
              <option value="google">Google Solar API</option>
            </select>
          </label>
        )}
        <button className="oauth-button" disabled={pending} aria-busy={pending}>
          {pending
            ? "Fetching…"
            : googleAvailable
              ? "Fetch solar data"
              : "Fetch from NASA POWER"}
        </button>
      </div>
      {provider === "google" && eeaRestricted && (
        <p className="plan-step-note eea-notice" role="note">
          This deployment&apos;s Google billing account is EEA-based: the Solar
          API returns reduced content under Google&apos;s EEA terms (8 July
          2025). Rooftop layout data may be missing; NASA POWER remains the
          fallback.
        </p>
      )}
      {state.error && (
        <p className="auth-error" role="alert">
          {state.error}
        </p>
      )}
      {state.peakSunHours !== undefined && !state.error && (
        <p className="plan-step-note" role="status">
          Applied the location-based seasonal estimate
          {range ? ` (${range} kWh/m²/day across the year)` : ""} from
          {state.source}.
          {state.panelCount ? ` Roof supports about ${state.panelCount} panels.` : ""}
          {state.annualProductionKwh ? ` Estimated yield ${state.annualProductionKwh.toLocaleString("en")} kWh/yr.` : ""}
          {state.note ? ` ${state.note}` : ""}
        </p>
      )}
    </form>
  );
}
