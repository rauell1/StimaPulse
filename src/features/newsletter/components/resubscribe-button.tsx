"use client";

import { useState } from "react";

/**
 * "Changed your mind?" control on the unsubscribe page. Posts the unsubscribe
 * token back to the resubscribe endpoint; the token proves possession, so no
 * confirmation email is required.
 */
export function ResubscribeButton({ token }: { token: string }) {
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">(
    "idle",
  );

  async function resubscribe() {
    if (state === "sending") return;
    setState("sending");
    try {
      const response = await fetch(
        `/api/newsletter/resubscribe?token=${encodeURIComponent(token)}`,
        { method: "POST" },
      );
      setState(response.ok ? "done" : "error");
    } catch {
      setState("error");
    }
  }

  if (state === "done") {
    return (
      <p className="auth-success" role="status">
        You are resubscribed. Welcome back.
      </p>
    );
  }

  return (
    <>
      <button
        className="auth-switch"
        type="button"
        onClick={resubscribe}
        disabled={state === "sending"}
      >
        {state === "sending" ? "Please wait…" : "Changed your mind? Resubscribe"}
      </button>
      {state === "error" && (
        <p className="auth-error" role="alert">
          We couldn&apos;t resubscribe you. The link may have expired.
        </p>
      )}
    </>
  );
}
