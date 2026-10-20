/**
 * Drizzle wraps driver errors; the Postgres error code/constraint live on
 * `error.cause` (verified against @neondatabase/serverless on 2026-07-17).
 */
export function isUniqueViolation(error: unknown, constraint: string): boolean {
  if (!(error instanceof Error) || !error.cause) return false;
  const cause = error.cause as { code?: string; constraint?: string };
  return cause.code === "23505" && cause.constraint === constraint;
}
