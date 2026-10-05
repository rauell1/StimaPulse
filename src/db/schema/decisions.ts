import { tenantPolicies } from "./rls";
import { sql } from "drizzle-orm";
import {
  pgTable,
  uuid,
  text,
  integer,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
  check,
  date,
  doublePrecision,
} from "drizzle-orm/pg-core";
import { timestamps } from "./_shared";
import { organizations } from "./tenancy";
import { sites } from "./sites";
import { scenarios } from "./planning";

export const marketDataRecords = pgTable(
  "market_data_records",
  {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  type: text("type").notNull(),
  countryCode: text("country_code").notNull(),
  admin1: text("admin1"),
  utility: text("utility"),
  currency: text("currency"),
  version: text("version").notNull(),
  effectiveFrom: date("effective_from").notNull(),
  effectiveTo: date("effective_to"),
  sourceUrl: text("source_url").notNull(),
  sourceTitle: text("source_title").notNull(),
  payload: jsonb("payload").notNull(),
  completeness: text("completeness").notNull().default("partial"),
  reviewStatus: text("review_status").notNull().default("draft"),
  reviewedBy: text("reviewed_by"),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  notes: text("notes").notNull().default(""),
  ...timestamps,
},
  (t) => [
  uniqueIndex("market_data_org_type_country_version_unique").on(t.organizationId, t.type, t.countryCode, t.version),
  index("market_data_org_status_idx").on(t.organizationId, t.reviewStatus),
  check("market_data_country_format", sql`${t.countryCode} ~ '^[A-Z]{2}$'`),
  check("market_data_review_status_valid", sql`${t.reviewStatus} IN ('draft','in-review','approved','rejected','superseded')`),
  check("market_data_completeness_valid", sql`${t.completeness} IN ('partial','complete')`),

    ...tenantPolicies("marketDataRecords_isolation", t.organizationId),
  ],
);

