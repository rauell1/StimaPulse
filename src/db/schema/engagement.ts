import { sql } from "drizzle-orm";
import {
  pgTable,
  uuid,
  text,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
  check,
} from "drizzle-orm/pg-core";
import { timestamps } from "./_shared";
import type { EmailCategory } from "@/lib/email/categories";

export const SUBSCRIBER_STATUSES = [
  "pending", // signed up, awaiting double opt-in confirmation
  "subscribed", // confirmed and receiving email
  "unsubscribed", // opted out; retained to honor suppression
] as const;
export type SubscriberStatus = (typeof SUBSCRIBER_STATUSES)[number];

export const SUBSCRIBER_SOURCES = ["landing", "account", "import"] as const;
export type SubscriberSource = (typeof SUBSCRIBER_SOURCES)[number];

/**
 * Newsletter subscribers. Not org-scoped: a subscriber is a bare email that may
 * or may not belong to an authenticated account (authUserId links the two when
 * a signed-in user opts in). Emails are stored lower-cased and enforced unique.
 * unsubscribeToken is a stable per-row secret used for one-click unsubscribe
 * links and the List-Unsubscribe header, so opting out never needs a login.
 */
export const emailSubscribers = pgTable(
  "email_subscribers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(), // always stored lower-cased
    authUserId: text("auth_user_id"), // set when a signed-in user subscribes
    status: text("status")
      .$type<SubscriberStatus>()
      .notNull()
      .default("pending"),
    categories: jsonb("categories")
      .$type<EmailCategory[]>()
      .notNull()
      .default([]),
    source: text("source").$type<SubscriberSource>().notNull().default("landing"),
    unsubscribeToken: uuid("unsubscribe_token").notNull().defaultRandom(),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    unsubscribedAt: timestamp("unsubscribed_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("email_subscribers_email_unique").on(t.email),
    uniqueIndex("email_subscribers_unsubscribe_token_unique").on(
      t.unsubscribeToken,
    ),
    index("email_subscribers_auth_user_idx").on(t.authUserId),
    check(
      "email_subscribers_status_valid",
      sql`${t.status} IN ('pending','subscribed','unsubscribed')`,
    ),
    check(
      "email_subscribers_source_valid",
      sql`${t.source} IN ('landing','account','import')`,
    ),
    check(
      "email_subscribers_email_lowercase",
      sql`${t.email} = lower(${t.email})`,
    ),
  ],
).enableRLS();

export const WAITLIST_STATUSES = ["pending", "confirmed"] as const;
export type WaitlistStatus = (typeof WAITLIST_STATUSES)[number];

/**
 * Early-access waitlist. Email-only capture with double opt-in: a new entry is
 * 'pending' until the address is confirmed via the signed email link, then
 * 'confirmed'. Emails are stored lower-cased and enforced unique. Position is
 * derived from confirmed order at read time, not stored, so it never drifts.
 */
export const waitlistEntries = pgTable(
  "waitlist_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(), // always stored lower-cased
    status: text("status").$type<WaitlistStatus>().notNull().default("pending"),
    source: text("source").notNull().default("landing"),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("waitlist_entries_email_unique").on(t.email),
    index("waitlist_entries_confirmed_idx")
      .on(t.confirmedAt)
      .where(sql`${t.status} = 'confirmed'`),
    check(
      "waitlist_entries_status_valid",
      sql`${t.status} IN ('pending','confirmed')`,
    ),
    check(
      "waitlist_entries_email_lowercase",
      sql`${t.email} = lower(${t.email})`,
    ),
  ],
).enableRLS();

export const contactRequests = pgTable(
  "contact_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    organizationName: text("organization_name"),
    role: text("role"),
    projectLocation: text("project_location"),
    projectType: text("project_type"),
    projectStage: text("project_stage"),
    mainDecision: text("main_decision"),
    hasRfq: text("has_rfq"),
    preferredFollowUp: text("preferred_follow_up"),
    ...timestamps,
  }
).enableRLS();

/** Private signup tokens and one-time setup notification delivery records. */
export const accessInvitations = pgTable("access_invitations", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull(),
  kind: text("kind").$type<"account" | "organization">().notNull(),
  tokenHash: text("token_hash"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  deliveryId: text("delivery_id"),
  ...timestamps,
}, t => [
  uniqueIndex("access_invitations_email_unique").on(t.email),
  uniqueIndex("access_invitations_token_unique").on(t.tokenHash),
  check("access_invitations_kind_valid", sql`${t.kind} IN ('account','organization')`),
  check("access_invitations_email_lowercase", sql`${t.email} = lower(${t.email})`),
]).enableRLS();
