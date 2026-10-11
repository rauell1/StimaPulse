"use client";
import { useActionState, type ReactNode } from "react";
import type { PlanActionState } from "./actions";
export function PlanForm({ action, children, label }: { action: (state: PlanActionState, form: FormData) => Promise<PlanActionState>; children: ReactNode; label: string }) {
  const [state, submit, pending] = useActionState(action, {});
  return <form action={submit} className="plan-form">
    <fieldset disabled={pending}>{children}<button className="primary-button" type="submit">{pending ? "Saving..." : label}</button></fieldset>
    {state.error && <p className="auth-error" role="alert">{state.error}</p>}
    {state.success && <p role="status">{state.success}</p>}
  </form>;
}
