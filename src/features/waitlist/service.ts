import "server-only";
import { and, eq, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { waitlistEntries } from "@/db/schema";
import { sendEmail } from "@/lib/email/client";
import {
  renderWaitlistConfirm,
  renderWaitlistWelcome,
} from "@/lib/email/templates";
import { createEmailToken, readEmailToken } from "@/lib/email/tokens";
import { logger } from "@/lib/observability/logger";

/**
 * Early-access waitlist service. Double opt-in: joining creates a pending entry
 * and emails a confirmation link; confirming marks the entry confirmed and
 * emails a welcome with the confirmed-order position. Every email here is a 1:1
 * response to the recipient's own action, consistent with the approval-gate
 * policy for outbound email (docs/EMAIL_BRANDING.md).
 */

const CONFIRM_TTL_SECONDS = 60 * 60 * 48; // 48 hours

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function confirmUrl(baseUrl: string, email: string): string {
  const token = createEmailToken({
    purpose: "confirm-waitlist",
    email,
    ttlSeconds: CONFIRM_TTL_SECONDS,
  });
  return `${baseUrl}/waitlist/confirm?token=${encodeURIComponent(token)}`;
}

export type JoinResult =
  | { status: "confirmation-sent" }
  | { status: "already-confirmed" };

/**
 * Public join: creates or refreshes a pending entry and emails a confirmation
 * link. Idempotent for an address already confirmed; the response never reveals
 * whether an address is already on the list.
 */
export async function joinWaitlist(input: {
  email: string;
  baseUrl: string;
  source?: string;
}): Promise<JoinResult> {
  const email = normalizeEmail(input.email);

  const existing = (
    await db()
      .select({ status: waitlistEntries.status })
      .from(waitlistEntries)
      .where(eq(waitlistEntries.email, email))
      .limit(1)
  )[0];

  if (existing?.status === "confirmed") {
    return { status: "already-confirmed" };
  }

  await db()
    .insert(waitlistEntries)
    .values({ email, status: "pending", source: input.source ?? "landing" })
    .onConflictDoUpdate({
      target: waitlistEntries.email,
      set: { source: input.source ?? "landing", updatedAt: new Date() },
    });

  const message = renderWaitlistConfirm({
    confirmUrl: confirmUrl(input.baseUrl, email),
  });
  await sendEmail({
    to: email,
    subject: message.subject,
    html: message.html,
    text: message.text,
  });
  return { status: "confirmation-sent" };
}

export type ConfirmResult =
  | { status: "confirmed"; position: number }
  | { status: "already-confirmed"; position: number }
  | { status: "invalid" };

/** Counts confirmed entries at or before the given timestamp (1-based rank). */
async function positionOf(confirmedAt: Date): Promise<number> {
  const rows = await db()
    .select({ count: sql<number>`count(*)::int` })
    .from(waitlistEntries)
    .where(
      and(
        eq(waitlistEntries.status, "confirmed"),
        lte(waitlistEntries.confirmedAt, confirmedAt),
      ),
    );
  return rows[0]?.count ?? 0;
}

/** Completes double opt-in from a signed confirmation token. */
export async function confirmWaitlist(token: string, baseUrl?: string): Promise<ConfirmResult> {
  const parsed = readEmailToken(token, "confirm-waitlist");
  if (!parsed.ok) return { status: "invalid" };
  const email = parsed.email;

  const existing = (
    await db()
      .select()
      .from(waitlistEntries)
      .where(eq(waitlistEntries.email, email))
      .limit(1)
  )[0];
  if (!existing) return { status: "invalid" };

  if (existing.status === "confirmed" && existing.confirmedAt) {
    return {
      status: "already-confirmed",
      position: await positionOf(existing.confirmedAt),
    };
  }

  const confirmedAt = new Date();
  await db()
    .update(waitlistEntries)
    .set({ status: "confirmed", confirmedAt, updatedAt: confirmedAt })
    .where(eq(waitlistEntries.email, email));

  const position = await positionOf(confirmedAt);
  const message = renderWaitlistWelcome({ position, baseUrl });
  await sendEmail({
    to: email,
    subject: message.subject,
    html: message.html,
    text: message.text,
  });
  logger.info("waitlist confirmed", { position });
  return { status: "confirmed", position };
}
