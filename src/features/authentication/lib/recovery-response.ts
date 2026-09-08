type AuthError = {
  code?: string;
  message?: string;
};

/**
 * Keep provider details out of recovery screens while still distinguishing an
 * invalid email link from a service failure the user can retry.
 */
export function recoveryFailureMessage(
  error: AuthError | null | undefined,
  fallback: string,
): string {
  const code = error?.code?.toUpperCase();

  if (code === "INVALID_TOKEN" || code === "TOKEN_EXPIRED") {
    return "This reset link is invalid or expired. Request a new one and try again.";
  }

  return fallback;
}

export function firstSearchParam(
  value: string | string[] | undefined,
): string | null {
  if (Array.isArray(value)) return value[0] || null;
  return value || null;
}
