"use client";

import { TariffEvidenceFields, type TariffEvidencePreset } from "./tariff-evidence-fields";
import { useActionState } from "react";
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
  return (
    <form action={action} className="run-request">
      <input type="hidden" name="scenarioId" value={scenarioId} />
      <TariffEvidenceFields preset={tariffPreset} changeTariffHref={`/workspace/projects/${scenarioId}/assessment`} />
      <button className="primary-button" disabled={pending} aria-busy={pending}>
        {pending ? "Preparing your results…" : "Calculate my system"}
      </button>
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
    <form action={action} style={{ display: "inline-block" }}>
      <input type="hidden" name="runId" value={runId} />
      <button
        type="submit"
        className="danger-button"
        style={{ padding: "4px 12px", fontSize: "12px", borderRadius: "20px" }}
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
