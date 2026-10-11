import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { sendEmail } from "@/lib/email/client";
import { renderAccessInvitation, renderOrganizationSetup } from "@/lib/email/templates";
import { publicAppOrigin } from "@/lib/config/public-origin";
import { serverEnv } from "@/lib/config/env";

export const INVITATION_DAYS = 7;
export function invitationHash(token: string): string | null {
  return /^[a-f0-9]{64}$/.test(token) ? createHash("sha256").update(token).digest("hex") : null;
}
export type AccessRecipient = { email: string; account_id: string | null; has_organization: boolean; blocked: boolean };

/** Fail closed if the account and organization lookup is unavailable. */
export async function recipientFor(email: string): Promise<AccessRecipient> {
  const result = await db().execute(sql`
    SELECT ${email}::text AS email, u.id::text AS account_id,
      EXISTS (SELECT 1 FROM organization_members m JOIN organizations o ON o.id=m.organization_id
        WHERE m.auth_user_id=u.id::text AND o.deleted_at IS NULL) AS has_organization,
      EXISTS (SELECT 1 FROM erasure_requests e WHERE e.auth_user_id=u.id::text) AS blocked
    FROM (SELECT 1) seed LEFT JOIN neon_auth."user" u ON lower(u.email)=${email} LIMIT 1`);
  const recipient = result.rows[0] as AccessRecipient | undefined;
  if (!recipient) throw new Error("Could not check account access.");
  return recipient;
}

/** One atomic insert/lease stops concurrent clicks and repeated bulk sends. */
export async function notifyRecipient(rawEmail: string, resend = false): Promise<"sent" | "skipped"> {
  const email = z.email().parse(rawEmail.trim().toLowerCase());
  const recipient = await recipientFor(email);
  if (recipient.has_organization || recipient.blocked) return "skipped";
  const env = serverEnv();
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) throw new Error("Email delivery is not configured.");
  const token = randomBytes(32).toString("hex");
  const tokenHash = invitationHash(token);
  const kind = recipient.account_id ? "organization" : "account";
  const lease = await db().execute(sql`
    INSERT INTO access_invitations (email,kind,token_hash,expires_at)
    VALUES (${email},${kind},${tokenHash},now()+interval '7 days')
    ON CONFLICT (email) DO UPDATE SET kind=excluded.kind,token_hash=excluded.token_hash,
      expires_at=excluded.expires_at,used_at=NULL,revoked_at=NULL,sent_at=NULL,delivery_id=NULL,updated_at=now()
    WHERE access_invitations.updated_at < now()-interval '5 minutes'
      AND (${resend} OR (access_invitations.sent_at IS NULL AND access_invitations.token_hash IS NULL))
    RETURNING id`);
  const id = lease.rows[0]?.id as string | undefined;
  if (!id) return "skipped";
  const origin = publicAppOrigin();
  const message = !recipient.account_id
    ? renderAccessInvitation({ signInUrl: `${origin}/auth/invite#${token}` })
    : renderOrganizationSetup({ signInUrl: `${origin}/auth/sign-in?next=%2Fworkspace` });
  let delivered = false;
  try {
    const delivery = await sendEmail({ to: email, ...message, idempotencyKey: `access-invitation/${id}/${tokenHash}` });
    if (delivery.status !== "sent") throw new Error("Email delivery is unavailable.");
    delivered = true;
    await db().execute(sql`UPDATE access_invitations SET sent_at=now(),delivery_id=${delivery.id} WHERE id=${id}`);
    return "sent";
  } catch {
    // Failed deliveries do not leave a usable signup token. A fresh click retries.
    if (!delivered) await db().execute(sql`UPDATE access_invitations SET token_hash=NULL,updated_at=now()-interval '6 minutes' WHERE id=${id}`);
    throw new Error(delivered ? "The email was sent, but its delivery record could not be saved. Check delivery before resending." : "The notification was not delivered. Please try again.");
  }
}

export async function consumeInvitation(token: string, email: string): Promise<boolean> {
  const hash = invitationHash(token);
  if (!hash) return false;
  // Consume before calling Auth: failures require a fresh invite, rather than
  // making a token replayable after an uncertain provider/network response.
  const result = await db().execute(sql`UPDATE access_invitations SET used_at=now(),updated_at=now()
    WHERE token_hash=${hash} AND email=${email} AND kind='account'
      AND used_at IS NULL AND revoked_at IS NULL AND expires_at>now()
    RETURNING id`);
  return result.rows.length === 1;
}

export async function notifyConfirmedUsers() {
  const entries = await db().execute(sql`SELECT email FROM waitlist_entries WHERE status='confirmed' ORDER BY confirmed_at,id`);
  const totals = { sent: 0, skipped: 0, failed: 0 };
  // Sequential sends keep provider load low; deliveries are durably deduplicated.
  for (const row of entries.rows) {
    try { totals[await notifyRecipient(String(row.email))]++; }
    catch { totals.failed++; }
  }
  return totals;
}


export async function revokeInvitation(email: string): Promise<boolean> {
  const target = z.email().parse(email.trim().toLowerCase());
  const result = await db().execute(sql`UPDATE access_invitations SET token_hash=NULL,revoked_at=now(),updated_at=now()
    WHERE email=${target} AND kind='account' AND revoked_at IS NULL AND used_at IS NULL RETURNING id`);
  return result.rows.length === 1;
}

export type AccessOverview = {
  email: string; status: string; createdAt: string; confirmedAt: string | null;
  notifiedAt: string | null; expiresAt: string | null; revokedAt: string | null; usedAt: string | null;
  hasOrganization: boolean; hasAccount: boolean; deliveryPending: boolean; expired: boolean;
};
export async function listAccessRecipients(): Promise<AccessOverview[]> {
  const result = await db().execute(sql`
    WITH recipients AS (SELECT email FROM waitlist_entries UNION SELECT email FROM access_invitations)
    SELECT r.email,coalesce(w.status,'direct') AS status,
      coalesce(w.created_at,a.created_at) AS "createdAt", w.confirmed_at AS "confirmedAt",
      a.sent_at AS "notifiedAt",a.expires_at AS "expiresAt",a.used_at AS "usedAt",a.revoked_at AS "revokedAt",
      (u.id IS NOT NULL) AS "hasAccount",
      coalesce(a.expires_at <= now(),false) AS expired,
      (a.id IS NOT NULL AND a.sent_at IS NULL AND a.token_hash IS NOT NULL) AS "deliveryPending",
      EXISTS (SELECT 1 FROM organization_members m JOIN organizations o ON o.id=m.organization_id
        WHERE m.auth_user_id=u.id::text AND o.deleted_at IS NULL) AS "hasOrganization"
    FROM recipients r LEFT JOIN waitlist_entries w ON w.email=r.email
    LEFT JOIN access_invitations a ON a.email=r.email
    LEFT JOIN neon_auth."user" u ON lower(u.email)=r.email
    ORDER BY coalesce(w.created_at,a.created_at) DESC,r.email`);
  return result.rows as AccessOverview[];
}
