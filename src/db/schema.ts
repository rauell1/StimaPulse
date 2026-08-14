import { sql } from "drizzle-orm";
import {
  pgTable,
  uuid,
  text,
  integer,
  bigint,
  boolean,
  timestamp,
  jsonb,
  primaryKey,
  uniqueIndex,
  index,
  check,
  date,
  doublePrecision,
} from "drizzle-orm/pg-core";
import type { EmailCategory } from "@/lib/email/categories";

/**
 * Application schema (Phase 1 of the V1→V2 migration).
 *
 * Ownership boundary: Neon Auth owns its own user/session tables; every
 * reference to a user here is the opaque `auth_user_id` text column.
 * Tenancy rule: every org-scoped row carries organization_id (directly or
 * through its site/scenario chain) and every query must filter by it via
 * the central authorization layer - never from client-supplied org ids.
 *
 * See docs/DATABASE_DESIGN.md and docs/DOMAIN_CONTRACT.md.
 */

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
};

// ---------------------------------------------------------------------------
// Tenancy
// ---------------------------------------------------------------------------

export const organizations = pgTable(
  "organizations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    ...timestamps,
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    check(
      "organizations_name_length",
      sql`length(${t.name}) BETWEEN 1 AND 200`,
    ),
  ],
);

export const ORGANIZATION_ROLES = [
  "owner",
  "admin",
  "member",
  "viewer",
] as const;
export type OrganizationRole = (typeof ORGANIZATION_ROLES)[number];

export const organizationMembers = pgTable(
  "organization_members",
  {
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    authUserId: text("auth_user_id").notNull(),
    role: text("role").$type<OrganizationRole>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.organizationId, t.authUserId] }),
    // "my organizations" lookup on every request
    index("organization_members_auth_user_idx").on(t.authUserId),
    check(
      "organization_members_role_valid",
      sql`${t.role} IN ('owner','admin','member','viewer')`,
    ),
  ],
);

// ---------------------------------------------------------------------------
// Sites and scenarios
// ---------------------------------------------------------------------------

export const sites = pgTable(
  "sites",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    countryCode: text("country_code").notNull(), // ISO 3166-1 alpha-2
    timezone: text("timezone").notNull(), // IANA zone, e.g. Africa/Nairobi
    // Location + grid-connection details per DOMAIN_CONTRACT.md shapes.
    location: jsonb("location").notNull().default({}),
    gridConnection: jsonb("grid_connection").notNull().default({}),
    gridEnabled: boolean("grid_enabled").notNull().default(true),
    solarEnabled: boolean("solar_enabled").notNull().default(true),
    evChargingEnabled: boolean("ev_charging_enabled").notNull().default(true),
    waterPumpingEnabled: boolean("water_pumping_enabled").notNull().default(false),
    waterSourceType: text("water_source_type"),
    ...timestamps,
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("sites_org_name_unique").on(t.organizationId, t.name),
    index("sites_org_active_idx")
      .on(t.organizationId)
      .where(sql`${t.deletedAt} IS NULL`),
    check("sites_country_code_format", sql`${t.countryCode} ~ '^[A-Z]{2}$'`),
  ],
);

// ---------------------------------------------------------------------------
// Water & Pumping V2.1 - optional, site-scoped engineering assets
// ---------------------------------------------------------------------------

