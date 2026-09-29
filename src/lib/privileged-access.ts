import "server-only";
import { isSuperAdmin } from "@/lib/admin";
import { db } from "@/db";
import { platformAuditEvents } from "@/db/schema";
import { logger } from "@/lib/observability/logger";

/**
 * Privileged platform mutations need a verified allowlisted identity AND a
 * recent sign-in. The auth provider (Neon Auth SDK 0.4.2/0.5.0) exposes no
 * two-factor plugin, so this is a re-authentication control, not MFA.
 */
export const PRIVILEGED_REAUTH_MAX_AGE_MS = 30 * 60 * 1000;

export type PrivilegedDenial = "unauthenticated" | "not_admin" | "email_unverified" | "reauthentication_required";

type SessionLike = {
  user?: { id?: string; email?: string | null; emailVerified?: boolean | null } | null;
  session?: { createdAt?: Date | string | null } | null;
} | null | undefined;

export class PrivilegedAccessError extends Error {
  constructor(readonly reason: PrivilegedDenial) {
    super(reason === "reauthentication_required"
      ? "Sign out and sign in again to confirm your identity before this administrative change."
      : "Unauthorized");
  }
}

export function privilegedDenial(session: SessionLike, now = Date.now()): PrivilegedDenial | null {
  if (!session?.user?.id) return "unauthenticated";
  if (!isSuperAdmin(session.user.email)) return "not_admin";
  if (session.user.emailVerified !== true) return "email_unverified";
  const signedInAt = session.session?.createdAt ? new Date(session.session.createdAt).getTime() : Number.NaN;
  // Unknown sign-in time fails closed.
  if (!Number.isFinite(signedInAt) || now - signedInAt > PRIVILEGED_REAUTH_MAX_AGE_MS || signedInAt > now + 60_000) {
    return "reauthentication_required";
  }
  return null;
}

/**
 * Denied attempts by a signed-in user are recorded durably; anonymous denials
 * are logged only (there is no identity to attribute).
 */
export async function recordPrivilegedDenial(session: SessionLike, action: string, reason: PrivilegedDenial | "failed") {
  const authUserId = session?.user?.id;
  if (!authUserId) {
    logger.warn("privileged action denied without session", { action, reason });
    return;
  }
  try {
    await db().insert(platformAuditEvents).values({ authUserId, action: `${action}.${reason === "failed" ? "failed" : "denied"}`, metadata: { reason } });
  } catch (error) {
    logger.error("privileged denial audit failed", { action, reason, message: error instanceof Error ? error.message : "unknown" });
  }
}

/** Throws PrivilegedAccessError after auditing the denial. */
export async function assertPrivileged<S extends SessionLike>(session: S, action: string): Promise<NonNullable<S> & { user: { id: string } }> {
  const denial = privilegedDenial(session);
  if (denial) {
    await recordPrivilegedDenial(session, action, denial);
    throw new PrivilegedAccessError(denial);
  }
  return session as NonNullable<S> & { user: { id: string } };
}

/** Records a failed privileged mutation after authorization passed, then rethrows. */
export async function auditPrivilegedFailure<T>(session: SessionLike, action: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    await recordPrivilegedDenial(session, action, "failed");
    throw error;
  }
}
