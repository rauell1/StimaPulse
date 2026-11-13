"use client";

import { useActionState } from "react";
import {
  duplicateScenarioAction,
  generateThreeOptionsAction,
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
  const [batchState, generateThree, batchPending] = useActionState<ActionState, FormData>(
    generateThreeOptionsAction,
    {},
  );
  const [delState, remove, delPending] = useActionState<ActionState, FormData>(
    deleteScenarioAction,
    {},
  );

  return (
    <div className="scenario-actions">
      <form action={generateThree}>
        <input type="hidden" name="scenarioId" value={scenarioId} />
        <button type="submit" className="secondary-button" disabled={batchPending} aria-busy={batchPending}>
          {batchPending ? "Generating 3 options..." : "Compare 3 options"}
        </button>
      </form>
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
      {(batchState.error || dupState.error || delState.error) && (
        <p className="auth-error" role="alert" aria-live="polite">
          {batchState.error ?? dupState.error ?? delState.error}
        </p>
      )}
    </div>
  );
}
