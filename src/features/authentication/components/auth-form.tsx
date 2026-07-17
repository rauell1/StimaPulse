"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FormEvent, useRef, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { resolveSafeInternalPath } from "@/lib/security/redirect";
import {
  parseSignIn,
  parseSignUp,
  PASSWORD_MIN_LENGTH,
} from "@/features/authentication/schemas/credentials";

type Mode = "sign-in" | "sign-up";

/**
 * Email/password and Google sign-in.
 *
 * Responsibilities are split deliberately: input validation lives in
 * schemas/credentials.ts, redirect safety in lib/security/redirect.ts; this
 * component owns form state, submission lifecycle, and accessible feedback.
 */
export function AuthForm() {
  const [mode, setMode] = useState<Mode>("sign-in");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  // Guards the async gap before React re-renders with pending=true, so a
  // double-click cannot fire two authentication requests.
  const inFlight = useRef(false);
  const searchParams = useSearchParams();
  // User-influenced value: only ever follow same-origin paths.
  const destination = resolveSafeInternalPath(searchParams.get("next"));

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;

    const raw = Object.fromEntries(new FormData(event.currentTarget));
    const parsed = mode === "sign-up" ? parseSignUp(raw) : parseSignIn(raw);
    if (parsed.error || !parsed.data) {
      setError(parsed.error ?? "Check the form and try again.");
      return;
    }

    inFlight.current = true;
    setPending(true);
    setError("");
    try {
      const result =
        mode === "sign-up"
          ? await authClient.signUp.email(
              parsed.data as { email: string; password: string; name: string },
            )
          : await authClient.signIn.email(parsed.data);
      if (result.error) {
        setError(
          result.error.message || "Authentication failed. Please try again.",
        );
        return;
      }
      // Full navigation (not router.push) so the new session cookie is
      // present on the first server render of the workspace.
      window.location.assign(destination);
    } catch {
      setError("We couldn't reach the sign-in service. Please try again.");
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  async function signInWithGoogle() {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError("");
    try {
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL: destination,
      });
      if (result.error) {
        setError(result.error.message || "Google sign-in failed.");
        setPending(false);
      }
      // On success the browser navigates to the provider; keep pending on.
    } catch {
      setError("We couldn't reach Google sign-in. Please try again.");
      setPending(false);
    } finally {
      inFlight.current = false;
    }
  }

  function switchMode() {
    setMode(mode === "sign-in" ? "sign-up" : "sign-in");
    setError("");
  }

  return (
    <main className="auth-page">
      <section className="auth-panel">
        <Link className="brand" href="/" aria-label="SafariCharge home">
          <span className="mark" aria-hidden="true">
            <i />
            <i />
          </span>
          <span>SafariCharge</span>
          <small>V2</small>
        </Link>
        <p className="eyebrow">
          <span /> Secure project access
        </p>
        <h1>{mode === "sign-in" ? "Welcome back." : "Create your workspace."}</h1>
        <p className="auth-intro">
          Plan solar, storage, and charging infrastructure with one clear
          engineering model.
        </p>
        <button
          className="oauth-button"
          type="button"
          onClick={signInWithGoogle}
          disabled={pending}
        >
          Continue with Google
        </button>
        <div className="auth-divider">
          <span>or use email</span>
        </div>
        <form onSubmit={handleSubmit} noValidate={false}>
          {mode === "sign-up" && (
            <label>
              Name
              <input name="name" autoComplete="name" required />
            </label>
          )}
          <label>
            Email
            <input
              name="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              required
            />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              minLength={PASSWORD_MIN_LENGTH}
              autoComplete={
                mode === "sign-in" ? "current-password" : "new-password"
              }
              required
            />
          </label>
          {/* aria-live region is always mounted so screen readers announce
              errors that appear after submission. */}
          <p className="auth-error" role="alert" aria-live="polite">
            {error}
          </p>
          <button
            className="primary-button auth-submit"
            disabled={pending}
            aria-busy={pending}
          >
            {pending
              ? "Please wait…"
              : mode === "sign-in"
                ? "Sign in"
                : "Create account"}
          </button>
          {mode === "sign-in" && <Link className="auth-switch" href="/auth/forgot-password">Forgot your password?</Link>}
        </form>
        <button className="auth-switch" type="button" onClick={switchMode}>
          {mode === "sign-in"
            ? "New to SafariCharge? Create an account"
            : "Already have an account? Sign in"}
        </button>
      </section>
      <aside className="auth-aside">
        <p>Built for African energy decisions</p>
        <blockquote>
          One guided workspace from site demand to an investable system plan.
        </blockquote>
        <div>
          <span>01</span> Site and demand <i>→</i> <span>02</span> System
          design <i>→</i> <span>03</span> Decision
        </div>
      </aside>
    </main>
  );
}
