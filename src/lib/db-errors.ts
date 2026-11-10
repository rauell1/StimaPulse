/**
 * Driver errors may be wrapped by Drizzle (in `error.cause`) or thrown
 * directly as driver errors (e.g. `NeonDbError` from Neon HTTP `batch()`).
 * Inspect SQLSTATE and constraint names recursively up to 8 levels deep.
 */
export function isUniqueViolation(error: unknown, constraint?: string): boolean {
  if (!error || typeof error !== "object") return false;

  let current: unknown = error;
  for (let depth = 0; current && typeof current === "object" && depth < 8; depth++) {
    const err = current as {
      code?: string;
      constraint?: string;
      detail?: string;
      message?: string;
      cause?: unknown;
    };

    const hasCode = err.code === "23505" || (typeof err.message === "string" && err.message.includes("23505"));
    if (hasCode) {
      if (!constraint) return true;
      if (err.constraint === constraint) return true;
      if (typeof err.detail === "string" && err.detail.includes(constraint)) return true;
      if (typeof err.message === "string" && err.message.includes(constraint)) return true;
    }

    if (constraint) {
      if (err.constraint === constraint) return true;
      if (typeof err.detail === "string" && err.detail.includes(constraint)) return true;
      if (typeof err.message === "string" && err.message.includes(constraint)) return true;
    }

    current = err.cause;
  }

  if (error instanceof Error) {
    if (constraint && error.message.includes(constraint)) return true;
    if (!constraint && error.message.includes("23505")) return true;
  }

  return false;
}
