"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { LogoMark } from "@/features/brand/logo";
import { PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH } from "@/features/authentication/schemas/credentials";

export function InviteForm() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [complete, setComplete] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const token = window.location.hash.slice(1);
    if (!/^[a-f0-9]{64}$/.test(token)) { setError("Open the private link in your invitation email, or ask for a new invitation."); return; }
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setPending(true); setError("");
    try {
      const response = await fetch("/api/invitations/accept", {
        method: "POST", headers: { "Content-Type": "application/json" },
        credentials: "same-origin", body: JSON.stringify({ ...values, token }),
      });
      const result = await response.json();
      if (!response.ok) { setError(typeof result.error === "string" ? result.error : "Account setup did not finish. Please try again."); return; }
      window.history.replaceState(null, "", "/auth/invite");
      setComplete(true);
    } catch { setError("We could not finish account setup. Check your email or ask for a new invitation."); }
    finally { setPending(false); }
  }
  return <main className="auth-page"><section className="auth-panel">
    <Link className="brand" href="/"><LogoMark size={28} /><span>StimaPulse</span></Link>
    <h1>{complete ? "Your account is ready." : "Welcome to StimaPulse."}</h1>
    {complete ? <><p>Check your inbox for any email verification instructions, then sign in to name your organization and start your first system assessment.</p><Link className="primary-button" href="/auth/sign-in?next=%2Fworkspace">Continue to my workspace</Link></> : <>
      <p className="auth-intro">Create your account using the email address that received this invitation. Next, you can set up your organization and plan your system.</p>
      <form onSubmit={submit}>
        <label>Your name<input name="name" autoComplete="name" required maxLength={120} /></label>
        <label>Email<input name="email" type="email" autoComplete="email" required /></label>
        <label>Choose a password<input name="password" type="password" autoComplete="new-password" required minLength={PASSWORD_MIN_LENGTH} maxLength={PASSWORD_MAX_LENGTH} /></label>
        <p className="auth-error" role="alert">{error}</p>
        <button className="primary-button auth-submit" disabled={pending}>{pending ? "Setting up…" : "Create my account"}</button>
      </form>
      <p>Already have an account? <Link href="/auth/sign-in?next=%2Fworkspace">Sign in</Link>.</p>
    </>}
  </section><aside className="auth-aside"><blockquote>Your organization. Your projects. One clear plan.</blockquote></aside></main>;
}
