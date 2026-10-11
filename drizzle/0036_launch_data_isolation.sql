ALTER TABLE "assumption_sets" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "calculation_run_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "calculation_runs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "api_usage" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "audit_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "generated_reports" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "operational_heartbeats" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "platform_audit_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "system_alerts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "uploaded_assets" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "v1_identity_map" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "assumptionSets_read" ON "assumption_sets" AS PERMISSIVE FOR SELECT TO "authenticated" USING (EXISTS (SELECT 1 FROM scenarios c JOIN sites s ON s.id=c.site_id WHERE c.id="assumption_sets"."scenario_id" AND c.deleted_at IS NULL AND s.deleted_at IS NULL AND stimapulse_private.is_org_member(s.organization_id, false)));--> statement-breakpoint
CREATE POLICY "calculationRunEvents_read" ON "calculation_run_events" AS PERMISSIVE FOR SELECT TO "authenticated" USING (EXISTS (SELECT 1 FROM calculation_runs r WHERE r.id="calculation_run_events"."run_id"));--> statement-breakpoint
CREATE POLICY "calculationRuns_read" ON "calculation_runs" AS PERMISSIVE FOR SELECT TO "authenticated" USING (EXISTS (SELECT 1 FROM scenarios c JOIN sites s ON s.id=c.site_id WHERE c.id="calculation_runs"."scenario_id" AND c.deleted_at IS NULL AND s.deleted_at IS NULL AND stimapulse_private.is_org_member(s.organization_id, false)));--> statement-breakpoint
CREATE POLICY "auditEvents_read" ON "audit_events" AS PERMISSIVE FOR SELECT TO "authenticated" USING (stimapulse_private.is_org_member("audit_events"."organization_id", false));--> statement-breakpoint
CREATE POLICY "generatedReports_read" ON "generated_reports" AS PERMISSIVE FOR SELECT TO "authenticated" USING (stimapulse_private.is_org_member("generated_reports"."organization_id", false));--> statement-breakpoint
CREATE POLICY "uploadedAssets_read" ON "uploaded_assets" AS PERMISSIVE FOR SELECT TO "authenticated" USING (stimapulse_private.is_org_member("uploaded_assets"."organization_id", false));