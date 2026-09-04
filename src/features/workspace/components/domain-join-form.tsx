"use client";

import { useActionState } from "react";
import { joinOrganizationAction } from "@/features/workspace/actions";
import type { ActionState } from "@/features/workspace/schemas";

interface Props {
  organizationId: string;
  organizationName: string;
}

export function DomainJoinForm({ organizationId, organizationName }: Props) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    joinOrganizationAction,
    {},
  );

  return (
    <section className="workspace-onboarding">
      <p className="eyebrow">
        <span /> Team workspace found
      </p>
      <h1>Join {organizationName}</h1>
      <p className="ws-muted">
        Your email domain matches an existing workspace on SafariCharge. Join now to collaborate with your team.
      </p>
      <form action={formAction} className="ws-form">
        <input type="hidden" name="organizationId" value={organizationId} />
        <p className="auth-error" role="alert" aria-live="polite">
          {state.error ?? ""}
        </p>
        <button className="primary-button" disabled={pending} aria-busy={pending}>
          {pending ? "Joining…" : `Join ${organizationName}`}
        </button>
      </form>
    </section>
  );
}
