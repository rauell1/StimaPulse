CREATE ROLE "authenticated";--> statement-breakpoint
CREATE TABLE "mpesa_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"checkout_request_id" text NOT NULL,
	"amount" text NOT NULL,
	"phone_number" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"receipt_number" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mpesa_transactions_checkout_request_id_unique" UNIQUE("checkout_request_id"),
	CONSTRAINT "mpesa_transactions_status_valid" CHECK ("mpesa_transactions"."status" IN ('pending', 'completed', 'failed'))
);
--> statement-breakpoint
ALTER TABLE "mpesa_transactions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "organization_members" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "organizations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "sites" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "finance_cases" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "fleet_assets" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "market_data_records" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "optimization_studies" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "procurement_rfqs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "supplier_quotes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "telemetry_connections" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "telemetry_samples" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "plan_tier" text DEFAULT 'free' NOT NULL;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "plan_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "mpesa_transactions" ADD CONSTRAINT "mpesa_transactions_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "mpesa_transactions_org_idx" ON "mpesa_transactions" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "mpesa_transactions_status_idx" ON "mpesa_transactions" USING btree ("status");--> statement-breakpoint
ALTER TABLE "sites" ADD CONSTRAINT "sites_timezone_length" CHECK (length("sites"."timezone") BETWEEN 1 AND 50);--> statement-breakpoint
CREATE POLICY "organization_members_read_access" ON "organization_members" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("organization_members"."auth_user_id" = auth.user_id() OR (select auth_user_id from organization_members m2 where m2.organization_id = "organization_members"."organization_id" and m2.auth_user_id = auth.user_id()) is not null);--> statement-breakpoint
CREATE POLICY "organization_read_access" ON "organizations" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((select auth_user_id from organization_members where organization_id = "organizations"."id" and auth_user_id = auth.user_id()) is not null);--> statement-breakpoint
CREATE POLICY "sites_isolation" ON "sites" AS PERMISSIVE FOR ALL TO "authenticated" USING ((select auth_user_id from "organization_members" where organization_id = "sites"."organization_id" and auth_user_id = auth.user_id()) is not null);--> statement-breakpoint
CREATE POLICY "financeCases_isolation" ON "finance_cases" AS PERMISSIVE FOR ALL TO "authenticated" USING ((select auth_user_id from "organization_members" where organization_id = "finance_cases"."organization_id" and auth_user_id = auth.user_id()) is not null);--> statement-breakpoint
CREATE POLICY "fleetAssets_isolation" ON "fleet_assets" AS PERMISSIVE FOR ALL TO "authenticated" USING ((select auth_user_id from "organization_members" where organization_id = "fleet_assets"."organization_id" and auth_user_id = auth.user_id()) is not null);--> statement-breakpoint
CREATE POLICY "marketDataRecords_isolation" ON "market_data_records" AS PERMISSIVE FOR ALL TO "authenticated" USING ((select auth_user_id from "organization_members" where organization_id = "market_data_records"."organization_id" and auth_user_id = auth.user_id()) is not null);--> statement-breakpoint
CREATE POLICY "optimizationStudies_isolation" ON "optimization_studies" AS PERMISSIVE FOR ALL TO "authenticated" USING ((select auth_user_id from "organization_members" where organization_id = "optimization_studies"."organization_id" and auth_user_id = auth.user_id()) is not null);--> statement-breakpoint
CREATE POLICY "procurementRfqs_isolation" ON "procurement_rfqs" AS PERMISSIVE FOR ALL TO "authenticated" USING ((select auth_user_id from "organization_members" where organization_id = "procurement_rfqs"."organization_id" and auth_user_id = auth.user_id()) is not null);--> statement-breakpoint
CREATE POLICY "supplierQuotes_isolation" ON "supplier_quotes" AS PERMISSIVE FOR ALL TO "authenticated" USING ((select auth_user_id from "organization_members" where organization_id = "supplier_quotes"."organization_id" and auth_user_id = auth.user_id()) is not null);--> statement-breakpoint
CREATE POLICY "telemetryConnections_isolation" ON "telemetry_connections" AS PERMISSIVE FOR ALL TO "authenticated" USING ((select auth_user_id from "organization_members" where organization_id = "telemetry_connections"."organization_id" and auth_user_id = auth.user_id()) is not null);--> statement-breakpoint
CREATE POLICY "telemetrySamples_isolation" ON "telemetry_samples" AS PERMISSIVE FOR ALL TO "authenticated" USING ((select auth_user_id from "organization_members" where organization_id = "telemetry_samples"."organization_id" and auth_user_id = auth.user_id()) is not null);--> statement-breakpoint
CREATE POLICY "mpesa_transactions_read_access" ON "mpesa_transactions" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((select auth_user_id from "organization_members" where organization_id = "mpesa_transactions"."organization_id" and auth_user_id = auth.user_id()) is not null);