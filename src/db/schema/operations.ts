import { sql } from "drizzle-orm";
import {
  pgTable,
  pgPolicy,
  uuid,
  text,
  bigint,
  integer,
  boolean,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
  check,
} from "drizzle-orm/pg-core";
import { organizations } from "./tenancy";
import { calculationRuns } from "./planning";
import { timestamps } from "./_shared";

export const uploadedAssets = pgTable(
  "uploaded_assets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    objectKey: text("object_key").notNull(),
    fileName: text("file_name").notNull(),
    contentType: text("content_type").notNull(),
    byteSize: bigint("byte_size", { mode: "number" }).notNull(),
    scanStatus: text("scan_status").notNull().default("pending"),
    scanAttemptId: uuid("scan_attempt_id"),
    scanAttempts: integer("scan_attempts").notNull().default(0),
    scanLeaseUntil: timestamp("scan_lease_until", { withTimezone: true }),
    scanVerifiedAt: timestamp("scan_verified_at", { withTimezone: true }),
    scanSha256: text("scan_sha256"),
    analysisStatus: text("analysis_status").notNull().default("idle"),
    analysisResult: jsonb("analysis_result").$type<Record<string, unknown>>(),
    analysisError: text("analysis_error"),
    analysisStartedAt: timestamp("analysis_started_at", { withTimezone: true }),
    analysisAttemptId: uuid("analysis_attempt_id"),
    analysisAttempts: integer("analysis_attempts").notNull().default(0),
    // Uploader attestation required before any content is sent to the AI provider.
    aiDataUse: text("ai_data_use"),
    uploadedBy: text("uploaded_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    pgPolicy("uploadedAssets_read", { for: "select", to: "authenticated", using: sql`stimapulse_private.is_org_member(${t.organizationId}, false)` }),
    uniqueIndex("uploaded_assets_object_key_unique").on(t.objectKey),
    index("uploaded_assets_org_idx").on(t.organizationId),
    check("uploaded_assets_byte_size_positive", sql`${t.byteSize} > 0`),
  ],
).enableRLS();

export const generatedReports = pgTable(
  "generated_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    calculationRunId: uuid("calculation_run_id")
      .notNull()
      .references(() => calculationRuns.id),
    format: text("format").notNull(), // 'pdf' | 'xlsx' | ...
    status: text("status").notNull().default("queued"),
    objectKey: text("object_key"),
    requestedBy: text("requested_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => [
    pgPolicy("generatedReports_read", { for: "select", to: "authenticated", using: sql`stimapulse_private.is_org_member(${t.organizationId}, false)` }),
    uniqueIndex("generated_reports_run_format_unique").on(
      t.calculationRunId,
      t.format,
    ),
    index("generated_reports_org_created_idx").on(
      t.organizationId,
      t.createdAt.desc(),
    ),
  ],
).enableRLS();

export const auditEvents = pgTable(
  "audit_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    authUserId: text("auth_user_id").notNull(),
    action: text("action").notNull(), // e.g. 'scenario.delete'
    subjectType: text("subject_type").notNull(),
    subjectId: uuid("subject_id"),
    metadata: jsonb("metadata").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    pgPolicy("auditEvents_read", { for: "select", to: "authenticated", using: sql`stimapulse_private.is_org_member(${t.organizationId}, false)` }),
    index("audit_events_org_created_idx").on(
      t.organizationId,
      t.createdAt.desc(),
    ),
  ],
).enableRLS();

/**
 * Proposal videos rendered by HyperFrames Cloud from a succeeded run
 * (docs/PROPOSAL_VIDEOS_MVP.md). One row per run and format; a failed row is
 * reused when the video is created again. `callbackToken` is the secret part
 * of the render's completion webhook URL.
 */
export const proposalVideos = pgTable(
  "proposal_videos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    calculationRunId: uuid("calculation_run_id")
      .notNull()
      .references(() => calculationRuns.id, { onDelete: "cascade" }),
    format: text("format").notNull(),
    status: text("status").notNull().default("queued"),
    templateVersion: text("template_version").notNull(),
    providerRenderId: text("provider_render_id"),
    callbackToken: text("callback_token").notNull(),
    objectKey: text("object_key"),
    errorMessage: text("error_message"),
    requestedBy: text("requested_by").notNull(),
    attempts: integer("attempts").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => [
    pgPolicy("proposalVideos_read", { for: "select", to: "authenticated", using: sql`stimapulse_private.is_org_member(${t.organizationId}, false)` }),
    uniqueIndex("proposal_videos_run_format_unique").on(t.calculationRunId, t.format),
    uniqueIndex("proposal_videos_callback_token_unique").on(t.callbackToken),
    index("proposal_videos_org_created_idx").on(t.organizationId, t.createdAt.desc()),
    check("proposal_videos_format_valid", sql`${t.format} IN ('landscape','vertical')`),
    check("proposal_videos_status_valid", sql`${t.status} IN ('queued','rendering','storing','ready','failed')`),
  ],
).enableRLS();

/**
 * Restricted V1→V2 identity mapping (docs/DATA_MIGRATION_PLAN.md §3).
 * Ownership of imported data attaches ONLY through the claim flow: a
 * signed-in Neon Auth user with a VERIFIED email exactly matching a
 * verified V1 email. Never queried by general app code.
 */
export const v1IdentityMap = pgTable(
  "v1_identity_map",
  {
    v1UserId: uuid("v1_user_id").primaryKey(),
    normalizedEmail: text("normalized_email").notNull(),
    v1EmailVerified: boolean("v1_email_verified").notNull(),
    importedOrganizationId: uuid("imported_organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    claimStatus: text("claim_status")
      .$type<"unclaimed" | "claimed" | "quarantined">()
      .notNull()
      .default("unclaimed"),
    claimedByAuthUserId: text("claimed_by_auth_user_id"),
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    importedAt: timestamp("imported_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    sourceSnapshot: text("source_snapshot").notNull(),
  },
  (t) => [
    index("v1_identity_map_email_idx").on(t.normalizedEmail),
    check(
      "v1_identity_map_claim_status_valid",
      sql`${t.claimStatus} IN ('unclaimed','claimed','quarantined')`,
    ),
  ],
).enableRLS();

export const systemAlerts = pgTable("system_alerts", {
  id: uuid("id").primaryKey().defaultRandom(),
  message: text("message").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  ...timestamps
}).enableRLS();

export const apiUsage = pgTable("api_usage", {
  id: uuid("id").primaryKey().defaultRandom(),
  model: text("model").notNull(),
  promptTokens: text("prompt_tokens").notNull(),
  completionTokens: text("completion_tokens").notNull(),
  totalTokens: text("total_tokens").notNull(),
  ...timestamps
}).enableRLS();

/** Platform actions have no required tenant (for example global alerts). */
export const platformAuditEvents = pgTable("platform_audit_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  authUserId: text("auth_user_id").notNull(),
  action: text("action").notNull(),
  metadata: jsonb("metadata").notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

/**
 * Last-reported state of background components that are not request-driven
 * (the local scan worker, daily maintenance). A queue can be empty while its
 * worker is offline, so liveness is recorded explicitly. Contains no file,
 * document or credential data.
 */
export const operationalHeartbeats = pgTable("operational_heartbeats", {
  component: text("component").primaryKey(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  status: text("status").notNull(),
  details: jsonb("details").notNull().default({}),
}).enableRLS();
