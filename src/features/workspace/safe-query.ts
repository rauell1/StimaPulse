import "server-only";
import { logger } from "@/lib/observability/logger";

/**
 * Wraps page-level database reads so transient failures (DNS blips,
 * connection resets) render a degraded state instead of tripping the
 * route error boundary. Mutations deliberately do NOT use this - a write
 * must fail loudly, never half-succeed quietly.
 */

export type SafeResult<T> = { ok: true; data: T } | { ok: false };

export async function safeQuery<T>(
  label: string,
  fn: () => Promise<T>,
): Promise<SafeResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (error) {
    logger.error(`workspace query failed: ${label}`, {
      reason: error instanceof Error ? error.message : "unknown",
    });
    return { ok: false };
  }
}
