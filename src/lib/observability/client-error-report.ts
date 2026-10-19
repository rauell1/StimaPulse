/** What an error boundary needs from a thrown value, which may not be an Error. */
export function describeError(error: unknown): { digest: string | null; message: string | null; stack: string | null } {
  if (!(error instanceof Error)) return { digest: null, message: typeof error === "string" ? error : null, stack: null };
  const digest = "digest" in error && typeof error.digest === "string" ? error.digest : null;
  return { digest, message: error.message || null, stack: error.stack ?? null };
}

/** A digest safe to put in a support link. */
export function supportReference(digest: string | null): string | null {
  return digest && /^[a-zA-Z0-9_-]{1,100}$/.test(digest) ? digest : null;
}

/**
 * Beacons a redacted report to /api/client-error so production client
 * crashes reach server logs. Server-component errors arrive with only a
 * digest; client errors carry their message, already visible in the console.
 */
export function reportClientError(error: unknown): void {
  const { digest, message, stack } = describeError(error);
  console.error("route error", { digest, message });
  try {
    const body = JSON.stringify({
      digest,
      message: message?.slice(0, 500) ?? null,
      stackTop: stack?.split("\n").slice(0, 3).join(" | ") ?? null,
      path: window.location.pathname,
    });
    if (!navigator.sendBeacon?.("/api/client-error", body)) {
      void fetch("/api/client-error", { method: "POST", body, keepalive: true });
    }
  } catch {
    // Reporting must never cause a second failure.
  }
}