export const boreholeAssets = pgTable(
  "borehole_assets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    siteId: uuid("site_id").notNull().references(() => sites.id, { onDelete: "cascade" }),
    assetCode: text("asset_code").notNull(),
    name: text("name").notNull(),
    status: text("status").notNull().default("active"),
    intendedUse: text("intended_use").notNull().default("mixed"),
    latitude: doublePrecision("latitude"),
    longitude: doublePrecision("longitude"),
    countyRegion: text("county_region"),
    commissioningDate: date("commissioning_date"),
    drilledDepthM: doublePrecision("drilled_depth_m"),
    effectiveDepthM: doublePrecision("effective_depth_m"),
    boreholeDiameterMm: doublePrecision("borehole_diameter_mm"),
    casingDiameterMm: doublePrecision("casing_diameter_mm"),
    casingMaterial: text("casing_material"),
    casingDepthM: doublePrecision("casing_depth_m"),
    geologicalNotes: text("geological_notes"),
    drillingDate: date("drilling_date"),
    drillingContractor: text("drilling_contractor"),
    recommendedDrillingDepthM: doublePrecision("recommended_drilling_depth_m"),
    expectedYieldM3H: doublePrecision("expected_yield_m3h"),
    testedYieldM3H: doublePrecision("tested_yield_m3h"),
    aquiferInformation: text("aquifer_information"),
    groundwaterPotential: text("groundwater_potential"),
    // Confirmed engineering parameters (set from test-pumping review)
    safeDesignYieldM3H: doublePrecision("safe_design_yield_m3h"),
    maxPumpingHoursDay: doublePrecision("max_pumping_hours_day"),
    // Water demand planning
    demandM3Day: doublePrecision("demand_m3_day"),
    demandCategory: text("demand_category"),
    demandNotes: text("demand_notes"),
    ...timestamps,
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("borehole_assets_site_code_unique").on(t.siteId, t.assetCode),
    index("borehole_assets_org_site_idx").on(t.organizationId, t.siteId),
    check("borehole_assets_depths_nonnegative", sql`coalesce(${t.drilledDepthM}, 0) >= 0 AND coalesce(${t.effectiveDepthM}, 0) >= 0`),
  ],
);

export const testPumpingRecords = pgTable(
  "test_pumping_records",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    boreholeId: uuid("borehole_id").notNull().references(() => boreholeAssets.id, { onDelete: "cascade" }),
    testDate: date("test_date").notNull(),
    durationHours: doublePrecision("duration_hours"),
    pumpIntakeDepthM: doublePrecision("pump_intake_depth_m"),
    pumpingRateM3H: doublePrecision("pumping_rate_m3h").notNull(),
    staticWaterLevelM: doublePrecision("static_water_level_m").notNull(),
    pumpingWaterLevelM: doublePrecision("pumping_water_level_m").notNull(),
    drawdownM: doublePrecision("drawdown_m").notNull(),
    specificCapacityM3HPerM: doublePrecision("specific_capacity_m3h_per_m").notNull(),
    recoveryTimeMinutes: doublePrecision("recovery_time_minutes"),
    transmissivityM2Day: doublePrecision("transmissivity_m2_day"),
    safeDesignYieldM3H: doublePrecision("safe_design_yield_m3h"),
    maxPumpingHoursDay: doublePrecision("max_pumping_hours_day"),
    comments: text("comments"),
    createdBy: text("created_by").notNull(),
    ...timestamps,
  },
  (t) => [
    index("test_pumping_borehole_date_idx").on(t.boreholeId, t.testDate.desc()),
    check("test_pumping_levels_valid", sql`${t.pumpingWaterLevelM} > ${t.staticWaterLevelM}`),
    check("test_pumping_hours_valid", sql`${t.maxPumpingHoursDay} IS NULL OR (${t.maxPumpingHoursDay} >= 0 AND ${t.maxPumpingHoursDay} <= 24)`),
  ],
);

export const pumpAssets = pgTable("pump_assets", {
  id: uuid("id").primaryKey().defaultRandom(),
  boreholeId: uuid("borehole_id").notNull().references(() => boreholeAssets.id, { onDelete: "cascade" }),
  manufacturer: text("manufacturer"),
  model: text("model"),
  serialNumber: text("serial_number"),
  pumpType: text("pump_type").notNull().default("submersible"),
  ratedFlowM3H: doublePrecision("rated_flow_m3h"),
  ratedHeadM: doublePrecision("rated_head_m"),
  ratedPowerKw: doublePrecision("rated_power_kw"),
  motorEfficiency: doublePrecision("motor_efficiency"),
  installationDepthM: doublePrecision("installation_depth_m"),
  installationDate: date("installation_date"),
  ...timestamps,
});

export const waterTanks = pgTable("water_tanks", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  siteId: uuid("site_id").notNull().references(() => sites.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  capacityM3: doublePrecision("capacity_m3").notNull(),
  usableFraction: doublePrecision("usable_fraction").notNull().default(1),
  elevationM: doublePrecision("elevation_m"),
  ...timestamps,
}, (t) => [
  index("water_tanks_org_site_idx").on(t.organizationId, t.siteId),
  check("water_tanks_capacity_valid", sql`${t.capacityM3} >= 0`),
  check("water_tanks_usable_fraction_valid", sql`${t.usableFraction} > 0 AND ${t.usableFraction} <= 1`),
]);

