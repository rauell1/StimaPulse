"use client";

import { useActionState } from "react";
import {
  approveMarketDataAction,
  rejectMarketDataAction,
} from "@/features/decision-platform/actions";
import type { ActionState } from "@/features/workspace/schemas";

/** Approve / reject controls for an in-review market data record row. */
export function MarketDataReviewControls({ recordId }: { recordId: string }) {
  const [approveState, approve, approvePending] = useActionState<
    ActionState,
    FormData
  >(approveMarketDataAction, {});
  const [rejectState, reject, rejectPending] = useActionState<
    ActionState,
    FormData
  >(rejectMarketDataAction, {});

  return (
    <span className="review-controls">
      <form action={approve}>
        <input type="hidden" name="id" value={recordId} />
        <button
          className="review-approve"
          type="submit"
          disabled={approvePending || rejectPending}
          aria-busy={approvePending}
        >
          {approvePending ? "Approving…" : "Approve"}
        </button>
      </form>
      <details className="review-reject-panel">
        <summary>Reject</summary>
        <form
          action={reject}
          className="review-reject-form"
          onSubmit={(e) => {
            const notes = new FormData(e.currentTarget).get("notes");
            if (
              !notes &&
              !window.confirm("Reject this market data record without a reason?")
            ) {
              e.preventDefault();
            }
          }}
        >
          <input type="hidden" name="id" value={recordId} />
          <label>
            Reason for rejection
            <textarea
              name="notes"
              rows={2}
              maxLength={500}
              placeholder="What needs to change before resubmission?"
            />
          </label>
          <button
            className="review-reject"
            type="submit"
            disabled={rejectPending || approvePending}
            aria-busy={rejectPending}
          >
            {rejectPending ? "Rejecting…" : "Confirm rejection"}
          </button>
        </form>
      </details>
      {(approveState.error ?? rejectState.error) ? (
        <p className="auth-error review-controls-error" role="alert" aria-live="polite">
          {approveState.error ?? rejectState.error}
        </p>
      ) : null}
    </span>
  );
}
