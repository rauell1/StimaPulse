"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { authClient } from "@/lib/auth-client";

type Mode = "sign-in" | "sign-up";

export function AuthForm() {
  const [mode, setMode] = useState<Mode>("sign-in");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email"));
    const password = String(data.get("password"));
    const name = String(data.get("name") || email.split("@")[0]);
    const result = mode === "sign-up"
      ? await authClient.signUp.email({ email, password, name })
      : await authClient.signIn.email({ email, password });

    if (result.error) {
      setError(result.error.message || "Authentication failed. Please try again.");
      setPending(false);
      return;
    }
    window.location.assign("/workspace");
  }

  async function signInWithGoogle() {
    setPending(true);
    setError("");
    const result = await authClient.signIn.social({ provider: "google", callbackURL: "/workspace" });
    if (result.error) {
      setError(result.error.message || "Google sign-in failed.");
      setPending(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-panel">
        <Link className="brand" href="/" aria-label="SafariCharge home">
          <span className="mark" aria-hidden="true"><i /><i /></span>
          <span>SafariCharge</span><small>V2</small>
        </Link>
        <p className="eyebrow"><span /> Secure project access</p>
        <h1>{mode === "sign-in" ? "Welcome back." : "Create your workspace."}</h1>
        <p className="auth-intro">Plan solar, storage, and charging infrastructure with one clear engineering model.</p>
        <button className="oauth-button" type="button" onClick={signInWithGoogle} disabled={pending}>Continue with Google</button>
        <div className="auth-divider"><span>or use email</span></div>
        <form onSubmit={handleSubmit}>
          {mode === "sign-up" && <label>Name<input name="name" autoComplete="name" required /></label>}
          <label>Email<input name="email" type="email" autoComplete="email" required /></label>
          <label>Password<input name="password" type="password" minLength={8} autoComplete={mode === "sign-in" ? "current-password" : "new-password"} required /></label>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button className="primary-button auth-submit" disabled={pending}>{pending ? "Please wait…" : mode === "sign-in" ? "Sign in" : "Create account"}</button>
        </form>
        <button className="auth-switch" type="button" onClick={() => { setMode(mode === "sign-in" ? "sign-up" : "sign-in"); setError(""); }}>
          {mode === "sign-in" ? "New to SafariCharge? Create an account" : "Already have an account? Sign in"}
        </button>
      </section>
      <aside className="auth-aside">
        <p>Built for African energy decisions</p>
        <blockquote>One guided workspace from site demand to an investable system plan.</blockquote>
        <div><span>01</span> Site and demand <i>→</i> <span>02</span> System design <i>→</i> <span>03</span> Decision</div>
      </aside>
    </main>
  );
}
