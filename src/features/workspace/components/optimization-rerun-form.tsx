"use client";

import { FormWithState } from "@/features/workspace/components/form-with-state";
import { OptimizationControls } from "@/features/workspace/components/optimization-controls";
import { rerunOptimizationStudyAction } from "@/features/decision-platform/actions";
import type { BalancedWeights } from "@/domain/optimizer";

/**
 * Re-run a study from its results page. Submits through the same form
 * vocabulary as the Phase 3 request (objective + balanced weights) plus a
 * hidden source study id; the action derives a new study from the stored
 * problem and redirects to its results page.
 */
export function OptimizationRerunForm({
  studyId,
  objective,
  weights,
}: {
  studyId: string;
  objective: string;
  weights: BalancedWeights;
}) {
  return (
    <FormWithState action={rerunOptimizationStudyAction} className="settings-form">
      {(pending) => (
        <>
          <input type="hidden" name="studyId" value={studyId} />
          <OptimizationControls
            initialObjective={objective}
            initialWeights={weights}
          />
          <button className="primary-button" type="submit" disabled={pending}>
            {pending ? "Starting…" : "Re-run optimization"}
          </button>
        </>
      )}
    </FormWithState>
  );
}
