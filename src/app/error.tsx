"use client";

import Link from "next/link";
import { useEffect } from "react";
import { PublicShell } from "@/features/marketing/components/public-shell";
import { describeError, reportClientError, supportReference } from "@/lib/observability/client-error-report";

/**
 * Route-level error boundary.
 *
 * Server-component errors arrive redacted with a digest - we show the
 * digest only. Client-side errors carry their real message (it is already
 * visible in the browser console), so showing it costs nothing and makes
 * field reports actionable. Every error is also beaconed to
 * /api/client-error so production client crashes reach server logs.
 */
export default function RouteError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => reportClientError(error), [error]);

  const { digest, message } = describeError(error);
  // A digest means a server-side error (message is redacted by Next).
  const detail = digest ? `Reference: ${digest}` : message ? `Detail: ${message.slice(0, 300)}` : "";
  const reference = supportReference(digest);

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
          {/* retry() re-fetches the failed segment rather than re-rendering it with the same server data. */}
          <button className="primary-button" type="button" onClick={() => retry()}>
            Try again
          </button>
          <Link className="text-link" href={`/workspace/support${reference ? `?reference=${encodeURIComponent(reference)}` : ""}`}>Report a problem</Link>
          <Link className="text-link" href="/">
            Back to home
          </Link>
        </div>
      </div>
    </PublicShell>
  );
}
