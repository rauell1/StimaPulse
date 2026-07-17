CREATE TABLE "assumption_sets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"scenario_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"schema_version" text NOT NULL,
	"data" jsonb NOT NULL,
	"regional_data_versions" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assumption_sets_version_positive" CHECK ("assumption_sets"."version" >= 1)
);
--> statement-breakpoint
CREATE TABLE "audit_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"auth_user_id" text NOT NULL,
	"action" text NOT NULL,
	"subject_type" text NOT NULL,
	"subject_id" uuid,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "calculation_run_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"sequence" integer NOT NULL,
	"event_type" text NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "calculation_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"scenario_id" uuid NOT NULL,
	"assumption_set_id" uuid NOT NULL,
	"engine_name" text NOT NULL,
	"engine_version" text NOT NULL,
	"schema_version" text NOT NULL,
	"authority" text NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"inputs" jsonb NOT NULL,
	"outputs" jsonb,
	"warnings" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"degraded" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"failure_code" text,
	"failure_message" text,
	"idempotency_key" text,
	"requested_by" text NOT NULL,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "calculation_runs_status_valid" CHECK ("calculation_runs"."status" IN ('queued','running','succeeded','failed','cancelled')),
	CONSTRAINT "calculation_runs_authority_valid" CHECK ("calculation_runs"."authority" IN ('illustrative','preview','authoritative'))
);
--> statement-breakpoint
CREATE TABLE "generated_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"calculation_run_id" uuid NOT NULL,
	"format" text NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"object_key" text,
	"requested_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "organization_members" (
	"organization_id" uuid NOT NULL,
	"auth_user_id" text NOT NULL,
	"role" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organization_members_organization_id_auth_user_id_pk" PRIMARY KEY("organization_id","auth_user_id"),
	CONSTRAINT "organization_members_role_valid" CHECK ("organization_members"."role" IN ('owner','admin','member','viewer'))
);
--> statement-breakpoint
CREATE TABLE "organizations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "organizations_name_length" CHECK (length("organizations"."name") BETWEEN 1 AND 200)
);
--> statement-breakpoint
CREATE TABLE "regional_presets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"version" integer NOT NULL,
	"country_code" text NOT NULL,
	"admin1" text,
	"utility" text NOT NULL,
	"currency" text NOT NULL,
	"grid_emissions_kg_co2_per_kwh" text,
	"nominal_voltage_v" integer NOT NULL,
	"frequency_hz" integer NOT NULL,
	"data" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"source" text NOT NULL,
	"source_url" text,
	"last_reviewed" date NOT NULL,
	"completeness" text DEFAULT 'partial' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "regional_presets_completeness_valid" CHECK ("regional_presets"."completeness" IN ('complete','partial')),
	CONSTRAINT "regional_presets_country_format" CHECK ("regional_presets"."country_code" ~ '^[A-Z]{2}$')
);
--> statement-breakpoint
CREATE TABLE "scenarios" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"site_id" uuid NOT NULL,
	"name" text NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"active_assumption_set_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "scenarios_status_valid" CHECK ("scenarios"."status" IN ('draft','active','archived'))
);
--> statement-breakpoint
CREATE TABLE "sites" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" text NOT NULL,
	"country_code" text NOT NULL,
	"timezone" text NOT NULL,
	"location" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"grid_connection" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "sites_country_code_format" CHECK ("sites"."country_code" ~ '^[A-Z]{2}$')
);
--> statement-breakpoint
CREATE TABLE "tariff_profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"regional_preset_id" uuid,
	"organization_id" uuid,
	"name" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"currency" text NOT NULL,
	"structure" jsonb NOT NULL,
	"effective_from" date NOT NULL,
	"source" text NOT NULL,
	"last_reviewed" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tariff_profiles_exactly_one_owner" CHECK (("tariff_profiles"."regional_preset_id" IS NULL) <> ("tariff_profiles"."organization_id" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "uploaded_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"object_key" text NOT NULL,
	"file_name" text NOT NULL,
	"content_type" text NOT NULL,
	"byte_size" bigint NOT NULL,
	"scan_status" text DEFAULT 'pending' NOT NULL,
	"uploaded_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "uploaded_assets_byte_size_positive" CHECK ("uploaded_assets"."byte_size" > 0)
);
--> statement-breakpoint
ALTER TABLE "assumption_sets" ADD CONSTRAINT "assumption_sets_scenario_id_scenarios_id_fk" FOREIGN KEY ("scenario_id") REFERENCES "public"."scenarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calculation_run_events" ADD CONSTRAINT "calculation_run_events_run_id_calculation_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."calculation_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calculation_runs" ADD CONSTRAINT "calculation_runs_scenario_id_scenarios_id_fk" FOREIGN KEY ("scenario_id") REFERENCES "public"."scenarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calculation_runs" ADD CONSTRAINT "calculation_runs_assumption_set_id_assumption_sets_id_fk" FOREIGN KEY ("assumption_set_id") REFERENCES "public"."assumption_sets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "generated_reports" ADD CONSTRAINT "generated_reports_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "generated_reports" ADD CONSTRAINT "generated_reports_calculation_run_id_calculation_runs_id_fk" FOREIGN KEY ("calculation_run_id") REFERENCES "public"."calculation_runs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scenarios" ADD CONSTRAINT "scenarios_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sites" ADD CONSTRAINT "sites_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tariff_profiles" ADD CONSTRAINT "tariff_profiles_regional_preset_id_regional_presets_id_fk" FOREIGN KEY ("regional_preset_id") REFERENCES "public"."regional_presets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tariff_profiles" ADD CONSTRAINT "tariff_profiles_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "uploaded_assets" ADD CONSTRAINT "uploaded_assets_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "assumption_sets_scenario_version_unique" ON "assumption_sets" USING btree ("scenario_id","version");--> statement-breakpoint
CREATE INDEX "audit_events_org_created_idx" ON "audit_events" USING btree ("organization_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "calculation_run_events_run_seq_unique" ON "calculation_run_events" USING btree ("run_id","sequence");--> statement-breakpoint
CREATE INDEX "calculation_runs_scenario_created_idx" ON "calculation_runs" USING btree ("scenario_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "calculation_runs_pending_idx" ON "calculation_runs" USING btree ("status") WHERE "calculation_runs"."status" IN ('queued','running');--> statement-breakpoint
CREATE UNIQUE INDEX "calculation_runs_idempotency_unique" ON "calculation_runs" USING btree ("idempotency_key") WHERE "calculation_runs"."idempotency_key" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "generated_reports_org_created_idx" ON "generated_reports" USING btree ("organization_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "organization_members_auth_user_idx" ON "organization_members" USING btree ("auth_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "regional_presets_slug_version_unique" ON "regional_presets" USING btree ("slug","version");--> statement-breakpoint
CREATE INDEX "regional_presets_country_idx" ON "regional_presets" USING btree ("country_code");--> statement-breakpoint
CREATE UNIQUE INDEX "scenarios_site_name_unique" ON "scenarios" USING btree ("site_id","name");--> statement-breakpoint
CREATE INDEX "scenarios_site_idx" ON "scenarios" USING btree ("site_id");--> statement-breakpoint
CREATE UNIQUE INDEX "sites_org_name_unique" ON "sites" USING btree ("organization_id","name");--> statement-breakpoint
CREATE INDEX "sites_org_active_idx" ON "sites" USING btree ("organization_id") WHERE "sites"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "tariff_profiles_preset_idx" ON "tariff_profiles" USING btree ("regional_preset_id");--> statement-breakpoint
CREATE INDEX "tariff_profiles_org_idx" ON "tariff_profiles" USING btree ("organization_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uploaded_assets_object_key_unique" ON "uploaded_assets" USING btree ("object_key");--> statement-breakpoint
CREATE INDEX "uploaded_assets_org_idx" ON "uploaded_assets" USING btree ("organization_id");