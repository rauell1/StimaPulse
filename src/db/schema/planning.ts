import { sql } from "drizzle-orm";
import {
  pgTable,
  pgPolicy,
  uuid,
  text,
  integer,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
  check,
} from "drizzle-orm/pg-core";
import { timestamps } from "./_shared";
import { sites } from "./sites";

export const SCENARIO_STATUSES = ["draft", "active", "archived"] as const;
export type ScenarioStatus = (typeof SCENARIO_STATUSES)[number];

export const scenarios = pgTable(
  "scenarios",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    siteId: uuid("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    status: text("status").$type<ScenarioStatus>().notNull().default("draft"),
    activeAssumptionSetId: uuid("active_assumption_set_id"),
    ...timestamps,
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    pgPolicy("scenarios_read", { for: "select", to: "authenticated", using: sql`EXISTS (SELECT 1 FROM sites s WHERE s.id=${t.siteId} AND s.deleted_at IS NULL AND stimapulse_private.is_org_member(s.organization_id, false))` }),
    uniqueIndex("scenarios_site_name_unique").on(t.siteId, t.name),
    index("scenarios_site_idx").on(t.siteId),
    index("scenarios_site_created_idx").on(t.siteId, t.createdAt.desc()),
    check(
      "scenarios_status_valid",
      sql`${t.status} IN ('draft','active','archived')`,
    ),
  ],
).enableRLS();

// Append-only: a scenario's assumptions are never edited in place - each
// change writes the next version. Engine runs reference an exact version.
export const assumptionSets = pgTable(
  "assumption_sets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    scenarioId: uuid("scenario_id")
      .notNull()
      .references(() => scenarios.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    schemaVersion: text("schema_version").notNull(),
    data: jsonb("data").notNull(),
    regionalDataVersions: jsonb("regional_data_versions")
      .notNull()
      .default({}),
    createdBy: text("created_by").notNull(), // auth_user_id
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    pgPolicy("assumptionSets_read", { for: "select", to: "authenticated", using: sql`EXISTS (SELECT 1 FROM scenarios c JOIN sites s ON s.id=c.site_id WHERE c.id=${t.scenarioId} AND c.deleted_at IS NULL AND s.deleted_at IS NULL AND stimapulse_private.is_org_member(s.organization_id, false))` }),
    uniqueIndex("assumption_sets_scenario_version_unique").on(
      t.scenarioId,
      t.version,
    ),
    check("assumption_sets_version_positive", sql`${t.version} >= 1`),
  ],
).enableRLS();

export const RUN_STATUSES = [
  "queued",
  "running",
  "succeeded",
  "failed",
  "cancelled",
] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];

export const RUN_AUTHORITIES = [
  "illustrative",
  "preview",
  "authoritative",
] as const;
export type RunAuthority = (typeof RUN_AUTHORITIES)[number];

export const calculationRuns = pgTable(
  "calculation_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    scenarioId: uuid("scenario_id")
      .notNull()
      .references(() => scenarios.id, { onDelete: "cascade" }),
    assumptionSetId: uuid("assumption_set_id")
      .notNull()
      .references(() => assumptionSets.id),
    engineName: text("engine_name").notNull(),
    engineVersion: text("engine_version").notNull(),
    schemaVersion: text("schema_version").notNull(),
    authority: text("authority").$type<RunAuthority>().notNull(),
    status: text("status").$type<RunStatus>().notNull().default("queued"),
    inputs: jsonb("inputs").notNull(),
    outputs: jsonb("outputs"),
    warnings: jsonb("warnings").notNull().default([]),
    degraded: jsonb("degraded").notNull().default([]),
    failureCode: text("failure_code"),
    failureMessage: text("failure_message"),
    idempotencyKey: text("idempotency_key"),
    requestedBy: text("requested_by").notNull(), // auth_user_id
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    // Cached one-time deep-analysis pass over this run's inputs/outputs from
    // the heavier AI model (see resolveHeavyModel), read by the fast chat
    // model instead of re-running the heavy model on every assistant
    // message. Null until first computed; computed at most once per run.
    aiAnalysis: text("ai_analysis"),
    aiAnalysisModel: text("ai_analysis_model"),
    aiAnalyzedAt: timestamp("ai_analyzed_at", { withTimezone: true }),
  },
  (t) => [
    pgPolicy("calculationRuns_read", { for: "select", to: "authenticated", using: sql`EXISTS (SELECT 1 FROM scenarios c JOIN sites s ON s.id=c.site_id WHERE c.id=${t.scenarioId} AND c.deleted_at IS NULL AND s.deleted_at IS NULL AND stimapulse_private.is_org_member(s.organization_id, false))` }),
    index("calculation_runs_scenario_created_idx").on(
      t.scenarioId,
      t.createdAt.desc(),
    ),
    index("calculation_runs_pending_idx")
      .on(t.status)
      .where(sql`${t.status} IN ('queued','running')`),
    uniqueIndex("calculation_runs_idempotency_unique")
      .on(t.idempotencyKey)
      .where(sql`${t.idempotencyKey} IS NOT NULL`),
    check(
      "calculation_runs_status_valid",
      sql`${t.status} IN ('queued','running','succeeded','failed','cancelled')`,
    ),
    check(
      "calculation_runs_authority_valid",
      sql`${t.authority} IN ('illustrative','preview','authoritative')`,
    ),
  ],
).enableRLS();

// Progress/audit trail for a run: queued → running → progress → terminal.
export const calculationRunEvents = pgTable(
  "calculation_run_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    runId: uuid("run_id")
      .notNull()
      .references(() => calculationRuns.id, { onDelete: "cascade" }),
    sequence: integer("sequence").notNull(),
    eventType: text("event_type").notNull(),
    payload: jsonb("payload").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    pgPolicy("calculationRunEvents_read", { for: "select", to: "authenticated", using: sql`EXISTS (SELECT 1 FROM calculation_runs r WHERE r.id=${t.runId})` }),
    uniqueIndex("calculation_run_events_run_seq_unique").on(
      t.runId,
      t.sequence,
    ),
  ],
).enableRLS();
