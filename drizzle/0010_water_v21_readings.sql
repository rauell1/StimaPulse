CREATE TABLE "water_manual_readings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"borehole_id" uuid NOT NULL,
	"reading_date" date NOT NULL,
	"static_water_level_m" double precision,
	"pumping_water_level_m" double precision,
	"flow_m3h" double precision,
	"power_kw" double precision,
	"tank_level_m3" double precision,
	"notes" text,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "borehole_assets" ADD COLUMN "safe_design_yield_m3h" double precision;--> statement-breakpoint
ALTER TABLE "borehole_assets" ADD COLUMN "max_pumping_hours_day" double precision;--> statement-breakpoint
ALTER TABLE "borehole_assets" ADD COLUMN "demand_m3_day" double precision;--> statement-breakpoint
ALTER TABLE "borehole_assets" ADD COLUMN "demand_category" text;--> statement-breakpoint
ALTER TABLE "borehole_assets" ADD COLUMN "demand_notes" text;--> statement-breakpoint
ALTER TABLE "water_manual_readings" ADD CONSTRAINT "water_manual_readings_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "water_manual_readings" ADD CONSTRAINT "water_manual_readings_borehole_id_borehole_assets_id_fk" FOREIGN KEY ("borehole_id") REFERENCES "public"."borehole_assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "water_readings_borehole_date_idx" ON "water_manual_readings" USING btree ("borehole_id","reading_date" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "water_readings_org_idx" ON "water_manual_readings" USING btree ("organization_id");