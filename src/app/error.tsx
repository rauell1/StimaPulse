"use client";

import Link from "next/link";
import { useEffect } from "react";

/**
 * Route-level error boundary. Shows a user-safe message — never the error
 * detail, which may contain internals — and offers a retry.
 */
export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // The digest correlates with the server-side log entry for this error.
    console.error("route error", { digest: error.digest });
  }, [error]);

  return (
    <main className="shell fault-page">
      <p className="eyebrow">
        <span /> Something went wrong
      </p>
      <h1>We hit an unexpected problem.</h1>
      <p className="fault-detail">
        Your work is not lost. Try again, or return to the home page.
        {error.digest ? ` Reference: ${error.digest}` : ""}
      </p>
      <div className="fault-actions">
        <button className="primary-button" onClick={reset}>
          Try again
        </button>
        <Link className="text-link" href="/">
          Back to home
        </Link>
      </div>
    </main>
  );
}
