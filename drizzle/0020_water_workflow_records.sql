CREATE TABLE "water_workflow_records" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organization_id" uuid NOT NULL,
	"borehole_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"record_date" date NOT NULL,
	"data" jsonb NOT NULL,
	"summary" jsonb NOT NULL,
	"schema_version" text DEFAULT '1' NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "water_workflow_kind_valid" CHECK ("water_workflow_records"."kind" IN ('survey-drilling','test-series','camera','flushing','water-quality','equipment','solarization','quotation','service'))
);
--> statement-breakpoint
ALTER TABLE "water_workflow_records" ADD CONSTRAINT "water_workflow_records_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "water_workflow_records" ADD CONSTRAINT "water_workflow_records_borehole_id_borehole_assets_id_fk" FOREIGN KEY ("borehole_id") REFERENCES "public"."borehole_assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "water_workflow_org_borehole_date_idx" ON "water_workflow_records" USING btree ("organization_id","borehole_id","created_at" DESC NULLS LAST);