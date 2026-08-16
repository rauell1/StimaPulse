"use client";

import { useActionState } from "react";
import { resubmitMarketDataAction } from "@/features/decision-platform/actions";
import type { ActionState } from "@/features/workspace/schemas";

export interface MarketDataResubmitRecord {
  id: string;
  utility: string | null;
  currency: string | null;
  version: string;
  effectiveFrom: string;
  sourceUrl: string;
  sourceTitle: string;
  value: string;
  /** Rejection reason recorded by the reviewer, if any. */
  notes: string;
}

/** Edit the fields that matter and restart the review loop (rejected -> in-review). */
export function MarketDataResubmitForm({
  record,
}: {
  record: MarketDataResubmitRecord;
}) {
  const [state, resubmit, pending] = useActionState<ActionState, FormData>(
    resubmitMarketDataAction,
    {},
  );

  return (
    <form action={resubmit} className="settings-form record-resubmit-form">
      <input type="hidden" name="id" value={record.id} />
      {record.notes ? (
        <p className="record-rejection-reason" role="note">
          <strong>Why it was rejected:</strong> {record.notes}
        </p>
      ) : null}
      <label>Value<input name="value" defaultValue={record.value} required /></label>
      <label>Effective from<input name="effectiveFrom" type="date" defaultValue={record.effectiveFrom} required /></label>
      <label>Source title<input name="sourceTitle" defaultValue={record.sourceTitle} required /></label>
      <label>Source URL<input name="sourceUrl" type="url" defaultValue={record.sourceUrl} required /></label>
      <label>Utility<input name="utility" defaultValue={record.utility ?? ""} placeholder="Utility or regulator" /></label>
      <label>Currency<input name="currency" maxLength={3} defaultValue={record.currency ?? ""} placeholder="KES" /></label>
      <button className="primary-button" type="submit" disabled={pending}>
        {pending ? "Resubmitting…" : "Resubmit for review"}
      </button>
      {state.error ? (
        <p className="auth-error settings-form-error" role="alert" aria-live="polite">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
