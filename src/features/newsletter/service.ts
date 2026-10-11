import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { emailSubscribers, type SubscriberSource } from "@/db/schema";
import { sendEmail } from "@/lib/email/client";
import {
  renderConfirmSubscription,
  renderWelcome,
} from "@/lib/email/templates";
import { createEmailToken, readEmailToken } from "@/lib/email/tokens";
import {
  EMAIL_CATEGORIES,
  normalizeCategories,
  type EmailCategory,
} from "@/lib/email/categories";
import { logger } from "@/lib/observability/logger";

/**
 * Newsletter subscription service. Owns the subscriber lifecycle and the
 * transactional emails around it (confirm, welcome). Every email sent here is a
 * 1:1 response to the recipient's own action - there is deliberately no path
 * that broadcasts to the whole list, which is gated on owner approval elsewhere.
 */

const CONFIRM_TTL_SECONDS = 60 * 60 * 48; // 48 hours

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function confirmUrl(baseUrl: string, email: string): string {
  const token = createEmailToken({
    purpose: "confirm-subscription",
    email,
    ttlSeconds: CONFIRM_TTL_SECONDS,
  });
  return `${baseUrl}/newsletter/confirm?token=${encodeURIComponent(token)}`;
}

export function unsubscribeUrl(baseUrl: string, token: string): string {
  return `${baseUrl}/newsletter/unsubscribe?token=${encodeURIComponent(token)}`;
}

function unsubscribePostUrl(baseUrl: string, token: string): string {
  return `${baseUrl}/api/newsletter/unsubscribe?token=${encodeURIComponent(token)}`;
}

function preferencesUrl(baseUrl: string): string {
  return `${baseUrl}/workspace/account`;
}

