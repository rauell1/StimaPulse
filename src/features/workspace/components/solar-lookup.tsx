"use client";

import { useActionState } from "react";
import {
  lookupSolarResourceAction,
  type SolarLookupState,
} from "@/features/workspace/run-actions";

/**
 * NASA POWER lookup for the site step. On success the caller applies the
 * value to the draft; on failure the manual value stays untouched and the
 * degradation is stated in plain words.
 */
export function SolarLookup({
  onResult,
}: {
  onResult: (peakSunHours: number, source: string) => void;
}) {
  const [state, action, pending] = useActionState<SolarLookupState, FormData>(
    async (previous, formData) => {
      const result = await lookupSolarResourceAction(previous, formData);
      if (result.peakSunHours !== undefined && result.source) {
        onResult(result.peakSunHours, result.source);
      }
      return result;
    },
    {},
  );

  return (
    <form action={action} className="solar-lookup">
      <div className="solar-lookup-fields">
        <label>
          Latitude
          <input name="latitude" type="number" step="0.0001" min={-90} max={90} placeholder="-1.2921" />
        </label>
        <label>
          Longitude
          <input name="longitude" type="number" step="0.0001" min={-180} max={180} placeholder="36.8219" />
        </label>
        <button className="oauth-button" disabled={pending} aria-busy={pending}>
          {pending ? "Fetching…" : "Fetch from NASA POWER"}
        </button>
      </div>
      {state.error && (
        <p className="auth-error" role="alert">
          {state.error}
        </p>
      )}
      {state.peakSunHours !== undefined && !state.error && (
        <p className="plan-step-note" role="status">
          Applied {state.peakSunHours} kWh/m²/day from {state.source}.
        </p>
      )}
    </form>
  );
}
