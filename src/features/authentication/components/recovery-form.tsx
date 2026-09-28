"use client";

import Link from "next/link";
import { Analytics } from "@vercel/analytics/next";
import { FormEvent, useEffect, useRef, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { parseRecoveryEmail, parseResetPassword, PASSWORD_MIN_LENGTH } from "@/features/authentication/schemas/credentials";
import { LogoMark } from "@/features/brand/logo";

function AuthShell({ children }: { children: React.ReactNode }) {
  return <main className="auth-page auth-page-single"><section className="auth-panel">
    <Link className="brand" href="/" aria-label="StimaPulse home"><LogoMark size={28} /><span>StimaPulse</span></Link>
    {children}
  </section></main>;
}

export function ForgotPasswordForm() {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const parsed = parseRecoveryEmail(Object.fromEntries(new FormData(event.currentTarget)));
    if (!parsed.data) return setError(parsed.error ?? "Enter a valid email address.");
    inFlight.current = true; setPending(true); setError("");
    try {
      const result = await authClient.requestPasswordReset({ email: parsed.data.email, redirectTo: "/auth/reset-password" });
      if (result.error) return setError("The recovery service is unavailable. Please try again.");
      setMessage("If an account exists for that address, a reset link has been sent.");
    } catch { setError("The recovery service is unavailable. Please try again."); }
    finally { inFlight.current = false; setPending(false); }
  }

  return <AuthShell>
    <p className="eyebrow"><span /> Account recovery</p><h1>Reset your password.</h1>
    <p className="auth-intro">Enter the email address used for your account.</p>
    <form method="post" onSubmit={submit}>
      <label>Email<input name="email" type="email" autoComplete="email" required /></label>
      <p className="auth-error" role="alert" aria-live="polite">{error}</p>
      <p className="auth-success" role="status" aria-live="polite">{message}</p>
      <button className="primary-button auth-submit" disabled={pending} aria-busy={pending}>{pending ? "Sending..." : "Send reset link"}</button>
    </form>
    <Link className="auth-switch" href="/auth/sign-in">Return to sign in</Link>
  </AuthShell>;
}

export function ResetPasswordForm({ token }: { token: string | null }) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState(token ? "" : "This reset link is missing its token.");
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || inFlight.current) return;
    const parsed = parseResetPassword(Object.fromEntries(new FormData(event.currentTarget)));
    if (!parsed.data) return setError(parsed.error ?? "Check the form and try again.");
    inFlight.current = true; setPending(true); setError("");
    try {
      const result = await authClient.resetPassword({ newPassword: parsed.data.password, token });
      if (result.error) return setError(result.error.message || "This reset link is invalid or expired.");
      setMessage("Your password has been reset. You can now sign in.");
    } catch { setError("The recovery service is unavailable. Please try again."); }
    finally { inFlight.current = false; setPending(false); }
  }
  return <AuthShell>
    <p className="eyebrow"><span /> Account recovery</p><h1>Choose a new password.</h1>
    <form method="post" onSubmit={submit}>
      <label>New password<input name="password" type="password" autoComplete="new-password" minLength={PASSWORD_MIN_LENGTH} required /></label>
      <label>Confirm password<input name="confirmPassword" type="password" autoComplete="new-password" minLength={PASSWORD_MIN_LENGTH} required /></label>
      <p className="auth-error" role="alert" aria-live="polite">{error}</p>
      <p className="auth-success" role="status" aria-live="polite">{message}</p>
      <button className="primary-button auth-submit" disabled={pending || !token} aria-busy={pending}>{pending ? "Resetting..." : "Reset password"}</button>
    </form>
    <Link className="auth-switch" href="/auth/sign-in">Return to sign in</Link>
  </AuthShell>;
}

type SessionRecord = { id: string; token: string; expiresAt: Date; ipAddress?: string | null; userAgent?: string | null };

export function EmailVerificationForm() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  async function send() {
    if (inFlight.current) return;
    const parsed = parseRecoveryEmail({ email });
    if (!parsed.data) return setError("Enter a valid email address.");
    inFlight.current = true; setPending(true); setError(""); setMessage("");
    try {
      const result = await authClient.emailOtp.sendVerificationOtp({ email: parsed.data.email, type: "email-verification" });
      if (result.error) return setError("Unable to send a verification code. Please try again.");
      setMessage("If the account needs verification, a code has been sent. Use the newest code in your inbox.");
    } catch { setError("The verification service is unavailable. Please try again."); }
    finally { inFlight.current = false; setPending(false); }
  }
  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const parsed = parseRecoveryEmail({ email });
    if (!parsed.data || !/^\d{6}$/.test(code)) return setError("Enter your email and the six-digit code.");
    inFlight.current = true; setPending(true); setError(""); setMessage("");
    try {
      const result = await authClient.emailOtp.verifyEmail({ email: parsed.data.email, otp: code });
      if (result.error) return setError("This verification code is invalid or expired. Request a new code.");
      setMessage("Email verified. You can now sign in.");
    } catch { setError("The verification service is unavailable. Please try again."); }
    finally { inFlight.current = false; setPending(false); }
  }
  return <AuthShell>
    <p className="eyebrow"><span /> Account verification</p><h1>Verify your email.</h1>
    <form onSubmit={verify}>
      <label>Email<input type="email" autoComplete="email" value={email} onChange={event => { setEmail(event.target.value); setCode(""); setMessage(""); }} required /></label>
      <button type="button" onClick={send} disabled={pending}>Send verification code</button>
      <label>Verification code<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={event => setCode(event.target.value)} required /></label>
      <p className="auth-error" role="alert" aria-live="polite">{error}</p>
      <p className="auth-success" role="status" aria-live="polite">{message}</p>
      <button className="primary-button auth-submit" disabled={pending} aria-busy={pending}>{pending ? "Please wait..." : "Verify email"}</button>
    </form>
    <Link className="auth-switch" href="/auth/sign-in">Return to sign in</Link>
  </AuthShell>;
}

