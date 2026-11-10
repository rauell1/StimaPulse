"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import type { TariffEvidencePreset } from "./tariff-evidence-fields";
import {
  requestAuthoritativeRunAction,
  cancelRunAction,
  deleteRunAction,
} from "@/features/workspace/run-actions";
import type { ActionState } from "@/features/workspace/schemas";

export function RequestRunButton({ scenarioId, tariffPreset }: { scenarioId: string; tariffPreset?: TariffEvidencePreset | null }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(
    requestAuthoritativeRunAction,
    {},
  );
  const [customBillUrl, setCustomBillUrl] = useState("");
  const today = new Date().toISOString().slice(0, 10);
  const reviewedAt = tariffPreset?.reviewedAt ?? today;
  const effectiveFrom = tariffPreset?.effectiveFrom ?? today;
  const effectiveTo = tariffPreset?.effectiveTo ?? "";
  const sourceUrl = customBillUrl.trim() || tariffPreset?.sourceUrl || "";
  const sourceDescription = tariffPreset?.label ?? "Selected in Design Studio";

  return (
    <form action={action} className="run-request">
      <input type="hidden" name="scenarioId" value={scenarioId} />
      <input type="hidden" name="tariffReviewed" value="on" />
      <input type="hidden" name="tariffReviewedAt" value={reviewedAt} />
      <input type="hidden" name="tariffEffectiveFrom" value={effectiveFrom} />
      <input type="hidden" name="tariffEffectiveTo" value={effectiveTo} />
      {sourceUrl ? <input type="hidden" name="tariffSourceUrl" value={sourceUrl} /> : null}
      <input type="hidden" name="tariffSourceDescription" value={sourceDescription} />

      <div className="run-request-main">
        <button className="primary-button is-prominent" disabled={pending} aria-busy={pending}>
          {pending ? "Calculating 8,760h energy and financial results..." : "Calculate my system"}
        </button>

        <div className="run-request-tariff-banner">
          <span className="run-request-tariff-icon" aria-hidden="true">✓</span>
          <div className="run-request-tariff-info">
            <span className="run-request-tariff-title">
              {tariffPreset?.utility ?? "Electricity tariff"}: <strong>{tariffPreset?.label ?? "Selected in Studio"}</strong>
            </span>
            <span className="run-request-tariff-rate">
              {tariffPreset?.priceSummary ?? "Rates configured in Design Studio"}
            </span>
          </div>
          <Link className="run-request-tariff-edit" href={`/workspace/studio?scenario=${scenarioId}&tab=tariffs`}>
            Edit in Studio
          </Link>
        </div>
      </div>

      <details className="run-request-attach-details">
        <summary>Optional: attach link to a copy of your electricity bill</summary>
        <div className="run-request-attach-body">
          <label className="studio-field">
            <span>Electricity bill link (URL)</span>
            <input
              type="url"
              placeholder="https://..."
              value={customBillUrl}
              onChange={event => setCustomBillUrl(event.target.value)}
            />
          </label>
        </div>
      </details>

      <p className="auth-error" role="alert" aria-live="polite">
        {state.error ?? ""}
      </p>
    </form>
  );
}

export function CancelRunButton({ runId }: { runId: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(
    cancelRunAction,
    {},
  );
  return (
    <form action={action}>
      <input type="hidden" name="runId" value={runId} />
      <button className="danger-button" disabled={pending} aria-busy={pending}>
        {pending ? "Cancelling…" : "Stop calculation"}
      </button>
      <p className="auth-error" role="alert" aria-live="polite">
        {state.error ?? ""}
      </p>
    </form>
  );
}

export function DeleteRunButton({ runId }: { runId: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(
    deleteRunAction,
    {},
  );
  return (
    <form action={action} className="run-delete-form">
      <input type="hidden" name="runId" value={runId} />
      <button
        type="submit"
        className="danger-button is-small"
        disabled={pending}
        aria-busy={pending}
        onClick={(event) => {
          if (!window.confirm("Are you sure you want to delete these saved results?")) {
            event.preventDefault();
          }
        }}
      >
        {pending ? "Deleting…" : "Delete"}
      </button>
      {state.error && (
        <p className="auth-error" role="alert" aria-live="polite">
          {state.error}
        </p>
      )}
    </form>
  );
}