export const optimizationStudies = pgTable(
  "optimization_studies",
  {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  scenarioId: uuid("scenario_id").notNull().references(() => scenarios.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("queued"),
  objective: text("objective").notNull(),
  problem: jsonb("problem").notNull(),
  candidates: jsonb("candidates").notNull().default([]),
  requestedBy: text("requested_by").notNull(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  ...timestamps,
},
  (t) => [
  index("optimization_studies_org_created_idx").on(t.organizationId, t.createdAt.desc()),
  check("optimization_studies_status_valid", sql`${t.status} IN ('queued','running','succeeded','failed','cancelled')`),

    ...tenantPolicies("optimizationStudies_isolation", t.organizationId),
  ],
);

export const fleetAssets = pgTable(
  "fleet_assets",
  {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  siteId: uuid("site_id").notNull().references(() => sites.id, { onDelete: "cascade" }),
  assetType: text("asset_type").notNull(),
  name: text("name").notNull(),
  externalId: text("external_id"),
  specifications: jsonb("specifications").notNull().default({}),
  status: text("status").notNull().default("planned"),
  ...timestamps,
},
  (t) => [
  index("fleet_assets_org_site_idx").on(t.organizationId, t.siteId),
  check("fleet_assets_type_valid", sql`${t.assetType} IN ('vehicle','charger','swap-cabinet','transformer')`),

    ...tenantPolicies("fleetAssets_isolation", t.organizationId),
  ],
);

export const financeCases = pgTable(
  "finance_cases",
  {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  scenarioId: uuid("scenario_id").notNull().references(() => scenarios.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  structureType: text("structure_type").notNull(),
  assumptions: jsonb("assumptions").notNull(),
  results: jsonb("results").notNull(),
  createdBy: text("created_by").notNull(),
  ...timestamps,
},
  (t) => [index("finance_cases_org_scenario_idx").on(t.organizationId, t.scenarioId),
    ...tenantPolicies("financeCases_isolation", t.organizationId),
  ],
);

export const procurementRfqs = pgTable(
  "procurement_rfqs",
  {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  scenarioId: uuid("scenario_id").notNull().references(() => scenarios.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  status: text("status").notNull().default("draft"),
  evaluationCurrency: text("evaluation_currency").notNull(),
  lines: jsonb("lines").notNull(),
  issuedAt: timestamp("issued_at", { withTimezone: true }),
  closesAt: timestamp("closes_at", { withTimezone: true }),
  awardedQuoteId: uuid("awarded_quote_id"),
  createdBy: text("created_by").notNull(),
  ...timestamps,
},
  (t) => [
  index("procurement_rfqs_org_created_idx").on(t.organizationId, t.createdAt.desc()),
  check("procurement_rfqs_status_valid", sql`${t.status} IN ('draft','issued','closed','awarded','cancelled')`),

    ...tenantPolicies("procurementRfqs_isolation", t.organizationId),
  ],
);

export const supplierInvitations = pgTable(
  "supplier_invitations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    rfqId: uuid("rfq_id").notNull().references(() => procurementRfqs.id, { onDelete: "cascade" }),
    supplierEmail: text("supplier_email").notNull(),
    token: text("token").notNull().unique(),
    status: text("status").notNull().default("pending"), // pending, viewed, submitted, revoked
    viewedAt: timestamp("viewed_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    invitedBy: text("invited_by").notNull(), // authUserId of the client
    ...timestamps,
  },
  (t) => [
    index("supplier_invitations_rfq_idx").on(t.rfqId),
    index("supplier_invitations_token_idx").on(t.token),
    uniqueIndex("supplier_invitations_rfq_email_unique").on(t.rfqId, t.supplierEmail),
    check("supplier_invitations_status_valid", sql`${t.status} IN ('pending','viewed','submitted','revoked')`),
    ...tenantPolicies("supplierInvitations_isolation", t.organizationId),
  ]
);

export const supplierQuotes = pgTable(
  "supplier_quotes",
  {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  rfqId: uuid("rfq_id").notNull().references(() => procurementRfqs.id, { onDelete: "cascade" }),
  supplierId: text("supplier_id").notNull(),
  currency: text("currency").notNull(),
  validUntil: date("valid_until").notNull(),
  leadTimeDays: integer("lead_time_days").notNull(),
  warrantyYears: doublePrecision("warranty_years").notNull(),
  quote: jsonb("quote").notNull(),
  normalized: jsonb("normalized").notNull(),
  submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
},
  (t) => [
    index("supplier_quotes_org_rfq_idx").on(t.organizationId, t.rfqId),
    uniqueIndex("supplier_quotes_rfq_supplier_unique").on(t.rfqId, t.supplierId),
    ...tenantPolicies("supplierQuotes_isolation", t.organizationId, sql` supplier_id = auth.user_id() AND stimapulse_private.is_org_active(${t.organizationId})`),
  ],
);

export const telemetryConnections = pgTable(
  "telemetry_connections",
  {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  siteId: uuid("site_id").notNull().references(() => sites.id, { onDelete: "cascade" }),
  provider: text("provider").notNull(),
  externalSiteId: text("external_site_id").notNull(),
  status: text("status").notNull().default("pending"),
  lastSynchronizedAt: timestamp("last_synchronized_at", { withTimezone: true }),
  configuration: jsonb("configuration").notNull().default({}),
  ...timestamps,
},
  (t) => [
  uniqueIndex("telemetry_connections_org_provider_site_unique").on(t.organizationId, t.provider, t.externalSiteId),
  index("telemetry_connections_org_site_idx").on(t.organizationId, t.siteId),
  check("telemetry_connections_status_valid", sql`${t.status} IN ('pending','active','degraded','disabled')`),

    ...tenantPolicies("telemetryConnections_isolation", t.organizationId),
  ],
);

export const telemetrySamples = pgTable(
  "telemetry_samples",
  {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  siteId: uuid("site_id").notNull().references(() => sites.id, { onDelete: "cascade" }),
  connectionId: uuid("connection_id").notNull().references(() => telemetryConnections.id, { onDelete: "cascade" }),
  recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull(),
  intervalMinutes: integer("interval_minutes").notNull(),
  sourceDeviceId: text("source_device_id").notNull(),
  measurements: jsonb("measurements").notNull(),
  quality: text("quality").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
},
  (t) => [
  uniqueIndex("telemetry_samples_connection_time_device_unique").on(t.connectionId, t.recordedAt, t.sourceDeviceId),
  index("telemetry_samples_org_site_time_idx").on(t.organizationId, t.siteId, t.recordedAt.desc()),
  check("telemetry_samples_quality_valid", sql`${t.quality} IN ('measured','estimated','missing','stale')`),

    ...tenantPolicies("telemetrySamples_isolation", t.organizationId),
  ],
);
