"use client";
import { useState, type FormEvent } from "react";
import { SignupTerms, type SignupAcceptance } from "@/features/legal/signup-terms";
import Link from "next/link";
import { LogoMark } from "@/features/brand/logo";
import { PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH } from "@/features/authentication/schemas/credentials";
import { resolveSafeInternalPath } from "@/lib/security/redirect";

export function InviteForm({ publicRegistration = false }: { publicRegistration?: boolean }) {
  const [documentRevision, setDocumentRevision] = useState(0);
  const [legal, setLegal] = useState<SignupAcceptance | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [complete, setComplete] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (!legal?.termsAccepted || !legal.privacyAcknowledged) { setError("Review the current terms and privacy notice before registering."); return; }
    const token = window.location.hash.slice(1);
    if (!publicRegistration && !/^[a-f0-9]{64}$/.test(token)) { setError("Open the private link in your invitation email, or ask for a new invitation."); return; }
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setPending(true); setError("");
    try {
      const response = await fetch(publicRegistration ? "/api/auth/sign-up/email" : "/api/invitations/accept", {
        method: "POST", headers: { "Content-Type": "application/json" },
        credentials: "same-origin", body: JSON.stringify({ ...values, ...(publicRegistration ? {} : { token }), legalAcceptance: legal }),
      });
      const result = await response.json();
      if (response.status === 409) {
        setLegal(null); setDocumentRevision(value => value + 1);
        setError("The documents changed. Review the refreshed versions and confirm your choices again."); return;
      }
      if (!response.ok) { setError(typeof result.error === "string" ? result.error : result.error?.message ?? "Account setup did not finish. Please try again."); return; }
      window.history.replaceState(null, "", publicRegistration ? "/auth/register" : "/auth/invite");
      setComplete(true);
    } catch { setError("We could not finish account setup. Check your email or ask for a new invitation."); }
    finally { setPending(false); }
  }
  const nextParam = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("next") : null;
  const safeNext = resolveSafeInternalPath(nextParam);
  const signInHref = `/auth/sign-in?next=${encodeURIComponent(safeNext)}`;

  return <main id="main-content" tabIndex={-1} className="auth-page"><section className="auth-panel">
    <Link className="brand" href="/"><LogoMark size={28} /><span>StimaPulse</span></Link>
    <h1>{complete ? "Your account is ready." : "Welcome to StimaPulse."}</h1>
    {complete ? <><p>Check your inbox for any email verification instructions, then sign in to name your organization and start your first system assessment.</p><Link className="primary-button" href={signInHref}>Continue to my workspace</Link></> : <>
      <p className="auth-intro">{publicRegistration ? "Create your account, then set up your organization and plan your system." : "Create your account using the email address that received this invitation. Next, you can set up your organization and plan your system."}</p>
      <form onSubmit={submit}>
        <label>Your name<input name="name" autoComplete="name" required maxLength={120} /></label>
        <label>Email<input name="email" type="email" autoComplete="email" required /></label>
        <label>Choose a password<input name="password" type="password" autoComplete="new-password" required minLength={PASSWORD_MIN_LENGTH} maxLength={PASSWORD_MAX_LENGTH} /></label>
        <SignupTerms key={documentRevision} onChange={setLegal} />
        <p className="auth-error" role="alert">{error}</p>
        <button className="primary-button auth-submit" disabled={pending || !legal?.termsAccepted || !legal.privacyAcknowledged}>{pending ? "Setting up…" : "Create my account"}</button>
      </form>
      <p className="auth-signup-line">Already have an account? <Link href={signInHref}>Sign in</Link>.</p>
    </>}
  </section><aside className="auth-aside"><p>Energy decisions, made simple</p><blockquote>Your organization. Your projects. <em>One clear plan.</em></blockquote></aside></main>;
}
