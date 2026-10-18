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
        Your client projects, recommendations and proposals will live here.
        You can invite verified teammates from Your team after creating the workspace.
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
        <div className="onboarding-upgrade-note">
          <strong>⚡ Upgraded via M-Pesa or Tihada?</strong>
          Once your workspace is created, open <strong>Plan and usage</strong> in the sidebar to review your tier. Our platform team is automatically alerted to verify your payment reference and activate your Pro plan.
        </div>
      </form>
    </section>
  );
}
