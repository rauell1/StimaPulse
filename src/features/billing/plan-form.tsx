"use client";
import { useActionState, type ReactNode } from "react";
import type { PlanActionState } from "./actions";
export function PlanForm({ action, children, label, confirmMessage, variant = "primary" }: { action: (state: PlanActionState, form: FormData) => Promise<PlanActionState>; children: ReactNode; label: string; /** Asked before submitting a change that is hard to undo. */ confirmMessage?: string; variant?: "primary" | "secondary" }) {
  const [state, submit, pending] = useActionState(action, {});
  return <form action={submit} className="plan-form" onSubmit={confirmMessage ? (event) => { if (!window.confirm(confirmMessage)) event.preventDefault(); } : undefined}>
    <fieldset disabled={pending}>{children}<button className={variant === "secondary" ? "secondary-button" : "primary-button"} type="submit">{pending ? "Saving..." : label}</button></fieldset>
    {state.error && <p className="auth-error" role="alert">{state.error}</p>}
    {state.success && <p role="status">{state.success}</p>}
  </form>;
}