/** RFC 8058 one-click unsubscribe headers, pointing at the POST endpoint. */
export function listUnsubscribeHeaders(
  baseUrl: string,
  token: string,
): Record<string, string> {
  return {
    "List-Unsubscribe": `<${unsubscribePostUrl(baseUrl, token)}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}

async function sendWelcome(
  baseUrl: string,
  email: string,
  categories: EmailCategory[],
  unsubToken: string,
): Promise<void> {
  const message = renderWelcome({
    categories,
    unsubscribeUrl: unsubscribeUrl(baseUrl, unsubToken),
    preferencesUrl: preferencesUrl(baseUrl),
  });
  await sendEmail({
    to: email,
    subject: message.subject,
    html: message.html,
    text: message.text,
    headers: listUnsubscribeHeaders(baseUrl, unsubToken),
  });
}

export type SubscribeResult =
  | { status: "confirmation-sent" }
  | { status: "already-subscribed" };

/**
 * Public (landing-page) subscribe: double opt-in. Creates or refreshes a
 * pending subscriber and emails a confirmation link. Idempotent for an address
 * that is already fully subscribed.
 */
export async function subscribePublic(input: {
  email: string;
  categories: string[];
  baseUrl: string;
  source?: SubscriberSource;
}): Promise<SubscribeResult> {
  const email = normalizeEmail(input.email);
  const categories =
    input.categories.length > 0
      ? normalizeCategories(input.categories)
      : [...EMAIL_CATEGORIES];

  const existing = (
    await db()
      .select({ status: emailSubscribers.status })
      .from(emailSubscribers)
      .where(eq(emailSubscribers.email, email))
      .limit(1)
  )[0];

  if (existing?.status === "subscribed") {
    return { status: "already-subscribed" };
  }

  await db()
    .insert(emailSubscribers)
    .values({
      email,
      status: "pending",
      categories,
      source: input.source ?? "landing",
    })
    .onConflictDoUpdate({
      target: emailSubscribers.email,
      set: {
        status: "pending",
        categories,
        source: input.source ?? "landing",
        unsubscribedAt: null,
        updatedAt: new Date(),
      },
    });

  const message = renderConfirmSubscription({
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
  | { status: "confirmed"; email: string }
  | { status: "already-confirmed"; email: string }
  | { status: "invalid" };

/** Completes double opt-in from a signed confirmation token. */
export async function confirmSubscription(
  token: string,
  baseUrl: string,
): Promise<ConfirmResult> {
  const parsed = readEmailToken(token, "confirm-subscription");
  if (!parsed.ok) return { status: "invalid" };
  const email = parsed.email;

  const existing = (
    await db()
      .select()
      .from(emailSubscribers)
      .where(eq(emailSubscribers.email, email))
      .limit(1)
  )[0];
  if (!existing) return { status: "invalid" };
  if (existing.status === "subscribed") {
    return { status: "already-confirmed", email };
  }

  const [updated] = await db()
    .update(emailSubscribers)
    .set({
      status: "subscribed",
      confirmedAt: new Date(),
      unsubscribedAt: null,
      updatedAt: new Date(),
    })
    .where(eq(emailSubscribers.email, email))
    .returning();

  await sendWelcome(baseUrl, email, updated.categories, updated.unsubscribeToken);
  return { status: "confirmed", email };
}

export type UnsubscribeResult =
  | { status: "unsubscribed"; email: string }
  | { status: "not-found" };

/** One-click unsubscribe via the per-subscriber token (no login required). */
export async function unsubscribeByToken(
  token: string,
): Promise<UnsubscribeResult> {
  if (!UUID_RE.test(token)) return { status: "not-found" };
  const [updated] = await db()
    .update(emailSubscribers)
    .set({
      status: "unsubscribed",
      unsubscribedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(emailSubscribers.unsubscribeToken, token))
    .returning();
  if (!updated) return { status: "not-found" };
  logger.info("newsletter unsubscribe", { subscriberId: updated.id });
  return { status: "unsubscribed", email: updated.email };
}

/** Re-enables a previously unsubscribed address from its unsubscribe token. */
export async function resubscribeByToken(
  token: string,
): Promise<UnsubscribeResult> {
  if (!UUID_RE.test(token)) return { status: "not-found" };
  const [updated] = await db()
    .update(emailSubscribers)
    .set({
      status: "subscribed",
      confirmedAt: new Date(),
      unsubscribedAt: null,
      updatedAt: new Date(),
    })
    .where(eq(emailSubscribers.unsubscribeToken, token))
    .returning();
  if (!updated) return { status: "not-found" };
  return { status: "unsubscribed", email: updated.email };
}

export interface AccountSubscription {
  subscribed: boolean;
  categories: EmailCategory[];
}

/** Reads the subscription state for a signed-in user's own email. */
export async function getAccountSubscription(
  email: string,
): Promise<AccountSubscription> {
  const row = (
    await db()
      .select({
        status: emailSubscribers.status,
        categories: emailSubscribers.categories,
      })
      .from(emailSubscribers)
      .where(eq(emailSubscribers.email, normalizeEmail(email)))
      .limit(1)
  )[0];
  return {
    subscribed: row?.status === "subscribed",
    categories: row?.categories ?? [...EMAIL_CATEGORIES],
  };
}

/**
 * Sets the subscription for a signed-in user. The account email is already
 * verified by the auth provider, so this skips double opt-in and subscribes
 * (or unsubscribes) directly, sending a welcome only on the first opt-in.
 */
export async function setAccountSubscription(input: {
  authUserId: string;
  email: string;
  subscribed: boolean;
  categories: string[];
  baseUrl: string;
}): Promise<AccountSubscription> {
  const email = normalizeEmail(input.email);
  const categories =
    input.categories.length > 0
      ? normalizeCategories(input.categories)
      : [...EMAIL_CATEGORIES];

  const existing = (
    await db()
      .select({ status: emailSubscribers.status })
      .from(emailSubscribers)
      .where(eq(emailSubscribers.email, email))
      .limit(1)
  )[0];

  if (!input.subscribed) {
    await db()
      .insert(emailSubscribers)
      .values({
        email,
        authUserId: input.authUserId,
        status: "unsubscribed",
        categories,
        source: "account",
        unsubscribedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: emailSubscribers.email,
        set: {
          authUserId: input.authUserId,
          status: "unsubscribed",
          unsubscribedAt: new Date(),
          updatedAt: new Date(),
        },
      });
    return { subscribed: false, categories };
  }

  const [row] = await db()
    .insert(emailSubscribers)
    .values({
      email,
      authUserId: input.authUserId,
      status: "subscribed",
      categories,
      source: "account",
      confirmedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: emailSubscribers.email,
      set: {
        authUserId: input.authUserId,
        status: "subscribed",
        categories,
        confirmedAt: new Date(),
        unsubscribedAt: null,
        updatedAt: new Date(),
      },
    })
    .returning();

  // Welcome only on a genuine first opt-in, not on preference edits.
  if (existing?.status !== "subscribed") {
    await sendWelcome(input.baseUrl, email, categories, row.unsubscribeToken);
  }
  return { subscribed: true, categories };
}
