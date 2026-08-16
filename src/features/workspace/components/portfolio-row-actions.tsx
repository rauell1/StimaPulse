"use client";

import { useActionState } from "react";
import { deleteScenarioAction } from "@/features/workspace/scenario-actions";
import type { ActionState } from "@/features/workspace/schemas";

/** Row-level delete for the portfolio table. Stays on /workspace/portfolio. */
export function PortfolioDeleteButton({ scenarioId }: { scenarioId: string }) {
  const [state, remove, pending] = useActionState<ActionState, FormData>(
    deleteScenarioAction,
    {},
  );

  return (
    <form
      action={remove}
      onSubmit={(e) => {
        // Soft delete, but still worth an explicit confirmation.
        if (
          !window.confirm(
            "Delete this project option? Its saved assessments are kept for audit.",
          )
        ) {
          e.preventDefault();
        }
      }}
    >
      <input type="hidden" name="scenarioId" value={scenarioId} />
      <input type="hidden" name="redirectTo" value="/workspace/portfolio" />
      <button
        className="portfolio-delete"
        type="submit"
        disabled={pending}
        aria-busy={pending}
      >
        {pending ? "Deleting…" : "Delete"}
      </button>
      <p className="auth-error" role="alert" aria-live="polite">
        {state.error ?? ""}
      </p>
    </form>
  );
}
