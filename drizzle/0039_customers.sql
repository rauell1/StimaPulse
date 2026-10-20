CREATE TABLE "customers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" text NOT NULL,
	"contact_name" text,
	"phone" text,
	"email" text,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "customers_name_length" CHECK (length("customers"."name") BETWEEN 1 AND 200),
	CONSTRAINT "customers_contact_length" CHECK ("customers"."contact_name" IS NULL OR length("customers"."contact_name") <= 200),
	CONSTRAINT "customers_phone_length" CHECK ("customers"."phone" IS NULL OR length("customers"."phone") <= 40),
	CONSTRAINT "customers_email_length" CHECK ("customers"."email" IS NULL OR length("customers"."email") <= 254),
	CONSTRAINT "customers_notes_length" CHECK ("customers"."notes" IS NULL OR length("customers"."notes") <= 2000)
);
--> statement-breakpoint
ALTER TABLE "customers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "sites" ADD COLUMN "customer_id" uuid;--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "customers_org_name_unique" ON "customers" USING btree ("organization_id",lower("name")) WHERE "customers"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "customers_org_active_idx" ON "customers" USING btree ("organization_id") WHERE "customers"."deleted_at" IS NULL;--> statement-breakpoint
ALTER TABLE "sites" ADD CONSTRAINT "sites_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sites_customer_idx" ON "sites" USING btree ("customer_id");--> statement-breakpoint
CREATE POLICY "customers_isolation_read" ON "customers" AS PERMISSIVE FOR SELECT TO "authenticated" USING (stimapulse_private.is_org_member("customers"."organization_id", false));--> statement-breakpoint
CREATE POLICY "customers_isolation_insert" ON "customers" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (stimapulse_private.is_org_member("customers"."organization_id", true));--> statement-breakpoint
CREATE POLICY "customers_isolation_update" ON "customers" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (stimapulse_private.is_org_member("customers"."organization_id", true)) WITH CHECK (stimapulse_private.is_org_member("customers"."organization_id", true));--> statement-breakpoint
CREATE POLICY "customers_isolation_delete" ON "customers" AS PERMISSIVE FOR DELETE TO "authenticated" USING (stimapulse_private.is_org_member("customers"."organization_id", true));