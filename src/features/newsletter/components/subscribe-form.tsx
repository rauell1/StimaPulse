"use client";

import { FormEvent, useRef, useState } from "react";
import { trackConversion } from "@/features/privacy-consent/engine/track-conversion";

type Status = "idle" | "sending" | "done" | "error";

/**
 * Public newsletter sign-up. Posts to /api/newsletter/subscribe and always
 * routes the user to "check your inbox" on success, since sign-up is double
 * opt-in. Category selection is intentionally omitted here to keep the landing
 * capture frictionless; signed-in users tune categories on their account page.
 */
export function SubscribeForm() {
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState("");
  const inFlight = useRef(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const email = String(
      new FormData(event.currentTarget).get("email") ?? "",
    ).trim();
    if (!email) {
      setStatus("error");
      setMessage("Enter your email address.");
      return;
    }

    inFlight.current = true;
    setStatus("sending");
    setMessage("");
    try {
      const response = await fetch("/api/newsletter/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        setStatus("error");
        setMessage(
          body?.error?.message ?? "Something went wrong. Please try again.",
        );
        return;
      }
      setStatus("done");
      trackConversion("newsletter_signup");
      setMessage("Check your inbox to confirm your subscription.");
    } catch {
      setStatus("error");
      setMessage("We couldn't reach the server. Please try again.");
    } finally {
      inFlight.current = false;
    }
  }

  if (status === "done") {
    return (
      <p className="newsletter-done" role="status" aria-live="polite">
        {message}
      </p>
    );
  }

  return (
    <form className="newsletter-form" onSubmit={handleSubmit} noValidate={false}>
      <label className="visually-hidden" htmlFor="newsletter-email">
        Email address
      </label>
      <input
        id="newsletter-email"
        name="email"
        type="email"
        inputMode="email"
        autoComplete="email"
        placeholder="you@company.com"
        required
      />
      <button
        className="primary-button"
        type="submit"
        disabled={status === "sending"}
        aria-busy={status === "sending"}
      >
        {status === "sending" ? "Subscribing…" : "Subscribe"}
      </button>
      <p
        className="newsletter-error"
        role={status === "error" ? "alert" : undefined}
        aria-live="polite"
      >
        {status === "error" ? message : ""}
      </p>
    </form>
  );
}
