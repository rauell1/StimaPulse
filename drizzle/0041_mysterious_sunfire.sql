CREATE TABLE "engineering_knowledge_chunks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"source_id" uuid NOT NULL,
	"category" text NOT NULL,
	"chunk_index" integer NOT NULL,
	"section" text,
	"page_start" integer,
	"page_end" integer,
	"content" text NOT NULL,
	"content_sha256" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "engineering_knowledge_chunk_category_valid" CHECK ("engineering_knowledge_chunks"."category" IN ('standard','regulation','pvsyst')),
	CONSTRAINT "engineering_knowledge_chunk_order_valid" CHECK ("engineering_knowledge_chunks"."chunk_index" >= 0),
	CONSTRAINT "engineering_knowledge_chunk_pages_valid" CHECK ("engineering_knowledge_chunks"."page_start" IS NULL OR ("engineering_knowledge_chunks"."page_start" > 0 AND "engineering_knowledge_chunks"."page_end" >= "engineering_knowledge_chunks"."page_start")),
	CONSTRAINT "engineering_knowledge_chunk_hash_valid" CHECK ("engineering_knowledge_chunks"."content_sha256" ~ '^[a-f0-9]{64}$')
);
--> statement-breakpoint
ALTER TABLE "engineering_knowledge_chunks" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "engineering_knowledge_sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"uploaded_asset_id" uuid NOT NULL,
	"category" text NOT NULL,
	"source_title" text NOT NULL,
	"content_sha256" text NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"extracted_data" jsonb,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"started_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "engineering_knowledge_category_valid" CHECK ("engineering_knowledge_sources"."category" IN ('standard','regulation','pvsyst','supplier-pricelist','kplc-tariff')),
	CONSTRAINT "engineering_knowledge_status_valid" CHECK ("engineering_knowledge_sources"."status" IN ('queued','processing','indexed','review-required','failed')),
	CONSTRAINT "engineering_knowledge_hash_valid" CHECK ("engineering_knowledge_sources"."content_sha256" ~ '^[a-f0-9]{64}$')
);
--> statement-breakpoint
ALTER TABLE "engineering_knowledge_sources" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "engineering_knowledge_chunks" ADD CONSTRAINT "engineering_knowledge_chunks_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "engineering_knowledge_chunks" ADD CONSTRAINT "engineering_knowledge_chunks_source_id_engineering_knowledge_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."engineering_knowledge_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "engineering_knowledge_sources" ADD CONSTRAINT "engineering_knowledge_sources_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "engineering_knowledge_sources" ADD CONSTRAINT "engineering_knowledge_sources_uploaded_asset_id_uploaded_assets_id_fk" FOREIGN KEY ("uploaded_asset_id") REFERENCES "public"."uploaded_assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "engineering_knowledge_chunk_order_unique" ON "engineering_knowledge_chunks" USING btree ("source_id","chunk_index");--> statement-breakpoint
CREATE INDEX "engineering_knowledge_chunks_org_category_idx" ON "engineering_knowledge_chunks" USING btree ("organization_id","category");--> statement-breakpoint
CREATE INDEX "engineering_knowledge_chunks_search_idx" ON "engineering_knowledge_chunks" USING gin (to_tsvector('english', "content"));--> statement-breakpoint
CREATE UNIQUE INDEX "engineering_knowledge_asset_category_unique" ON "engineering_knowledge_sources" USING btree ("uploaded_asset_id","category");--> statement-breakpoint
CREATE INDEX "engineering_knowledge_org_status_idx" ON "engineering_knowledge_sources" USING btree ("organization_id","status");--> statement-breakpoint
CREATE POLICY "engineeringKnowledgeChunks_read" ON "engineering_knowledge_chunks" AS PERMISSIVE FOR SELECT TO "authenticated" USING (stimapulse_private.is_org_member("engineering_knowledge_chunks"."organization_id", false));--> statement-breakpoint
CREATE POLICY "engineeringKnowledgeChunks_insert" ON "engineering_knowledge_chunks" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (stimapulse_private.is_org_member("engineering_knowledge_chunks"."organization_id", true));--> statement-breakpoint
CREATE POLICY "engineeringKnowledgeChunks_update" ON "engineering_knowledge_chunks" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (stimapulse_private.is_org_member("engineering_knowledge_chunks"."organization_id", true)) WITH CHECK (stimapulse_private.is_org_member("engineering_knowledge_chunks"."organization_id", true));--> statement-breakpoint
CREATE POLICY "engineeringKnowledgeChunks_delete" ON "engineering_knowledge_chunks" AS PERMISSIVE FOR DELETE TO "authenticated" USING (stimapulse_private.is_org_member("engineering_knowledge_chunks"."organization_id", true));--> statement-breakpoint
CREATE POLICY "engineeringKnowledgeSources_read" ON "engineering_knowledge_sources" AS PERMISSIVE FOR SELECT TO "authenticated" USING (stimapulse_private.is_org_member("engineering_knowledge_sources"."organization_id", false));--> statement-breakpoint
CREATE POLICY "engineeringKnowledgeSources_insert" ON "engineering_knowledge_sources" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (stimapulse_private.is_org_member("engineering_knowledge_sources"."organization_id", true));--> statement-breakpoint
CREATE POLICY "engineeringKnowledgeSources_update" ON "engineering_knowledge_sources" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (stimapulse_private.is_org_member("engineering_knowledge_sources"."organization_id", true)) WITH CHECK (stimapulse_private.is_org_member("engineering_knowledge_sources"."organization_id", true));--> statement-breakpoint
CREATE POLICY "engineeringKnowledgeSources_delete" ON "engineering_knowledge_sources" AS PERMISSIVE FOR DELETE TO "authenticated" USING (stimapulse_private.is_org_member("engineering_knowledge_sources"."organization_id", true));