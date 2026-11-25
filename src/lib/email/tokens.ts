import { createHmac, timingSafeEqual } from "node:crypto";
import { serverEnv } from "@/lib/config/env";

/**
 * Stateless, signed tokens for email links (confirm subscription, unsubscribe,
 * account deletion). A token is `base64url(payload).base64url(hmac)` where the
 * HMAC is SHA-256 over the payload segment. Tokens carry their own expiry, so
 * verification needs no database lookup and cannot be forged without the key.
 *
 * The signing key is EMAIL_TOKEN_SECRET, falling back to NEON_AUTH_COOKIE_SECRET
 * so a deployment need not manage a second secret. Both are >= 32 characters.
 */

export type EmailTokenPurpose =
  | "confirm-subscription"
  | "unsubscribe"
  | "delete-account"
  | "confirm-waitlist";

interface EmailTokenPayload {
  /** What the token authorizes; verification requires an exact match. */
  p: EmailTokenPurpose;
  /** Lower-cased email the token concerns. */
  e: string;
  /** Optional auth user id (used by delete-account). */
  s?: string;
  /** Expiry, unix seconds. */
  x: number;
}

function signingKey(): string {
  const env = serverEnv();
  return env.EMAIL_TOKEN_SECRET ?? env.NEON_AUTH_COOKIE_SECRET ?? "local-single-user-email-token-secret-32c";
}

function base64url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function fromBase64url(input: string): Buffer {
  return Buffer.from(input.replace(/-/g, "+").replace(/_/g, "/"), "base64");
}

function hmac(payloadSegment: string): string {
  return base64url(
    createHmac("sha256", signingKey()).update(payloadSegment).digest(),
  );
}

export interface CreateEmailTokenInput {
  purpose: EmailTokenPurpose;
  email: string;
  /** Auth user id, for account-scoped purposes. */
  subject?: string;
  /** Lifetime in seconds. */
  ttlSeconds: number;
  /** Injectable clock for tests. */
  now?: () => number;
}

export function createEmailToken(input: CreateEmailTokenInput): string {
  const nowSeconds = Math.floor((input.now?.() ?? Date.now()) / 1000);
  const payload: EmailTokenPayload = {
    p: input.purpose,
    e: input.email.trim().toLowerCase(),
    x: nowSeconds + input.ttlSeconds,
  };
  if (input.subject) payload.s = input.subject;
  const segment = base64url(JSON.stringify(payload));
  return `${segment}.${hmac(segment)}`;
}

export type ReadEmailTokenResult =
  | { ok: true; email: string; subject?: string }
  | { ok: false; reason: "malformed" | "bad-signature" | "expired" | "purpose" };

/**
 * Verifies a token's signature, expiry, and purpose. Returns the email (and
 * subject) only when every check passes. Signature comparison is constant-time.
 */
export function readEmailToken(
  token: string,
  expectedPurpose: EmailTokenPurpose,
  now: () => number = Date.now,
): ReadEmailTokenResult {
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { ok: false, reason: "malformed" };
  }
  const [segment, signature] = parts;

  const expected = hmac(segment);
  const a = fromBase64url(signature);
  const b = fromBase64url(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return { ok: false, reason: "bad-signature" };
  }

  let payload: EmailTokenPayload;
  try {
    payload = JSON.parse(fromBase64url(segment).toString("utf8"));
  } catch {
    return { ok: false, reason: "malformed" };
  }

  if (payload.p !== expectedPurpose) return { ok: false, reason: "purpose" };
  if (typeof payload.x !== "number" || Math.floor(now() / 1000) > payload.x) {
    return { ok: false, reason: "expired" };
  }
  return { ok: true, email: payload.e, subject: payload.s };
}
