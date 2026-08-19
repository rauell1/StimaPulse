"use client";

import { useActionState } from "react";
import { deleteSiteAction } from "@/features/workspace/actions";
import type { ActionState } from "@/features/workspace/schemas";

export function SiteDeleteButton({ siteId }: { siteId: string }) {
  const [state, remove, pending] = useActionState<ActionState, FormData>(
    deleteSiteAction,
    {},
  );

  return (
    <form
      action={remove}
      onSubmit={(e) => {
        if (!window.confirm("Delete this project? All associated options and assessments will also be removed from view.")) {
          e.preventDefault();
        }
      }}
      className="inline-delete-form"
    >
      <input type="hidden" name="siteId" value={siteId} />
      <button
        className="text-link"
        style={{ color: "#a52d2d", border: 0, background: "none", cursor: "pointer", padding: 0 }}
        type="submit"
        disabled={pending}
        aria-busy={pending}
      >
        {pending ? "Deleting…" : "Delete project"}
      </button>
      {state.error && (
        <p className="auth-error" role="alert" aria-live="polite" style={{ marginTop: "4px" }}>
          {state.error}
        </p>
      )}
    </form>
  );
}
