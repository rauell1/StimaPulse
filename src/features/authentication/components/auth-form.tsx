"use client";

import Link from "next/link";
import { LogoMark } from "@/features/brand/logo";
import { useSearchParams } from "next/navigation";
import { FormEvent, useEffect, useRef, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { resolveSafeInternalPath } from "@/lib/security/redirect";
import {
  parseSignIn,
  parseSignUp,
  PASSWORD_MIN_LENGTH,
} from "@/features/authentication/schemas/credentials";
import {
  isEmailNotVerified,
  normalizeAuthError,
} from "@/features/authentication/lib/auth-errors";

type Mode = "sign-in" | "sign-up";
type View = "credentials" | "verify";

const OTP_LENGTH = 6;
const RESEND_COOLDOWN_SECONDS = 30;

/**
 * Shape of a Better Auth client error. Better Fetch returns errors on the
 * result object (it does not throw for HTTP failures), carrying the HTTP
 * status plus the provider's own code/message.
 */
/**
 * Email/password and Google sign-in, plus an inline email-verification step.
 *
 * Verification is OTP-based (Neon Auth email_verification_method: "otp"): when
 * an account is unverified, sign-in returns 403 and we send a one-time code,
 * then let the user enter it here rather than bouncing them to a dead end.
 * Because auto_sign_in_after_verification is on, a successful verify already
 * establishes a session; we re-assert it with the held credentials to be safe.
 *
 * Responsibilities are split deliberately: input validation lives in
 * schemas/credentials.ts, redirect safety in lib/security/redirect.ts; this
 * component owns form state, submission lifecycle, and accessible feedback.
 */
export function AuthForm({
  registrationsEnabled,
}: {
  registrationsEnabled: boolean;
}) {
  const [mode, setMode] = useState<Mode>("sign-in");
  const [view, setView] = useState<View>("credentials");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const [pendingEmail, setPendingEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [cooldown, setCooldown] = useState(0);
  // Guards the async gap before React re-renders with pending=true, so a
  // double-click cannot fire two authentication requests.
  const inFlight = useRef(false);
  // The password from the credentials step, held only in memory so we can
  // complete sign-in immediately after verification succeeds.
  const heldPassword = useRef("");
  const searchParams = useSearchParams();
  // User-influenced value: only ever follow same-origin paths.
  const destination = resolveSafeInternalPath(searchParams.get("next"));

  // Counts the resend cooldown down to zero, one second at a time.
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  // Strip any legacy sensitive GET parameters (email/password) from the browser URL bar
  useEffect(() => {
    if (typeof window !== "undefined" && window.location.search) {
      const url = new URL(window.location.href);
      if (url.searchParams.has("email") || url.searchParams.has("password")) {
        url.searchParams.delete("email");
        url.searchParams.delete("password");
        const cleanUrl = url.pathname + (url.search ? url.search : "");
        window.history.replaceState({}, "", cleanUrl);
      }
    }
  }, []);

  async function sendVerificationCode(email: string): Promise<boolean> {
    try {
      const result = await authClient.emailOtp.sendVerificationOtp({
        email,
        type: "email-verification",
      });
      if (result.error) {
        setError(
          result.error.message ||
            "We couldn't send a verification code. Please try again shortly.",
        );
        return false;
      }
      setNotice(`We sent a ${OTP_LENGTH}-digit code to ${email}.`);
      setCooldown(RESEND_COOLDOWN_SECONDS);
      return true;
    } catch {
      setError("We couldn't send a verification code. Please try again shortly.");
      return false;
    }
  }

  async function enterVerification(email: string, password: string) {
    heldPassword.current = password;
    setPendingEmail(email);
    setOtp("");
    setError("");
    setNotice("");
    setView("verify");
    await sendVerificationCode(email);
  }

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
      if (mode === "sign-up") {
        const data = parsed.data as {
          email: string;
          password: string;
          name: string;
        };
        const result = await authClient.signUp.email(data);
        if (result.error) {
          setError(
            result.error.message || "Sign-up failed. Please try again.",
          );
          return;
        }
        // Verification is required, so sign-up yields no active session. Send
        // the code from here (rather than relying on verify_email_on_sign_up)
        // so exactly one code is issued regardless of server config.
        await enterVerification(data.email, data.password);
        return;
      }

      const result = await authClient.signIn.email(parsed.data);
      if (result.error) {
        if (isEmailNotVerified(result.error)) {
          await enterVerification(parsed.data.email, parsed.data.password);
          return;
        }
        setError(
          result.error.message || "Authentication failed. Please try again.",
        );
        return;
      }
      // Full navigation (not router.push) so the new session cookie is
      // present on the first server render of the workspace.
      await new Promise((resolve) => setTimeout(resolve, 100));
      window.location.assign(destination);
    } catch (cause) {
      if (mode === "sign-in" && isEmailNotVerified(cause)) {
        await enterVerification(parsed.data.email, parsed.data.password);
      } else {
        const authError = normalizeAuthError(cause);
        setError(
          authError.status || authError.code
            ? "Authentication failed. Please check your email and password."
            : "We couldn't reach the sign-in service. Please try again.",
        );
      }
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  async function handleVerify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const code = otp.trim();
    if (code.length !== OTP_LENGTH) {
      setError(`Enter the ${OTP_LENGTH}-digit code from your email.`);
      return;
    }

    inFlight.current = true;
    setPending(true);
    setError("");
    setNotice("");
    try {
      const verified = await authClient.emailOtp.verifyEmail({
        email: pendingEmail,
        otp: code,
      });
      if (verified.error) {
        setError(
          verified.error.message ||
            "That code is incorrect or has expired. Request a new one.",
        );
        return;
      }
      // auto_sign_in_after_verification establishes a session on verify, but we
      // re-sign-in with the held password so the session is guaranteed before
      // we navigate. A benign failure here still leaves the account verified.
      if (heldPassword.current) {
        await authClient.signIn.email({
          email: pendingEmail,
          password: heldPassword.current,
        });
      }
      heldPassword.current = "";
      window.location.assign(destination);
    } catch {
      setError("We couldn't verify the code. Please try again.");
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  async function resendCode() {
    if (inFlight.current || cooldown > 0) return;
    inFlight.current = true;
    setPending(true);
    setError("");
    setNotice("");
    try {
      await sendVerificationCode(pendingEmail);
    } catch {
      setError("We couldn't send a verification code. Please try again.");
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  function backToCredentials() {
    heldPassword.current = "";
    setView("credentials");
    setOtp("");
    setError("");
    setNotice("");
    setCooldown(0);
  }

  function switchMode() {
    setMode(mode === "sign-in" ? "sign-up" : "sign-in");
    setError("");
    setNotice("");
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

  return (
    <main className="auth-page">
      <section className="auth-panel">
        <Link className="brand" href="/" aria-label="SafariCharge home">
          <LogoMark size={28} />
          <span>SafariCharge</span>
          <small>V2</small>
        </Link>

        {view === "verify" ? (
          <>
            <p className="eyebrow">
              <span /> Confirm your email
            </p>
            <h1>Enter your code.</h1>
            <p className="auth-intro">
              We sent a {OTP_LENGTH}-digit verification code to{" "}
              <strong>{pendingEmail}</strong>. Enter it below to finish signing
              in. Check your spam folder if it does not arrive.
            </p>
            <form onSubmit={handleVerify}>
              <label>
                Verification code
                <input
                  name="otp"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]*"
                  maxLength={OTP_LENGTH}
                  value={otp}
                  onChange={(event) =>
                    setOtp(event.target.value.replace(/\D/g, ""))
                  }
                  autoFocus
                  required
                />
              </label>
              <p className="auth-error" role="alert" aria-live="polite">
                {error}
              </p>
              <p className="auth-success" role="status" aria-live="polite">
                {notice}
              </p>
              <button
                className="primary-button auth-submit"
                disabled={pending}
                aria-busy={pending}
              >
                {pending ? "Please wait…" : "Verify and continue"}
              </button>
            </form>
            <button
              className="auth-switch"
              type="button"
              onClick={resendCode}
              disabled={pending || cooldown > 0}
            >
              {cooldown > 0
                ? `Resend code in ${cooldown}s`
                : "Resend verification code"}
            </button>
            <button
              className="auth-switch"
              type="button"
              onClick={backToCredentials}
            >
              Use a different email
            </button>
          </>
        ) : (
          <>
            <p className="eyebrow">
              <span /> Secure project access
            </p>
            <h1>
              {mode === "sign-in" ? "Welcome back." : "Create your workspace."}
            </h1>
            <p className="auth-intro">
              Plan solar, storage, and charging infrastructure with one clear
              engineering model.
            </p>
            {registrationsEnabled ? (
              <>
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
              </>
            ) : (
              <div className="auth-registration-pause" role="status">
                <strong>New accounts are paused.</strong>
                <p>
                  SafariCharge is preparing for rollout. Existing members can
                  sign in below; everyone else can join the waitlist.
                </p>
                <Link href="/#waitlist">Join the waitlist →</Link>
              </div>
            )}
            <form method="post" onSubmit={handleSubmit} noValidate={false}>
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
              {mode === "sign-in" && (
                <Link className="auth-switch" href="/auth/forgot-password">
                  Forgot your password?
                </Link>
              )}
            </form>
            {registrationsEnabled && (
              <button className="auth-switch" type="button" onClick={switchMode}>
                {mode === "sign-in"
                  ? "New to SafariCharge? Create an account"
                  : "Already have an account? Sign in"}
              </button>
            )}
          </>
        )}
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