export const waterAssetDocuments = pgTable("water_asset_documents", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  boreholeId: uuid("borehole_id").notNull().references(() => boreholeAssets.id, { onDelete: "cascade" }),
  category: text("category").notNull(),
  title: text("title").notNull(),
  objectKey: text("object_key").notNull(),
  mimeType: text("mime_type").notNull(),
  uploadedBy: text("uploaded_by").notNull(),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("water_documents_org_borehole_idx").on(t.organizationId, t.boreholeId)]);

export const waterAssetEvents = pgTable("water_asset_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  boreholeId: uuid("borehole_id").notNull().references(() => boreholeAssets.id, { onDelete: "cascade" }),
  eventDate: date("event_date").notNull(),
  eventType: text("event_type").notNull(),
  title: text("title").notNull(),
  notes: text("notes"),
  createdBy: text("created_by").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("water_events_borehole_date_idx").on(t.boreholeId, t.eventDate.desc())]);

// Manual / demo telemetry readings — used before real IoT hardware is connected
export const waterManualReadings = pgTable("water_manual_readings", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  boreholeId: uuid("borehole_id").notNull().references(() => boreholeAssets.id, { onDelete: "cascade" }),
  readingDate: date("reading_date").notNull(),
  staticWaterLevelM: doublePrecision("static_water_level_m"),
  pumpingWaterLevelM: doublePrecision("pumping_water_level_m"),
  flowM3H: doublePrecision("flow_m3h"),
  powerKw: doublePrecision("power_kw"),
  tankLevelM3: doublePrecision("tank_level_m3"),
  notes: text("notes"),
  createdBy: text("created_by").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("water_readings_borehole_date_idx").on(t.boreholeId, t.readingDate.desc()),
  index("water_readings_org_idx").on(t.organizationId),
]);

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
    // Latest assumption-set version in use; history stays in assumption_sets.
    activeAssumptionSetId: uuid("active_assumption_set_id"),
    ...timestamps,
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("scenarios_site_name_unique").on(t.siteId, t.name),
    index("scenarios_site_idx").on(t.siteId),
    index("scenarios_site_created_idx").on(t.siteId, t.createdAt.desc()),
    check(
      "scenarios_status_valid",
      sql`${t.status} IN ('draft','active','archived')`,
    ),
  ],
);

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
    // Full normalized assumptions per DOMAIN_CONTRACT.md.
    data: jsonb("data").notNull(),
    // Regional/tariff data versions this set was authored against.
    regionalDataVersions: jsonb("regional_data_versions")
      .notNull()
      .default({}),
    createdBy: text("created_by").notNull(), // auth_user_id
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("assumption_sets_scenario_version_unique").on(
      t.scenarioId,
      t.version,
    ),
    check("assumption_sets_version_positive", sql`${t.version} >= 1`),
  ],
);

// ---------------------------------------------------------------------------
// Calculation runs (immutable once terminal)
// ---------------------------------------------------------------------------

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
    // Client-safe only - never a stack trace or internals.
    failureMessage: text("failure_message"),
    idempotencyKey: text("idempotency_key"),
    requestedBy: text("requested_by").notNull(), // auth_user_id
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("calculation_runs_scenario_created_idx").on(
      t.scenarioId,
      t.createdAt.desc(),
    ),
    // Worker queue scan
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
);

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
    uniqueIndex("calculation_run_events_run_seq_unique").on(
      t.runId,
      t.sequence,
    ),
  ],
);

// ---------------------------------------------------------------------------
// Regional data (versioned, provenance-carrying; never hardcoded in engines)
// ---------------------------------------------------------------------------

export const PRESET_COMPLETENESS = ["complete", "partial"] as const;
export type PresetCompleteness = (typeof PRESET_COMPLETENESS)[number];

export const regionalPresets = pgTable(
  "regional_presets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Stable human-readable identity, e.g. "ke-kplc-grid".
    slug: text("slug").notNull(),
    version: integer("version").notNull(),
    countryCode: text("country_code").notNull(),
    admin1: text("admin1"),
    utility: text("utility").notNull(),
    currency: text("currency").notNull(), // ISO 4217
    gridEmissionsKgCo2PerKwh: text("grid_emissions_kg_co2_per_kwh"), // numeric-as-text, nullable when unsourced
    nominalVoltageV: integer("nominal_voltage_v").notNull(),
    frequencyHz: integer("frequency_hz").notNull(),
    // Solar-resource reference + default financial assumptions.
    data: jsonb("data").notNull().default({}),
    source: text("source").notNull(),
    sourceUrl: text("source_url"),
    lastReviewed: date("last_reviewed").notNull(),
    completeness: text("completeness")
      .$type<PresetCompleteness>()
      .notNull()
      .default("partial"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("regional_presets_slug_version_unique").on(t.slug, t.version),
    index("regional_presets_country_idx").on(t.countryCode),
    check(
      "regional_presets_completeness_valid",
      sql`${t.completeness} IN ('complete','partial')`,
    ),
    check(
      "regional_presets_country_format",
      sql`${t.countryCode} ~ '^[A-Z]{2}$'`,
    ),
  ],
);