export function VerificationControl({ email, verified }: { email: string; verified: boolean }) {
  const [status, setStatus] = useState(""); const [pending, setPending] = useState(false);
  if (verified) return <p className="account-status account-status-ok">Email verified</p>;
  async function resend() { setPending(true); setStatus(""); try { const result = await authClient.emailOtp.sendVerificationOtp({ email, type: "email-verification" }); setStatus(result.error ? "Unable to send verification code." : "Verification code sent. Open email verification to enter it."); } catch { setStatus("Unable to send verification code."); } finally { setPending(false); } }
  return <div className="account-warning"><p>Your email address is not verified.</p><button type="button" onClick={resend} disabled={pending}>{pending ? "Sending..." : "Resend verification code"}</button><Link href="/auth/verify-email">Open email verification</Link><p role="status" aria-live="polite">{status}</p></div>;
}

export function SessionManager() {
  const [sessions, setSessions] = useState<SessionRecord[]>([]); const [status, setStatus] = useState("Loading sessions...");
  async function load() { try { const result = await authClient.listSessions(); if (result.error) return setStatus(result.error.message || "Unable to load sessions."); setSessions(result.data ?? []); setStatus(""); } catch { setStatus("Unable to load sessions."); } }
  // The initial provider fetch intentionally hydrates client-only session state.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, []);
  async function revoke(token: string) { const result = await authClient.revokeSession({ token }); if (result.error) return setStatus(result.error.message || "Unable to revoke session."); await load(); }
  async function revokeOthers() { const result = await authClient.revokeOtherSessions(); if (result.error) return setStatus(result.error.message || "Unable to sign out other sessions."); setStatus("Other sessions have been signed out."); await load(); }
  async function revokeAll() { const result = await authClient.revokeSessions(); if (result.error) return setStatus(result.error.message || "Unable to sign out all sessions.");
    // Discard cached authenticated content after revoking every session.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/auth/sign-in");
  }
  return <section className="ws-card account-sessions"><h2>Active sessions</h2><p>Review devices with access to your account and revoke anything you do not recognize.</p><p role="status" aria-live="polite">{status}</p><ul>{sessions.map((session) => <li key={session.id}><div><strong>{session.userAgent || "Unknown browser"}</strong><span>{session.ipAddress || "IP unavailable"} | expires {new Date(session.expiresAt).toLocaleDateString()}</span></div><button type="button" onClick={() => revoke(session.token)}>Revoke</button></li>)}</ul><div className="account-actions"><button type="button" onClick={revokeOthers}>Sign out other sessions</button><button type="button" onClick={revokeAll}>Sign out everywhere</button></div></section>;
}

type Consent = "accepted" | "rejected" | null;
const CONSENT_KEY = "StimaPulse-analytics-consent-v1";
export function ConsentAnalytics() {
  const [consent, setConsent] = useState<Consent>(null); const [ready, setReady] = useState(false);
  // Consent is client-only browser state and cannot be read during SSR.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setConsent(localStorage.getItem(CONSENT_KEY) as Consent); setReady(true); }, []);
  function choose(value: Exclude<Consent, null>) { localStorage.setItem(CONSENT_KEY, value); setConsent(value); }
  if (!ready) return null;
  return <>{consent === "accepted" && <Analytics />}{consent === null && <aside className="consent-banner" aria-labelledby="simple-consent-title" aria-describedby="simple-consent-description"><div className="consent-banner-copy"><strong id="simple-consent-title">Your privacy choices</strong><p id="simple-consent-description">We use essential cookies to keep accounts secure. With your permission, we also use analytics to understand and improve StimaPulse. You can refuse optional analytics without affecting the service. See our <Link href="/privacy">privacy notice</Link> and <Link href="/cookie-policy">cookie policy</Link>.</p></div><div className="consent-banner-actions"><button className="consent-secondary" type="button" onClick={() => choose("rejected")}>Essential only</button><button className="primary-button" type="button" onClick={() => choose("accepted")}>Allow analytics</button></div></aside>}</>;
}
