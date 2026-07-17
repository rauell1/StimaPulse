/**
 * Open-redirect protection for user-influenced navigation targets
 * (e.g. a `?next=` parameter or an OAuth callback path).
 */

const DEFAULT_PATH = "/workspace";

/**
 * Returns `candidate` only when it is a same-origin absolute path.
 * Anything else - external URLs, protocol-relative `//host` forms,
 * backslash tricks, or non-path values - falls back to `fallback`.
 */
export function resolveSafeInternalPath(
  candidate: string | null | undefined,
  fallback: string = DEFAULT_PATH,
): string {
  if (!candidate) return fallback;
  // Must be an absolute path within this origin: starts with exactly one "/".
  if (!candidate.startsWith("/") || candidate.startsWith("//")) {
    return fallback;
  }
  // Browsers treat "\" as "/" in URLs; reject to avoid "/\evil.com".
  if (candidate.includes("\\")) return fallback;
  // Reject anything that parses to a different origin than a plain path would.
  try {
    const resolved = new URL(candidate, "http://internal.local");
    if (resolved.origin !== "http://internal.local") return fallback;
    return resolved.pathname + resolved.search + resolved.hash;
  } catch {
    return fallback;
  }
}
