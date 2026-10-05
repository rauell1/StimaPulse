import { sql } from "drizzle-orm";
import {
  pgTable,
  uuid,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
  check,
  date,
} from "drizzle-orm/pg-core";
import { organizations } from "./tenancy";

export const PRESET_COMPLETENESS = ["complete", "partial"] as const;
export type PresetCompleteness = (typeof PRESET_COMPLETENESS)[number];

export const regionalPresets = pgTable(
  "regional_presets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull(),
    version: integer("version").notNull(),
    countryCode: text("country_code").notNull(),
    admin1: text("admin1"),
    utility: text("utility").notNull(),
    currency: text("currency").notNull(), // ISO 4217
    gridEmissionsKgCo2PerKwh: text("grid_emissions_kg_co2_per_kwh"),
    nominalVoltageV: integer("nominal_voltage_v").notNull(),
    frequencyHz: integer("frequency_hz").notNull(),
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
    structure: jsonb("structure").notNull(),
    effectiveFrom: date("effective_from").notNull(),
    source: text("source").notNull(),
    lastReviewed: date("last_reviewed").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("tariff_profiles_org_version_unique").on(t.organizationId,t.name,t.version),
    index("tariff_profiles_preset_idx").on(t.regionalPresetId),
    index("tariff_profiles_org_idx").on(t.organizationId),
    check(
      "tariff_profiles_exactly_one_owner",
      sql`(${t.regionalPresetId} IS NULL) <> (${t.organizationId} IS NULL)`,
    ),
  ],
);

/**
 * Sizing component catalog, stored as a versioned document per region. The
 * whole catalog is loaded at once by the sizing engine, so a normalized
 * five-table model would add joins without value; instead each row is one
 * curated, versioned catalog with provenance.
 */
export const sizingCatalogs = pgTable(
  "sizing_catalogs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id").references(
      () => organizations.id,
      { onDelete: "cascade" },
    ),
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
    evChargers: jsonb("ev_chargers").notNull().default('[]'),
    costBook: jsonb("cost_book").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("sizing_catalogs_slug_version_unique")
      .on(t.slug, t.version)
      .where(sql`${t.organizationId} IS NULL`),
    uniqueIndex("sizing_catalogs_slug_version_org_unique")
      .on(t.slug, t.version, t.organizationId)
      .where(sql`${t.organizationId} IS NOT NULL`),
    index("sizing_catalogs_region_active_idx")
      .on(t.region)
      .where(sql`${t.isActive}`),
  ],
);
