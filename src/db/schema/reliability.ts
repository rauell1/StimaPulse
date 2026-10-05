import { sql } from "drizzle-orm";
import { pgTable, uuid, text, integer, timestamp, jsonb, uniqueIndex, index, check } from "drizzle-orm/pg-core";
import { organizations } from "./tenancy";

export const jobOutbox = pgTable("job_outbox", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  entityId: uuid("entity_id").notNull(),
  state: text("state").notNull().default("pending"),
  attempts: integer("attempts").notNull().default(0),
  dispatchAttempts: integer("dispatch_attempts").notNull().default(0),
  attemptId: uuid("attempt_id"),
  leaseUntil: timestamp("lease_until", { withTimezone: true }),
  dispatchLeaseUntil: timestamp("dispatch_lease_until", { withTimezone: true }),
  nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [uniqueIndex("job_outbox_operation_unique").on(t.kind, t.entityId), index("job_outbox_due_idx").on(t.state,t.nextAttemptAt),
  check("job_outbox_state_valid", sql`${t.state} IN ('pending','dispatched','running','succeeded','failed')`)]).enableRLS();

export const usageReservations = pgTable("usage_reservations", {
  id: uuid("id").primaryKey(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  resource: text("resource").notNull(),
  window: text("window").notNull(),
  units: integer("units").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [index("usage_reservations_window_idx").on(t.organizationId,t.resource,t.window), check("usage_reservations_units_positive",sql`${t.units} > 0`)]).enableRLS();

export const usageCounters = pgTable("usage_counters", {
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  resource: text("resource").notNull(),
  window: text("window").notNull(),
  used: integer("used").notNull().default(0),
}, t => [uniqueIndex("usage_counters_window_unique").on(t.organizationId,t.resource,t.window), check("usage_counters_nonnegative",sql`${t.used} >= 0`)]).enableRLS();

export const erasureRequests = pgTable("erasure_requests", {
  authUserId: text("auth_user_id").primaryKey(),
  email: text("email"),
  leaseUntil: timestamp("lease_until", {withTimezone:true}),
  attemptId: uuid("attempt_id"),
  phase: text("phase").notNull().default("requested"),
  attempts: integer("attempts").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
}).enableRLS();

export const consentReceipts = pgTable("consent_receipts", {
  id: uuid("id").primaryKey().defaultRandom(),
  authUserId: text("auth_user_id").notNull(),
  policyVersion: text("policy_version").notNull(),
  categories: jsonb("categories").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [index("consent_receipts_user_idx").on(t.authUserId,t.createdAt)]).enableRLS();
