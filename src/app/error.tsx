"use client";

import Link from "next/link";
import { useEffect } from "react";
import { PublicShell } from "@/features/marketing/components/public-shell";

/**
 * Route-level error boundary.
 *
 * Server-component errors arrive redacted with a digest - we show the
 * digest only. Client-side errors carry their real message (it is already
 * visible in the browser console), so showing it costs nothing and makes
 * field reports actionable. Every error is also beaconed to
 * /api/client-error so production client crashes reach server logs.
 */
export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("route error", { digest: error.digest, message: error.message });
    try {
      const body = JSON.stringify({
        digest: error.digest ?? null,
        message: error.message?.slice(0, 500) ?? null,
        stackTop: error.stack?.split("\n").slice(0, 3).join(" | ") ?? null,
        path: window.location.pathname,
      });
      if (!navigator.sendBeacon?.("/api/client-error", body)) {
        void fetch("/api/client-error", { method: "POST", body, keepalive: true });
      }
    } catch {
      // Reporting must never cause a second failure.
    }
  }, [error]);

  // A digest means a server-side error (message is redacted by Next).
  const detail = error.digest
    ? `Reference: ${error.digest}`
    : error.message
      ? `Detail: ${error.message.slice(0, 300)}`
      : "";

  return (
    <PublicShell>
      <div className="shell fault-page">
        <p className="eyebrow">
          <span /> Something went wrong
        </p>
        <h1>We hit an unexpected problem.</h1>
        <p className="fault-detail">
          Your work is not lost. Try again, or return to the home page. If the
          problem repeats, quote the reference below when you contact us.
        </p>
        {detail && <p className="fault-detail fault-ref">{detail}</p>}
        <div className="fault-actions">
          <button className="primary-button" type="button" onClick={reset}>
            Try again
          </button>
          <Link className="text-link" href={`/workspace/support${error.digest && /^[a-zA-Z0-9_-]{1,100}$/.test(error.digest) ? `?reference=${encodeURIComponent(error.digest)}` : ""}`}>Report a problem</Link>
          <Link className="text-link" href="/">
            Back to home
          </Link>
        </div>
      </div>
    </PublicShell>
  );
}
