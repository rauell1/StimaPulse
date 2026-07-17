"use client";

import { useActionState } from "react";
import { claimV1DataAction } from "@/features/workspace/claim-actions";
import type { ActionState } from "@/features/workspace/schemas";

export function V1ClaimCard() {
  const [state, action, pending] = useActionState<ActionState, FormData>(
    claimV1DataAction,
    {},
  );
  return (
    <section className="ws-card v1-claim" aria-label="SafariCharge V1 data found">
      <h2>Your SafariCharge V1 data is ready.</h2>
      <p className="ws-muted">
        We found projects imported from SafariCharge V1 that belong to your
        verified email address. Claim them to make them your workspace —
        imported results are labeled historical and are kept read-only
        alongside anything new you plan.
      </p>
      <form action={action}>
        <button className="primary-button" disabled={pending} aria-busy={pending}>
          {pending ? "Claiming…" : "Claim my V1 data"}
        </button>
      </form>
      <p className="auth-error" role="alert" aria-live="polite">
        {state.error ?? ""}
      </p>
    </section>
  );
}
