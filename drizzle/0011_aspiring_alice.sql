CREATE TABLE "finance_cases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"scenario_id" uuid NOT NULL,
	"name" text NOT NULL,
	"structure_type" text NOT NULL,
	"assumptions" jsonb NOT NULL,
	"results" jsonb NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fleet_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"site_id" uuid NOT NULL,
	"asset_type" text NOT NULL,
	"name" text NOT NULL,
	"external_id" text,
	"specifications" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" text DEFAULT 'planned' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fleet_assets_type_valid" CHECK ("fleet_assets"."asset_type" IN ('vehicle','charger','swap-cabinet','transformer'))
);
--> statement-breakpoint
CREATE TABLE "market_data_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"type" text NOT NULL,
	"country_code" text NOT NULL,
	"admin1" text,
	"utility" text,
	"currency" text,
	"version" text NOT NULL,
	"effective_from" date NOT NULL,
	"effective_to" date,
	"source_url" text NOT NULL,
	"source_title" text NOT NULL,
	"payload" jsonb NOT NULL,
	"completeness" text DEFAULT 'partial' NOT NULL,
	"review_status" text DEFAULT 'draft' NOT NULL,
	"reviewed_by" text,
	"reviewed_at" timestamp with time zone,
	"notes" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "market_data_country_format" CHECK ("market_data_records"."country_code" ~ '^[A-Z]{2}$'),
	CONSTRAINT "market_data_review_status_valid" CHECK ("market_data_records"."review_status" IN ('draft','in-review','approved','rejected','superseded')),
	CONSTRAINT "market_data_completeness_valid" CHECK ("market_data_records"."completeness" IN ('partial','complete'))
);
--> statement-breakpoint
CREATE TABLE "optimization_studies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"scenario_id" uuid NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"objective" text NOT NULL,
	"problem" jsonb NOT NULL,
	"candidates" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"requested_by" text NOT NULL,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "optimization_studies_status_valid" CHECK ("optimization_studies"."status" IN ('queued','running','succeeded','failed','cancelled'))
);
--> statement-breakpoint
CREATE TABLE "procurement_rfqs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"scenario_id" uuid NOT NULL,
	"title" text NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"evaluation_currency" text NOT NULL,
	"lines" jsonb NOT NULL,
	"issued_at" timestamp with time zone,
	"closes_at" timestamp with time zone,
	"awarded_quote_id" uuid,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "procurement_rfqs_status_valid" CHECK ("procurement_rfqs"."status" IN ('draft','issued','closed','awarded','cancelled'))
);
--> statement-breakpoint
CREATE TABLE "supplier_quotes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"rfq_id" uuid NOT NULL,
	"supplier_id" text NOT NULL,
	"currency" text NOT NULL,
	"valid_until" date NOT NULL,
	"lead_time_days" integer NOT NULL,
	"warranty_years" double precision NOT NULL,
	"quote" jsonb NOT NULL,
	"normalized" jsonb NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "telemetry_connections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"site_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"external_site_id" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"last_synchronized_at" timestamp with time zone,
	"configuration" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "telemetry_connections_status_valid" CHECK ("telemetry_connections"."status" IN ('pending','active','degraded','disabled'))
);
--> statement-breakpoint
CREATE TABLE "telemetry_samples" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"site_id" uuid NOT NULL,
	"connection_id" uuid NOT NULL,
	"recorded_at" timestamp with time zone NOT NULL,
	"interval_minutes" integer NOT NULL,
	"source_device_id" text NOT NULL,
	"measurements" jsonb NOT NULL,
	"quality" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "telemetry_samples_quality_valid" CHECK ("telemetry_samples"."quality" IN ('measured','estimated','missing','stale'))
);
--> statement-breakpoint
ALTER TABLE "finance_cases" ADD CONSTRAINT "finance_cases_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_cases" ADD CONSTRAINT "finance_cases_scenario_id_scenarios_id_fk" FOREIGN KEY ("scenario_id") REFERENCES "public"."scenarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fleet_assets" ADD CONSTRAINT "fleet_assets_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fleet_assets" ADD CONSTRAINT "fleet_assets_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "market_data_records" ADD CONSTRAINT "market_data_records_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "optimization_studies" ADD CONSTRAINT "optimization_studies_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "optimization_studies" ADD CONSTRAINT "optimization_studies_scenario_id_scenarios_id_fk" FOREIGN KEY ("scenario_id") REFERENCES "public"."scenarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procurement_rfqs" ADD CONSTRAINT "procurement_rfqs_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procurement_rfqs" ADD CONSTRAINT "procurement_rfqs_scenario_id_scenarios_id_fk" FOREIGN KEY ("scenario_id") REFERENCES "public"."scenarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_quotes" ADD CONSTRAINT "supplier_quotes_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_quotes" ADD CONSTRAINT "supplier_quotes_rfq_id_procurement_rfqs_id_fk" FOREIGN KEY ("rfq_id") REFERENCES "public"."procurement_rfqs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "telemetry_connections" ADD CONSTRAINT "telemetry_connections_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "telemetry_connections" ADD CONSTRAINT "telemetry_connections_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "telemetry_samples" ADD CONSTRAINT "telemetry_samples_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "telemetry_samples" ADD CONSTRAINT "telemetry_samples_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "telemetry_samples" ADD CONSTRAINT "telemetry_samples_connection_id_telemetry_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."telemetry_connections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "finance_cases_org_scenario_idx" ON "finance_cases" USING btree ("organization_id","scenario_id");--> statement-breakpoint
CREATE INDEX "fleet_assets_org_site_idx" ON "fleet_assets" USING btree ("organization_id","site_id");--> statement-breakpoint
CREATE UNIQUE INDEX "market_data_org_type_country_version_unique" ON "market_data_records" USING btree ("organization_id","type","country_code","version");--> statement-breakpoint
CREATE INDEX "market_data_org_status_idx" ON "market_data_records" USING btree ("organization_id","review_status");--> statement-breakpoint
CREATE INDEX "optimization_studies_org_created_idx" ON "optimization_studies" USING btree ("organization_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "procurement_rfqs_org_created_idx" ON "procurement_rfqs" USING btree ("organization_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "supplier_quotes_org_rfq_idx" ON "supplier_quotes" USING btree ("organization_id","rfq_id");--> statement-breakpoint
CREATE UNIQUE INDEX "telemetry_connections_org_provider_site_unique" ON "telemetry_connections" USING btree ("organization_id","provider","external_site_id");--> statement-breakpoint
CREATE INDEX "telemetry_connections_org_site_idx" ON "telemetry_connections" USING btree ("organization_id","site_id");--> statement-breakpoint
CREATE UNIQUE INDEX "telemetry_samples_connection_time_device_unique" ON "telemetry_samples" USING btree ("connection_id","recorded_at","source_device_id");--> statement-breakpoint
CREATE INDEX "telemetry_samples_org_site_time_idx" ON "telemetry_samples" USING btree ("organization_id","site_id","recorded_at" DESC NULLS LAST);