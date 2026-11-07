"use client";

import { useActionState } from "react";
import {
  duplicateScenarioAction,
  deleteScenarioAction,
} from "@/features/workspace/scenario-actions";
import type { ActionState } from "@/features/workspace/schemas";

export function ScenarioActions({
  scenarioId,
  canDelete,
}: {
  scenarioId: string;
  canDelete: boolean;
}) {
  const [dupState, duplicate, dupPending] = useActionState<ActionState, FormData>(
    duplicateScenarioAction,
    {},
  );
  const [delState, remove, delPending] = useActionState<ActionState, FormData>(
    deleteScenarioAction,
    {},
  );

  return (
    <div className="scenario-actions">
      <details className="doc-more scenario-more">
        <summary className="secondary-button">
          More
        </summary>
        <div className="doc-more-menu scenario-more-menu">
          <form action={duplicate}>
            <input type="hidden" name="scenarioId" value={scenarioId} />
            <button type="submit" className="scenario-menu-item" disabled={dupPending} aria-busy={dupPending}>
              {dupPending ? "Duplicating…" : "Duplicate option"}
            </button>
          </form>
          {canDelete && (
            <form
              action={remove}
              onSubmit={(e) => {
                // Soft delete, but still worth an explicit confirmation.
                if (!window.confirm("Delete this scenario? Its runs are kept for audit.")) {
                  e.preventDefault();
                }
              }}
            >
              <input type="hidden" name="scenarioId" value={scenarioId} />
              <button type="submit" className="scenario-menu-item is-danger" disabled={delPending} aria-busy={delPending}>
                {delPending ? "Deleting…" : "Delete option"}
              </button>
            </form>
          )}
        </div>
      </details>
      {(dupState.error || delState.error) && (
        <p className="auth-error" role="alert" aria-live="polite">
          {dupState.error ?? delState.error}
        </p>
      )}
    </div>
  );
}
