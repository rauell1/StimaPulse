CREATE TABLE "sizing_catalogs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"version" text NOT NULL,
	"region" text NOT NULL,
	"currency" text NOT NULL,
	"source" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"panels" jsonb NOT NULL,
	"inverters" jsonb NOT NULL,
	"batteries" jsonb NOT NULL,
	"cables" jsonb NOT NULL,
	"cost_book" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "sizing_catalogs_slug_version_unique" ON "sizing_catalogs" USING btree ("slug","version");--> statement-breakpoint
CREATE INDEX "sizing_catalogs_region_active_idx" ON "sizing_catalogs" USING btree ("region") WHERE "sizing_catalogs"."is_active";