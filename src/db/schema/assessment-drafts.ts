import { sql } from "drizzle-orm";
import { pgTable, uuid, text, integer, jsonb, timestamp, uniqueIndex, check } from "drizzle-orm/pg-core";
import { organizations } from "./tenancy";

// Personal working copies: server access only; published versions remain immutable.
export const assessmentDrafts = pgTable("assessment_drafts", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  authUserId: text("auth_user_id").notNull(),
  draftKey: text("draft_key").notNull(),
  value: jsonb("value"),
  revision: integer("revision").notNull().default(1),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [
  uniqueIndex("assessment_drafts_owner_key").on(table.organizationId, table.authUserId, table.draftKey),
  check("assessment_drafts_revision_positive", sql`${table.revision} > 0`),
  check("assessment_drafts_size_bounded", sql`octet_length(${table.value}::text) <= 524288`),
]).enableRLS();
