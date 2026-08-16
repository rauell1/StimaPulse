"use client";

import { useActionState } from "react";
import type { ActionState } from "@/features/workspace/schemas";

/**
 * Row-level delete for decision-platform records. Posts the record id to the
 * given server action; the form stays on the decisions page and the action's
 * error (if any) is shown as a small popover under the button.
 */
export function RecordDeleteButton({
  action,
  recordId,
  confirmMessage,
}: {
  action: (previous: ActionState, formData: FormData) => Promise<ActionState>;
  recordId: string;
  confirmMessage: string;
}) {
  const [state, remove, pending] = useActionState<ActionState, FormData>(
    action,
    {},
  );

  return (
    <form
      className="record-delete-form"
      action={remove}
      onSubmit={(e) => {
        if (!window.confirm(confirmMessage)) {
          e.preventDefault();
        }
      }}
    >
      <input type="hidden" name="id" value={recordId} />
      <button
        className="record-delete"
        type="submit"
        disabled={pending}
        aria-busy={pending}
      >
        {pending ? "Deleting…" : "Delete"}
      </button>
      {state.error ? (
        <p className="auth-error" role="alert" aria-live="polite">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
