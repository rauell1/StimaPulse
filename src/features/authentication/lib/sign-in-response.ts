export interface AuthFailure {
  code?: string;
}

export async function readAuthFailure(response: Response): Promise<AuthFailure> {
  try {
    const payload = (await response.json()) as Record<string, unknown>;
    const nested =
      payload.error && typeof payload.error === "object"
        ? (payload.error as Record<string, unknown>)
        : undefined;
    const code = typeof payload.code === "string" ? payload.code : nested?.code;
    return { code: typeof code === "string" ? code.toUpperCase() : undefined };
  } catch {
    return {};
  }
}

export function authFailureMessage(status: number, failure: AuthFailure): string {
  if (failure.code === "INVALID_ORIGIN") {
    return "Sign-in is not configured for this deployment. Please contact support.";
  }
  if (failure.code === "EMAIL_NOT_VERIFIED" || failure.code === "EMAIL_NOT_CONFIRMED") {
    return "Verify your email before signing in. Use the Verify your email link below to request and enter a code.";
  }
  if (status === 429) return "Too many sign-in attempts. Please try again later.";
  if (status === 503) return "Sign-in is temporarily unavailable. Please try again shortly.";
  return "Incorrect email or password.";
}
