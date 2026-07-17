"use client";

import { useActionState } from "react";
import { createOrganizationAction } from "@/features/workspace/actions";
import type { ActionState } from "@/features/workspace/schemas";

export function OnboardingForm() {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    createOrganizationAction,
    {},
  );

  return (
    <section className="workspace-onboarding">
      <p className="eyebrow">
        <span /> Set up your workspace
      </p>
      <h1>Name your organization.</h1>
      <p className="ws-muted">
        Sites, scenarios, and calculation history belong to an organization,
        so teammates can join later without re-parenting your work.
      </p>
      <form action={formAction} className="ws-form">
        <label>
          Organization name
          <input
            name="name"
            required
            maxLength={200}
            placeholder="e.g. Kijani Energy"
            autoComplete="organization"
          />
        </label>
        <p className="auth-error" role="alert" aria-live="polite">
          {state.error ?? ""}
        </p>
        <button className="primary-button" disabled={pending} aria-busy={pending}>
          {pending ? "Creating…" : "Create organization"}
        </button>
      </form>
    </section>
  );
}
