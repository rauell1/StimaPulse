export interface AuthClientError {
  status?: number;
  code?: string;
  message?: string;
}

/** Normalize both Better Fetch result errors and errors thrown by auth SDKs. */
export function normalizeAuthError(error: unknown): AuthClientError {
  if (!error || typeof error !== "object") return {};

  const value = error as Record<string, unknown>;
  const nested =
    value.error && typeof value.error === "object"
      ? (value.error as Record<string, unknown>)
      : undefined;

  const status =
    typeof value.status === "number"
      ? value.status
      : typeof nested?.status === "number"
        ? nested.status
        : undefined;
  const code =
    typeof value.code === "string"
      ? value.code
      : typeof nested?.code === "string"
        ? nested.code
        : undefined;
  const message =
    typeof value.message === "string"
      ? value.message
      : typeof nested?.message === "string"
        ? nested.message
        : undefined;

  return { status, code, message };
}

/** Only the provider's explicit code may start the email-verification flow. */
export function isEmailNotVerified(error: unknown): boolean {
  const code = (normalizeAuthError(error).code ?? "").toUpperCase();
  return code === "EMAIL_NOT_VERIFIED" || code === "EMAIL_NOT_CONFIRMED";
}
