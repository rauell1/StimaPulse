import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { organizations } from "./tenancy";
import { uploadedAssets } from "./operations";
import { tenantPolicies } from "./rls";

export const engineeringKnowledgeSources = pgTable(
  "engineering_knowledge_sources",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    uploadedAssetId: uuid("uploaded_asset_id").notNull().references(() => uploadedAssets.id, { onDelete: "cascade" }),
    category: text("category").notNull(),
    sourceTitle: text("source_title").notNull(),
    contentSha256: text("content_sha256").notNull(),
    status: text("status").notNull().default("queued"),
    extractedData: jsonb("extracted_data").$type<Record<string, unknown>>(),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("engineering_knowledge_asset_category_unique").on(table.uploadedAssetId, table.category),
    index("engineering_knowledge_org_status_idx").on(table.organizationId, table.status),
    check("engineering_knowledge_category_valid", sql`${table.category} IN ('standard','regulation','pvsyst','supplier-pricelist','kplc-tariff')`),
    check("engineering_knowledge_status_valid", sql`${table.status} IN ('queued','processing','indexed','review-required','failed')`),
    check("engineering_knowledge_hash_valid", sql`${table.contentSha256} ~ '^[a-f0-9]{64}$'`),
    ...tenantPolicies("engineeringKnowledgeSources", table.organizationId),
  ],
);

export const engineeringKnowledgeChunks = pgTable(
  "engineering_knowledge_chunks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    sourceId: uuid("source_id").notNull().references(() => engineeringKnowledgeSources.id, { onDelete: "cascade" }),
    category: text("category").notNull(),
    chunkIndex: integer("chunk_index").notNull(),
    section: text("section"),
    pageStart: integer("page_start"),
    pageEnd: integer("page_end"),
    content: text("content").notNull(),
    contentSha256: text("content_sha256").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("engineering_knowledge_chunk_order_unique").on(table.sourceId, table.chunkIndex),
    index("engineering_knowledge_chunks_org_category_idx").on(table.organizationId, table.category),
    index("engineering_knowledge_chunks_search_idx").using("gin", sql`to_tsvector('english', ${table.content})`),
    check("engineering_knowledge_chunk_category_valid", sql`${table.category} IN ('standard','regulation','pvsyst')`),
    check("engineering_knowledge_chunk_order_valid", sql`${table.chunkIndex} >= 0`),
    check("engineering_knowledge_chunk_pages_valid", sql`${table.pageStart} IS NULL OR (${table.pageStart} > 0 AND ${table.pageEnd} >= ${table.pageStart})`),
    check("engineering_knowledge_chunk_hash_valid", sql`${table.contentSha256} ~ '^[a-f0-9]{64}$'`),
    ...tenantPolicies("engineeringKnowledgeChunks", table.organizationId),
  ],
);
