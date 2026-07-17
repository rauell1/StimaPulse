"use client";

import { useActionState } from "react";
import {
  requestAuthoritativeRunAction,
  cancelRunAction,
} from "@/features/workspace/run-actions";
import type { ActionState } from "@/features/workspace/schemas";

export function RequestRunButton({ scenarioId }: { scenarioId: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(
    requestAuthoritativeRunAction,
    {},
  );
  return (
    <form action={action} className="run-request">
      <input type="hidden" name="scenarioId" value={scenarioId} />
      <button className="primary-button" disabled={pending} aria-busy={pending}>
        {pending ? "Running…" : "Run authoritative calculation"}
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
        {pending ? "Cancelling…" : "Cancel stuck run"}
      </button>
      <p className="auth-error" role="alert" aria-live="polite">
        {state.error ?? ""}
      </p>
    </form>
  );
}
