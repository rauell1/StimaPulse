import { sql } from "drizzle-orm";
import { pgTable, uuid, text, timestamp, integer, jsonb, index, uniqueIndex, check, pgPolicy } from "drizzle-orm/pg-core";
import { organizations, authenticatedRole } from "./tenancy";
import { membershipCheck } from "./rls";

export const planUpgradeRequests = pgTable("plan_upgrade_requests", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  requestedBy: text("requested_by").notNull(),
  requesterEmail: text("requester_email").notNull(),
  requestedPlan: text("requested_plan").notNull(),
  status: text("status").notNull().default("pending"),
  reviewedBy: text("reviewed_by"),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [
  uniqueIndex("plan_upgrade_requests_one_pending").on(t.organizationId).where(sql`${t.status} = 'pending'`),
  index("plan_upgrade_requests_org_idx").on(t.organizationId, t.createdAt),
  check("plan_upgrade_requests_plan_valid", sql`${t.requestedPlan} IN ('pro','enterprise')`),
  check("plan_upgrade_requests_status_valid", sql`${t.status} IN ('pending','approved','declined','cancelled')`),
  pgPolicy("plan_upgrade_requests_read", { for: "select", to: authenticatedRole, using: membershipCheck(t.organizationId) }),
]).enableRLS();

export const manualPlanPayments = pgTable("manual_plan_payments", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  requestId: uuid("request_id").references(() => planUpgradeRequests.id, { onDelete: "set null" }),
  paymentReference: text("payment_reference").notNull(),
  amountMinor: text("amount_minor").notNull(),
  currency: text("currency").notNull(),
  planTier: text("plan_tier").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  confirmedBy: text("confirmed_by").notNull(),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [
  uniqueIndex("manual_plan_payments_reference_unique").on(t.paymentReference),
  uniqueIndex("manual_plan_payments_request_unique").on(t.requestId),
  index("manual_plan_payments_org_idx").on(t.organizationId, t.confirmedAt),
  check("manual_plan_payments_amount_valid", sql`${t.amountMinor} ~ '^[1-9][0-9]{0,14}$'`),
  check("manual_plan_payments_currency_valid", sql`${t.currency} IN ('KES','USD','EUR','GBP','UGX','TZS','RWF')`),
  check("manual_plan_payments_plan_valid", sql`${t.planTier} IN ('pro','enterprise')`),
  pgPolicy("manual_plan_payments_read", { for: "select", to: authenticatedRole, using: membershipCheck(t.organizationId) }),
]).enableRLS();

export const planEmailOutbox = pgTable("plan_email_outbox", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  requestId: uuid("request_id").references(() => planUpgradeRequests.id, { onDelete: "cascade" }),
  eventId: uuid("event_id").notNull(),
  recipient: text("recipient").notNull(),
  recipientUserId: text("recipient_user_id"),
  kind: text("kind").notNull(),
  payload: jsonb("payload").notNull(),
  status: text("status").notNull().default("pending"),
  attempts: integer("attempts").notNull().default(0),
  attemptId: uuid("attempt_id"),
  leaseUntil: timestamp("lease_until", { withTimezone: true }),
  nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).notNull().defaultNow(),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  providerId: text("provider_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [
  uniqueIndex("plan_email_outbox_event_recipient_unique").on(t.eventId, t.recipient),
  index("plan_email_outbox_due_idx").on(t.status, t.nextAttemptAt),
  check("plan_email_outbox_kind_valid", sql`${t.kind} IN ('upgrade-request','plan-confirmed','request-declined','plan-renewal','plan-expired','support-request','support-confirmed')`),
  check("plan_email_outbox_status_valid", sql`${t.status} IN ('pending','processing','sent','failed')`),
  check("plan_email_outbox_attempts_valid", sql`${t.attempts} BETWEEN 0 AND 5`),
]).enableRLS();
