DROP INDEX "sizing_catalogs_slug_version_unique";--> statement-breakpoint
ALTER TABLE "sizing_catalogs" ADD COLUMN "organization_id" uuid;--> statement-breakpoint
ALTER TABLE "sizing_catalogs" ADD CONSTRAINT "sizing_catalogs_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "sizing_catalogs_slug_version_org_unique" ON "sizing_catalogs" USING btree ("slug","version","organization_id") WHERE "sizing_catalogs"."organization_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "sizing_catalogs_slug_version_unique" ON "sizing_catalogs" USING btree ("slug","version") WHERE "sizing_catalogs"."organization_id" IS NULL;