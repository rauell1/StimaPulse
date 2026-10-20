import { tenantPolicies } from "./rls";
import { sql } from "drizzle-orm";
import {
  pgTable,
  uuid,
  text,
  boolean,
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

/**
 * The people or businesses an organization plans for. A customer owns any
 * number of projects (sites); a project without a customer is the
 * organization's own.
 */
export const customers = pgTable(
  "customers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    contactName: text("contact_name"),
    phone: text("phone"),
    email: text("email"),
    notes: text("notes"),
    ...timestamps,
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("customers_org_name_unique")
      .on(t.organizationId, sql`lower(${t.name})`)
      .where(sql`${t.deletedAt} IS NULL`),
    index("customers_org_active_idx")
      .on(t.organizationId)
      .where(sql`${t.deletedAt} IS NULL`),
    check("customers_name_length", sql`length(${t.name}) BETWEEN 1 AND 200`),
    check("customers_contact_length", sql`${t.contactName} IS NULL OR length(${t.contactName}) <= 200`),
    check("customers_phone_length", sql`${t.phone} IS NULL OR length(${t.phone}) <= 40`),
    check("customers_email_length", sql`${t.email} IS NULL OR length(${t.email}) <= 254`),
    check("customers_notes_length", sql`${t.notes} IS NULL OR length(${t.notes}) <= 2000`),
    ...tenantPolicies("customers_isolation", t.organizationId),
  ],
);

export const sites = pgTable(
  "sites",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    customerId: uuid("customer_id").references(() => customers.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    countryCode: text("country_code").notNull(), // ISO 3166-1 alpha-2
    timezone: text("timezone").notNull(), // IANA zone, e.g. Africa/Nairobi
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
    index("sites_customer_idx").on(t.customerId),
    index("sites_org_active_idx")
      .on(t.organizationId)
      .where(sql`${t.deletedAt} IS NULL`),
    check("sites_country_code_format", sql`${t.countryCode} ~ '^[A-Z]{2}$'`),
    check(
      "sites_timezone_length",
      sql`length(${t.timezone}) BETWEEN 1 AND 50`,
    ),
    ...tenantPolicies("sites_isolation", t.organizationId),
  ],
);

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
    safeDesignYieldM3H: doublePrecision("safe_design_yield_m3h"),
    maxPumpingHoursDay: doublePrecision("max_pumping_hours_day"),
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

export const waterWorkflowRecords = pgTable("water_workflow_records", {
  id: uuid("id").primaryKey(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  boreholeId: uuid("borehole_id").notNull().references(() => boreholeAssets.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  title: text("title").notNull(),
  recordDate: date("record_date").notNull(),
  data: jsonb("data").notNull(),
  summary: jsonb("summary").notNull(),
  schemaVersion: text("schema_version").notNull().default("1"),
  createdBy: text("created_by").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("water_workflow_org_borehole_date_idx").on(t.organizationId, t.boreholeId, t.createdAt.desc()),
  check("water_workflow_kind_valid", sql`${t.kind} IN ('survey-drilling','test-series','camera','flushing','water-quality','equipment','solarization','quotation','service')`),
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