export const tariffProfiles = pgTable(
  "tariff_profiles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Exactly one owner: a regional preset (built-in) or an organization
    // (custom tariff). Enforced by check constraint below.
    regionalPresetId: uuid("regional_preset_id").references(
      () => regionalPresets.id,
      { onDelete: "cascade" },
    ),
    organizationId: uuid("organization_id").references(
      () => organizations.id,
      { onDelete: "cascade" },
    ),
    name: text("name").notNull(),
    version: integer("version").notNull().default(1),
    currency: text("currency").notNull(),
    // TariffStructure per DOMAIN_CONTRACT.md: energy charges with ToU
    // windows, demand charges, fixed charges, taxes/levies, export rule.
    structure: jsonb("structure").notNull(),
    effectiveFrom: date("effective_from").notNull(),
    source: text("source").notNull(),
    lastReviewed: date("last_reviewed").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("tariff_profiles_preset_idx").on(t.regionalPresetId),
    index("tariff_profiles_org_idx").on(t.organizationId),
    check(
      "tariff_profiles_exactly_one_owner",
      sql`(${t.regionalPresetId} IS NULL) <> (${t.organizationId} IS NULL)`,
    ),
  ],
);

// ---------------------------------------------------------------------------
// Assets, reports, audit
// ---------------------------------------------------------------------------

export const uploadedAssets = pgTable(
  "uploaded_assets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    // Random storage key - never derived from user input.
    objectKey: text("object_key").notNull(),
    fileName: text("file_name").notNull(),
    contentType: text("content_type").notNull(),
    byteSize: bigint("byte_size", { mode: "number" }).notNull(),
    scanStatus: text("scan_status").notNull().default("pending"),
    uploadedBy: text("uploaded_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("uploaded_assets_object_key_unique").on(t.objectKey),
    index("uploaded_assets_org_idx").on(t.organizationId),
    check("uploaded_assets_byte_size_positive", sql`${t.byteSize} > 0`),
  ],
);

export const generatedReports = pgTable(
  "generated_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    // Reports come from persisted authoritative runs only.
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
    uniqueIndex("generated_reports_run_format_unique").on(
      t.calculationRunId,
      t.format,
    ),
    index("generated_reports_org_created_idx").on(
      t.organizationId,
      t.createdAt.desc(),
    ),
  ],
);

/**
 * Sizing component catalog, stored as a versioned document per region. The
 * whole catalog is loaded at once by the sizing engine, so a normalized
 * five-table model would add joins without value; instead each row is one
 * curated, versioned catalog with provenance. Panels/inverters/batteries/
 * cables/costBook are validated jsonb matching the domain sizing types.
 */
export const sizingCatalogs = pgTable(
  "sizing_catalogs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull(), // e.g. "kenya"
    version: text("version").notNull(),
    region: text("region").notNull(), // ISO country / region code
    currency: text("currency").notNull(),
      source: text("source").notNull(),
      governance: jsonb("governance"),
      isActive: boolean("is_active").notNull().default(true),
    panels: jsonb("panels").notNull(),
    inverters: jsonb("inverters").notNull(),
    batteries: jsonb("batteries").notNull(),
    cables: jsonb("cables").notNull(),
    costBook: jsonb("cost_book").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("sizing_catalogs_slug_version_unique").on(t.slug, t.version),
    index("sizing_catalogs_region_active_idx")
      .on(t.region)
      .where(sql`${t.isActive}`),
  ],
);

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
    /** Org synthesized at import time to hold this user's V1 data. */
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
);

// ---------------------------------------------------------------------------
// Email newsletter subscription
// ---------------------------------------------------------------------------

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
 *
 * Broadcasts to this list are gated on explicit owner approval (see
 * docs/EMAIL_BRANDING.md); only per-recipient transactional email
 * (confirm/welcome/unsubscribe) is sent automatically.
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
);

