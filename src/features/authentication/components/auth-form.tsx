"use client";

import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { LogoMark } from "@/features/brand/logo";
import { parseSignIn, PASSWORD_MIN_LENGTH } from "@/features/authentication/schemas/credentials";
import { authFailureMessage, readAuthFailure } from "@/features/authentication/lib/sign-in-response";
import { resolveSafeInternalPath } from "@/lib/security/redirect";
import { WaitlistForm } from "@/features/waitlist/components/waitlist-form";

/** Minimal existing-member sign-in. Neon Auth remains the identity/session owner. */
export function AuthForm({ registrationsEnabled = false }: { registrationsEnabled?: boolean }) {
  const [view, setView] = useState<"signin" | "waitlist">("signin");
  const [error, setError] = useState("");
  const [verificationRequired, setVerificationRequired] = useState(false);
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  const searchParams = useSearchParams();
  const destination = resolveSafeInternalPath(searchParams.get("next") ?? searchParams.get("callbackUrl"));
  const isQuickQuoteTarget = destination.startsWith("/workspace/quick-sizing");
  const isPlanTarget = destination.startsWith("/workspace/plan");

  const heading = isQuickQuoteTarget
    ? "Sign in to see your quote."
    : isPlanTarget
      ? "Sign in to start your assessment."
      : "Welcome back.";

  const introText = isQuickQuoteTarget
    ? "Sign in to view your equipment bill of materials and turnkey budget."
    : isPlanTarget
      ? "Sign in to run an engineering assessment and client proposal."
      : "Plan solar, backup and EV charging, then compare supplier quotes.";

  // Already signed in: go straight on. The auth client loads after first paint to keep this page light.
  useEffect(() => {
    let cancelled = false;
    import("@/lib/auth-client")
      .then(({ authClient }) => authClient.getSession())
      .then((result) => { if (!cancelled && result?.data?.user) window.location.replace(destination); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [destination]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;

    const parsed = parseSignIn(Object.fromEntries(new FormData(event.currentTarget)));
    if (parsed.error || !parsed.data) {
      setError(parsed.error ?? "Check the form and try again.");
      return;
    }

    inFlight.current = true;
    setPending(true);
    setError("");
    setVerificationRequired(false);

    try {
      const response = await fetch("/api/auth/sign-in/email", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      if (!response.ok) {
        const failure = await readAuthFailure(response);
        setVerificationRequired(failure.code === "EMAIL_NOT_VERIFIED" || failure.code === "EMAIL_NOT_CONFIRMED");
        setError(authFailureMessage(response.status, failure));
        return;
      }

      // A full navigation makes the freshly issued HttpOnly session cookie
      // available to the first server render of the protected workspace.
      window.location.replace(destination);
    } catch {
      setError("We couldn't reach the sign-in service. Please try again.");
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return (
    <main id="main-content" tabIndex={-1} className="auth-page">
      <section className="auth-panel">
        <div className="auth-panel-top">
          <Link className="brand" href="/" aria-label="StimaPulse home">
            <LogoMark size={28} />
            <span>StimaPulse</span>
          </Link>
          <Link className="auth-back-link" href="/">
            <span aria-hidden="true">←</span> Back to website
          </Link>
        </div>

        <p className="eyebrow"><span /> Secure project access</p>
        <h1>{heading}</h1>
        <p className="auth-intro">
          {introText}
        </p>

        {view === "waitlist" ? (
          <div className="auth-waitlist">
            <p className="auth-registration-note">
              New accounts are paused while StimaPulse prepares for rollout.
              Join the waitlist and we will email you when a place opens.
            </p>
            <WaitlistForm />
            <button type="button" className="auth-switch" onClick={() => setView("signin")}>
              <span aria-hidden="true">←</span> Back to sign in
            </button>
          </div>
        ) : (<form onSubmit={handleSubmit}>
          <label>
            Email
            <input name="email" type="email" autoComplete="email" inputMode="email" required />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              minLength={PASSWORD_MIN_LENGTH}
              autoComplete="current-password"
              required
            />
          </label>
          <p className="auth-error" role="alert" aria-live="polite">{error}</p>
          {verificationRequired && <Link className="secondary-button auth-switch" href="/auth/verify-email">Verify email or enter code</Link>}
          <button
            className="primary-button auth-submit"
            type="submit"
            disabled={pending}
            aria-busy={pending}
          >
            {pending ? "Signing in…" : "Sign in"}
          </button>
          <Link className="auth-switch" href="/auth/forgot-password">
            Forgot your password?
          </Link>
          <p className="auth-signup-line">
            No account?{" "}
            {registrationsEnabled ? (
              <Link href={destination !== "/workspace" ? `/auth/register?next=${encodeURIComponent(destination)}` : "/auth/register"}>
                Create an account
              </Link>
            ) : <button type="button" className="link-button" onClick={() => setView("waitlist")}>
              Join the waitlist
            </button>}
          </p>
          <p className="auth-help-line">
            Need to verify your email?{" "}
            <Link href="/auth/verify-email">Verify email or enter code</Link>
          </p>
        </form>)}
      </section>

      <aside className="auth-aside">
        <p>Energy decisions, made simple</p>
        <blockquote>
          From your electricity bill to the right system, and a fair comparison of supplier quotes.
        </blockquote>
        <div>
          <span>01</span> Your bill <i>→</i> <span>02</span> Your plan <i>→</i>{" "}
          <span>03</span> The right supplier
        </div>
      </aside>
    </main>
  );
}
