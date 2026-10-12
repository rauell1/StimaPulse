/** Driver errors may be wrapped by Drizzle; inspect SQLSTATE without exposing SQL text. */
export function calculationDatabaseCode(error: unknown): string | null {
  for (let depth = 0; error && typeof error === "object" && depth < 8; depth++) {
    if ("code" in error && typeof error.code === "string") return error.code;
    error = "cause" in error ? error.cause : undefined;
  }
  return null;
}
