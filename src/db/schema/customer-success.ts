import { sql } from "drizzle-orm";
import { pgTable, uuid, text, timestamp, index, uniqueIndex, check, pgPolicy } from "drizzle-orm/pg-core";
import { organizations, authenticatedRole } from "./tenancy";
import { membershipCheck } from "./rls";

export const teamInvitations = pgTable("team_invitations", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  email: text("email").notNull(), role: text("role").notNull(),
  tokenHash: text("token_hash").notNull(), invitedBy: text("invited_by").notNull(),
  status: text("status").notNull().default("pending"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  acceptedBy: text("accepted_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [
  uniqueIndex("team_invitations_token_unique").on(t.tokenHash),
  uniqueIndex("team_invitations_pending_unique").on(t.organizationId, t.email).where(sql`${t.status}='pending'`),
  index("team_invitations_org_idx").on(t.organizationId, t.createdAt),
  check("team_invitations_role_valid", sql`${t.role} IN ('admin','member','viewer')`),
  check("team_invitations_status_valid", sql`${t.status} IN ('pending','accepted','revoked')`),
  check("team_invitations_email_valid", sql`${t.email}=lower(${t.email})`),
  pgPolicy("team_invitations_read", { for: "select", to: authenticatedRole, using: sql`${membershipCheck(t.organizationId)} AND EXISTS (SELECT 1 FROM organization_members m WHERE m.organization_id=${t.organizationId} AND m.auth_user_id=auth.user_id() AND m.role IN ('owner','admin'))` }),
]).enableRLS();

export const supportTickets = pgTable("support_tickets", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  authUserId: text("auth_user_id").notNull(), email: text("email").notNull(),
  subject: text("subject").notNull(), message: text("message").notNull(),
  errorReference: text("error_reference"),
  status: text("status").notNull().default("open"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [
  index("support_tickets_org_idx").on(t.organizationId, t.createdAt),
  index("support_tickets_status_idx").on(t.status, t.createdAt),
  check("support_tickets_subject_length", sql`length(${t.subject}) BETWEEN 3 AND 160`),
  check("support_tickets_message_length", sql`length(${t.message}) BETWEEN 10 AND 4000`),
  check("support_tickets_status_valid", sql`${t.status} IN ('open','in-progress','resolved')`),
  pgPolicy("support_tickets_read", { for: "select", to: authenticatedRole, using: sql`${membershipCheck(t.organizationId)} AND ${t.authUserId}=auth.user_id()` }),
]).enableRLS();
