CREATE TABLE "borehole_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"site_id" uuid NOT NULL,
	"asset_code" text NOT NULL,
	"name" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"intended_use" text DEFAULT 'mixed' NOT NULL,
	"latitude" double precision,
	"longitude" double precision,
	"county_region" text,
	"commissioning_date" date,
	"drilled_depth_m" double precision,
	"effective_depth_m" double precision,
	"borehole_diameter_mm" double precision,
	"casing_diameter_mm" double precision,
	"casing_material" text,
	"casing_depth_m" double precision,
	"geological_notes" text,
	"drilling_date" date,
	"drilling_contractor" text,
	"recommended_drilling_depth_m" double precision,
	"expected_yield_m3h" double precision,
	"tested_yield_m3h" double precision,
	"aquifer_information" text,
	"groundwater_potential" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "borehole_assets_depths_nonnegative" CHECK (coalesce("borehole_assets"."drilled_depth_m", 0) >= 0 AND coalesce("borehole_assets"."effective_depth_m", 0) >= 0)
);
--> statement-breakpoint
CREATE TABLE "pump_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"borehole_id" uuid NOT NULL,
	"manufacturer" text,
	"model" text,
	"serial_number" text,
	"pump_type" text DEFAULT 'submersible' NOT NULL,
	"rated_flow_m3h" double precision,
	"rated_head_m" double precision,
	"rated_power_kw" double precision,
	"motor_efficiency" double precision,
	"installation_depth_m" double precision,
	"installation_date" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "test_pumping_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"borehole_id" uuid NOT NULL,
	"test_date" date NOT NULL,
	"duration_hours" double precision,
	"pump_intake_depth_m" double precision,
	"pumping_rate_m3h" double precision NOT NULL,
	"static_water_level_m" double precision NOT NULL,
	"pumping_water_level_m" double precision NOT NULL,
	"drawdown_m" double precision NOT NULL,
	"specific_capacity_m3h_per_m" double precision NOT NULL,
	"recovery_time_minutes" double precision,
	"transmissivity_m2_day" double precision,
	"safe_design_yield_m3h" double precision,
	"max_pumping_hours_day" double precision,
	"comments" text,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "test_pumping_levels_valid" CHECK ("test_pumping_records"."pumping_water_level_m" > "test_pumping_records"."static_water_level_m"),
	CONSTRAINT "test_pumping_hours_valid" CHECK ("test_pumping_records"."max_pumping_hours_day" IS NULL OR ("test_pumping_records"."max_pumping_hours_day" >= 0 AND "test_pumping_records"."max_pumping_hours_day" <= 24))
);
--> statement-breakpoint
CREATE TABLE "water_asset_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"borehole_id" uuid NOT NULL,
	"category" text NOT NULL,
	"title" text NOT NULL,
	"object_key" text NOT NULL,
	"mime_type" text NOT NULL,
	"uploaded_by" text NOT NULL,
	"confirmed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "water_asset_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"borehole_id" uuid NOT NULL,
	"event_date" date NOT NULL,
	"event_type" text NOT NULL,
	"title" text NOT NULL,
	"notes" text,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "water_tanks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"site_id" uuid NOT NULL,
	"name" text NOT NULL,
	"capacity_m3" double precision NOT NULL,
	"usable_fraction" double precision DEFAULT 1 NOT NULL,
	"elevation_m" double precision,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "water_tanks_capacity_valid" CHECK ("water_tanks"."capacity_m3" >= 0),
	CONSTRAINT "water_tanks_usable_fraction_valid" CHECK ("water_tanks"."usable_fraction" > 0 AND "water_tanks"."usable_fraction" <= 1)
);
--> statement-breakpoint
ALTER TABLE "sites" ADD COLUMN "water_pumping_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "sites" ADD COLUMN "water_source_type" text;--> statement-breakpoint
ALTER TABLE "borehole_assets" ADD CONSTRAINT "borehole_assets_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "borehole_assets" ADD CONSTRAINT "borehole_assets_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pump_assets" ADD CONSTRAINT "pump_assets_borehole_id_borehole_assets_id_fk" FOREIGN KEY ("borehole_id") REFERENCES "public"."borehole_assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_pumping_records" ADD CONSTRAINT "test_pumping_records_borehole_id_borehole_assets_id_fk" FOREIGN KEY ("borehole_id") REFERENCES "public"."borehole_assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "water_asset_documents" ADD CONSTRAINT "water_asset_documents_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "water_asset_documents" ADD CONSTRAINT "water_asset_documents_borehole_id_borehole_assets_id_fk" FOREIGN KEY ("borehole_id") REFERENCES "public"."borehole_assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "water_asset_events" ADD CONSTRAINT "water_asset_events_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "water_asset_events" ADD CONSTRAINT "water_asset_events_borehole_id_borehole_assets_id_fk" FOREIGN KEY ("borehole_id") REFERENCES "public"."borehole_assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "water_tanks" ADD CONSTRAINT "water_tanks_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "water_tanks" ADD CONSTRAINT "water_tanks_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "borehole_assets_site_code_unique" ON "borehole_assets" USING btree ("site_id","asset_code");--> statement-breakpoint
CREATE INDEX "borehole_assets_org_site_idx" ON "borehole_assets" USING btree ("organization_id","site_id");--> statement-breakpoint
CREATE INDEX "test_pumping_borehole_date_idx" ON "test_pumping_records" USING btree ("borehole_id","test_date" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "water_documents_org_borehole_idx" ON "water_asset_documents" USING btree ("organization_id","borehole_id");--> statement-breakpoint
CREATE INDEX "water_events_borehole_date_idx" ON "water_asset_events" USING btree ("borehole_id","event_date" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "water_tanks_org_site_idx" ON "water_tanks" USING btree ("organization_id","site_id");