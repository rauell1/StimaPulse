"use client";
import { useActionState } from "react";
import { notifyAccessAction, revokeAccessAction } from "./actions";
export function NotificationForm({ email, direct = false, sent = false }: { email?: string; direct?: boolean; sent?: boolean }) {
  const [state, action, pending] = useActionState(notifyAccessAction, {});
  const confirmMessage = direct ? "Email a private invitation to this address now?" : email ? `Email a setup link to ${email} now?` : "Email a setup link to every confirmed person who has no organization yet? People already notified are skipped.";
  return <form action={action} className={direct ? "ws-form" : email ? undefined : "ws-form"} onSubmit={(event) => { if (!window.confirm(confirmMessage)) event.preventDefault(); }}>
    <input type="hidden" name="scope" value={direct || email ? "single" : "bulk"} />
    {direct ? <label>Email address<input name="email" type="email" required placeholder="customer@example.com" /></label> : email ? <input type="hidden" name="email" value={email} /> : null}
    <button className={email ? "secondary-button" : "primary-button"} disabled={pending}>{pending ? "Sending…" : email ? sent ? "Resend setup link" : "Send setup link" : direct ? "Send private invitation" : "Notify confirmed users"}</button>
    {state.message && <p role="status" className="field-hint">{state.message}</p>}
    {state.error && <p role="alert" className="auth-error">{state.error}</p>}
  </form>;
}

export function RevokeForm({ email }: { email: string }) {
  const [state, action, pending] = useActionState(revokeAccessAction, {});
  return <form action={action} onSubmit={(event) => { if (!window.confirm(`Revoke the invitation for ${email}? Their link stops working.`)) event.preventDefault(); }}>
    <input type="hidden" name="email" value={email} />
    <button className="secondary-button" disabled={pending}>{pending ? "Revoking…" : "Revoke invitation"}</button>
    {state.message && <p role="status" className="field-hint">{state.message}</p>}
    {state.error && <p role="alert" className="auth-error">{state.error}</p>}
  </form>;
}