// ---------------------------------------------------------------------------
// Early-access waitlist
// ---------------------------------------------------------------------------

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
);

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
    index("audit_events_org_created_idx").on(
      t.organizationId,
      t.createdAt.desc(),
    ),
  ],
);

// ---------------------------------------------------------------------------
// Decision platform V2.2: market data, optimization, mobility, finance,
// procurement, and vendor-neutral operations evidence.
// ---------------------------------------------------------------------------

export const marketDataRecords = pgTable("market_data_records", {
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
}, (t) => [
  uniqueIndex("market_data_org_type_country_version_unique").on(t.organizationId, t.type, t.countryCode, t.version),
  index("market_data_org_status_idx").on(t.organizationId, t.reviewStatus),
  check("market_data_country_format", sql`${t.countryCode} ~ '^[A-Z]{2}$'`),
  check("market_data_review_status_valid", sql`${t.reviewStatus} IN ('draft','in-review','approved','rejected','superseded')`),
  check("market_data_completeness_valid", sql`${t.completeness} IN ('partial','complete')`),
]);

export const optimizationStudies = pgTable("optimization_studies", {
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
}, (t) => [
  index("optimization_studies_org_created_idx").on(t.organizationId, t.createdAt.desc()),
  check("optimization_studies_status_valid", sql`${t.status} IN ('queued','running','succeeded','failed','cancelled')`),
]);

export const fleetAssets = pgTable("fleet_assets", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  siteId: uuid("site_id").notNull().references(() => sites.id, { onDelete: "cascade" }),
  assetType: text("asset_type").notNull(),
  name: text("name").notNull(),
  externalId: text("external_id"),
  specifications: jsonb("specifications").notNull().default({}),
  status: text("status").notNull().default("planned"),
  ...timestamps,
}, (t) => [
  index("fleet_assets_org_site_idx").on(t.organizationId, t.siteId),
  check("fleet_assets_type_valid", sql`${t.assetType} IN ('vehicle','charger','swap-cabinet','transformer')`),
]);

export const financeCases = pgTable("finance_cases", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  scenarioId: uuid("scenario_id").notNull().references(() => scenarios.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  structureType: text("structure_type").notNull(),
  assumptions: jsonb("assumptions").notNull(),
  results: jsonb("results").notNull(),
  createdBy: text("created_by").notNull(),
  ...timestamps,
}, (t) => [index("finance_cases_org_scenario_idx").on(t.organizationId, t.scenarioId)]);

export const procurementRfqs = pgTable("procurement_rfqs", {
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
}, (t) => [
  index("procurement_rfqs_org_created_idx").on(t.organizationId, t.createdAt.desc()),
  check("procurement_rfqs_status_valid", sql`${t.status} IN ('draft','issued','closed','awarded','cancelled')`),
]);

export const supplierQuotes = pgTable("supplier_quotes", {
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
}, (t) => [index("supplier_quotes_org_rfq_idx").on(t.organizationId, t.rfqId)]);

export const telemetryConnections = pgTable("telemetry_connections", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  siteId: uuid("site_id").notNull().references(() => sites.id, { onDelete: "cascade" }),
  provider: text("provider").notNull(),
  externalSiteId: text("external_site_id").notNull(),
  status: text("status").notNull().default("pending"),
  lastSynchronizedAt: timestamp("last_synchronized_at", { withTimezone: true }),
  configuration: jsonb("configuration").notNull().default({}),
  ...timestamps,
}, (t) => [
  uniqueIndex("telemetry_connections_org_provider_site_unique").on(t.organizationId, t.provider, t.externalSiteId),
  index("telemetry_connections_org_site_idx").on(t.organizationId, t.siteId),
  check("telemetry_connections_status_valid", sql`${t.status} IN ('pending','active','degraded','disabled')`),
]);

export const telemetrySamples = pgTable("telemetry_samples", {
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
}, (t) => [
  uniqueIndex("telemetry_samples_connection_time_device_unique").on(t.connectionId, t.recordedAt, t.sourceDeviceId),
  index("telemetry_samples_org_site_time_idx").on(t.organizationId, t.siteId, t.recordedAt.desc()),
  check("telemetry_samples_quality_valid", sql`${t.quality} IN ('measured','estimated','missing','stale')`),
]);
