"use client";

import { useActionState, useState } from "react";
import { createSiteAction } from "@/features/workspace/actions";
import { SUPPORTED_MARKETS, type ActionState } from "@/features/workspace/schemas";

export function NewSiteForm() {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    createSiteAction,
    {},
  );
  const [countryCode, setCountryCode] = useState<string>("KE");
  const market = SUPPORTED_MARKETS.find((m) => m.countryCode === countryCode);

  return (
    <form action={formAction} className="ws-form ws-form-row">
      <label>
        Site name
        <input name="name" required maxLength={200} placeholder="e.g. Nairobi HQ" />
      </label>
      <label>
        Market
        <select
          name="countryCode"
          value={countryCode}
          onChange={(event) => setCountryCode(event.target.value)}
        >
          {SUPPORTED_MARKETS.map((m) => (
            <option key={m.countryCode} value={m.countryCode}>
              {m.label}
            </option>
          ))}
        </select>
      </label>
      {/* Time zone follows the chosen market; kept as a field so multi-zone
          countries can be supported without a schema change. */}
      <input type="hidden" name="timezone" value={market?.timezone ?? ""} />
      <p className="auth-error" role="alert" aria-live="polite">
        {state.error ?? ""}
      </p>
      <button className="primary-button" disabled={pending} aria-busy={pending}>
        {pending ? "Creating…" : "Add site"}
      </button>
    </form>
  );
}
