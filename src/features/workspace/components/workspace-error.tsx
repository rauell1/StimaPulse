"use client";

import Link from "next/link";
import { useEffect, useId } from "react";
import { describeError, reportClientError, supportReference } from "@/lib/observability/client-error-report";

/**
 * Error panel for a workspace page. It replaces only the page, so the
 * sidebar and header stay usable, and "Try again" re-fetches the page's
 * server data through the boundary's retry().
 */
export function WorkspaceError({ error, retry, area, title = "This page could not be loaded." }: {
  error: unknown;
  retry: () => void;
  /** The section name shown above the heading, e.g. "Projects". */
  area: string;
  title?: string;
}) {
  const headingId = useId();
  useEffect(() => reportClientError(error), [error]);
  const reference = supportReference(describeError(error).digest);

  return (
    <main>
      <section className="settings-card workspace-error" role="alert" aria-labelledby={headingId}>
        <p className="eyebrow"><span /> {area}</p>
        <h1 id={headingId}>{title}</h1>
        <p>Your saved work has not been changed. Try again, and if the problem continues, report it with the reference below.</p>
        {reference && <p className="workspace-error-reference">Reference: {reference}</p>}
        <div className="workspace-error-actions">
          <button type="button" className="primary-button" onClick={() => retry()}>Try again</button>
          <Link className="text-link" href={`/workspace/support${reference ? `?reference=${encodeURIComponent(reference)}` : ""}`}>Report a problem</Link>
          <Link className="text-link" href="/workspace">Workspace home</Link>
        </div>
      </section>
    </main>
  );
}
