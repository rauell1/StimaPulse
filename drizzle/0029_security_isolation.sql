-- SECURITY DEFINER helpers are owned by the migration/table owner, which bypasses
-- RLS for this narrowly scoped read. The caller identity still comes from auth.user_id().
CREATE SCHEMA IF NOT EXISTS stimapulse_private;
REVOKE ALL ON SCHEMA stimapulse_private FROM PUBLIC;
GRANT USAGE ON SCHEMA stimapulse_private TO authenticated;
--> statement-breakpoint
CREATE FUNCTION stimapulse_private.is_org_member(org_id uuid, write_access boolean DEFAULT false)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog
AS $$ SELECT EXISTS (
  SELECT 1 FROM public.organization_members m JOIN public.organizations o ON o.id = m.organization_id
  WHERE m.organization_id = org_id AND m.auth_user_id = auth.user_id() AND o.deleted_at IS NULL
    AND (NOT write_access OR m.role IN ('owner', 'admin', 'member'))
) $$;
REVOKE ALL ON FUNCTION stimapulse_private.is_org_member(uuid, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION stimapulse_private.is_org_member(uuid, boolean) TO authenticated;
--> statement-breakpoint
CREATE FUNCTION stimapulse_private.is_org_active(org_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog
AS $$ SELECT EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = org_id AND o.deleted_at IS NULL) $$;
REVOKE ALL ON FUNCTION stimapulse_private.is_org_active(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION stimapulse_private.is_org_active(uuid) TO authenticated;
--> statement-breakpoint
DROP POLICY "sites_isolation" ON "sites" CASCADE;--> statement-breakpoint
DROP POLICY "financeCases_isolation" ON "finance_cases" CASCADE;--> statement-breakpoint
DROP POLICY "fleetAssets_isolation" ON "fleet_assets" CASCADE;--> statement-breakpoint
DROP POLICY "marketDataRecords_isolation" ON "market_data_records" CASCADE;--> statement-breakpoint
DROP POLICY "optimizationStudies_isolation" ON "optimization_studies" CASCADE;--> statement-breakpoint
DROP POLICY "procurementRfqs_isolation" ON "procurement_rfqs" CASCADE;--> statement-breakpoint
DROP POLICY "supplierInvitations_isolation" ON "supplier_invitations" CASCADE;--> statement-breakpoint
DROP POLICY "supplierQuotes_isolation" ON "supplier_quotes" CASCADE;--> statement-breakpoint
DROP POLICY "telemetryConnections_isolation" ON "telemetry_connections" CASCADE;--> statement-breakpoint
DROP POLICY "telemetrySamples_isolation" ON "telemetry_samples" CASCADE;--> statement-breakpoint
CREATE POLICY "sites_isolation_read" ON "sites" AS PERMISSIVE FOR SELECT TO "authenticated" USING (stimapulse_private.is_org_member("sites"."organization_id", false));--> statement-breakpoint
CREATE POLICY "sites_isolation_insert" ON "sites" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (stimapulse_private.is_org_member("sites"."organization_id", true));--> statement-breakpoint
CREATE POLICY "sites_isolation_update" ON "sites" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (stimapulse_private.is_org_member("sites"."organization_id", true)) WITH CHECK (stimapulse_private.is_org_member("sites"."organization_id", true));--> statement-breakpoint
CREATE POLICY "sites_isolation_delete" ON "sites" AS PERMISSIVE FOR DELETE TO "authenticated" USING (stimapulse_private.is_org_member("sites"."organization_id", true));--> statement-breakpoint
CREATE POLICY "financeCases_isolation_read" ON "finance_cases" AS PERMISSIVE FOR SELECT TO "authenticated" USING (stimapulse_private.is_org_member("finance_cases"."organization_id", false));--> statement-breakpoint
CREATE POLICY "financeCases_isolation_insert" ON "finance_cases" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (stimapulse_private.is_org_member("finance_cases"."organization_id", true));--> statement-breakpoint
CREATE POLICY "financeCases_isolation_update" ON "finance_cases" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (stimapulse_private.is_org_member("finance_cases"."organization_id", true)) WITH CHECK (stimapulse_private.is_org_member("finance_cases"."organization_id", true));--> statement-breakpoint
CREATE POLICY "financeCases_isolation_delete" ON "finance_cases" AS PERMISSIVE FOR DELETE TO "authenticated" USING (stimapulse_private.is_org_member("finance_cases"."organization_id", true));--> statement-breakpoint
CREATE POLICY "fleetAssets_isolation_read" ON "fleet_assets" AS PERMISSIVE FOR SELECT TO "authenticated" USING (stimapulse_private.is_org_member("fleet_assets"."organization_id", false));--> statement-breakpoint
CREATE POLICY "fleetAssets_isolation_insert" ON "fleet_assets" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (stimapulse_private.is_org_member("fleet_assets"."organization_id", true));--> statement-breakpoint
CREATE POLICY "fleetAssets_isolation_update" ON "fleet_assets" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (stimapulse_private.is_org_member("fleet_assets"."organization_id", true)) WITH CHECK (stimapulse_private.is_org_member("fleet_assets"."organization_id", true));--> statement-breakpoint
CREATE POLICY "fleetAssets_isolation_delete" ON "fleet_assets" AS PERMISSIVE FOR DELETE TO "authenticated" USING (stimapulse_private.is_org_member("fleet_assets"."organization_id", true));--> statement-breakpoint
CREATE POLICY "marketDataRecords_isolation_read" ON "market_data_records" AS PERMISSIVE FOR SELECT TO "authenticated" USING (stimapulse_private.is_org_member("market_data_records"."organization_id", false));--> statement-breakpoint
CREATE POLICY "marketDataRecords_isolation_insert" ON "market_data_records" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (stimapulse_private.is_org_member("market_data_records"."organization_id", true));--> statement-breakpoint
CREATE POLICY "marketDataRecords_isolation_update" ON "market_data_records" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (stimapulse_private.is_org_member("market_data_records"."organization_id", true)) WITH CHECK (stimapulse_private.is_org_member("market_data_records"."organization_id", true));--> statement-breakpoint
CREATE POLICY "marketDataRecords_isolation_delete" ON "market_data_records" AS PERMISSIVE FOR DELETE TO "authenticated" USING (stimapulse_private.is_org_member("market_data_records"."organization_id", true));--> statement-breakpoint
CREATE POLICY "optimizationStudies_isolation_read" ON "optimization_studies" AS PERMISSIVE FOR SELECT TO "authenticated" USING (stimapulse_private.is_org_member("optimization_studies"."organization_id", false));--> statement-breakpoint
CREATE POLICY "optimizationStudies_isolation_insert" ON "optimization_studies" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (stimapulse_private.is_org_member("optimization_studies"."organization_id", true));--> statement-breakpoint
CREATE POLICY "optimizationStudies_isolation_update" ON "optimization_studies" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (stimapulse_private.is_org_member("optimization_studies"."organization_id", true)) WITH CHECK (stimapulse_private.is_org_member("optimization_studies"."organization_id", true));--> statement-breakpoint
CREATE POLICY "optimizationStudies_isolation_delete" ON "optimization_studies" AS PERMISSIVE FOR DELETE TO "authenticated" USING (stimapulse_private.is_org_member("optimization_studies"."organization_id", true));--> statement-breakpoint
CREATE POLICY "procurementRfqs_isolation_read" ON "procurement_rfqs" AS PERMISSIVE FOR SELECT TO "authenticated" USING (stimapulse_private.is_org_member("procurement_rfqs"."organization_id", false));--> statement-breakpoint
CREATE POLICY "procurementRfqs_isolation_insert" ON "procurement_rfqs" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (stimapulse_private.is_org_member("procurement_rfqs"."organization_id", true));--> statement-breakpoint
CREATE POLICY "procurementRfqs_isolation_update" ON "procurement_rfqs" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (stimapulse_private.is_org_member("procurement_rfqs"."organization_id", true)) WITH CHECK (stimapulse_private.is_org_member("procurement_rfqs"."organization_id", true));--> statement-breakpoint
CREATE POLICY "procurementRfqs_isolation_delete" ON "procurement_rfqs" AS PERMISSIVE FOR DELETE TO "authenticated" USING (stimapulse_private.is_org_member("procurement_rfqs"."organization_id", true));--> statement-breakpoint
CREATE POLICY "supplierInvitations_isolation_read" ON "supplier_invitations" AS PERMISSIVE FOR SELECT TO "authenticated" USING (stimapulse_private.is_org_member("supplier_invitations"."organization_id", false));--> statement-breakpoint
CREATE POLICY "supplierInvitations_isolation_insert" ON "supplier_invitations" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (stimapulse_private.is_org_member("supplier_invitations"."organization_id", true));--> statement-breakpoint
CREATE POLICY "supplierInvitations_isolation_update" ON "supplier_invitations" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (stimapulse_private.is_org_member("supplier_invitations"."organization_id", true)) WITH CHECK (stimapulse_private.is_org_member("supplier_invitations"."organization_id", true));--> statement-breakpoint
CREATE POLICY "supplierInvitations_isolation_delete" ON "supplier_invitations" AS PERMISSIVE FOR DELETE TO "authenticated" USING (stimapulse_private.is_org_member("supplier_invitations"."organization_id", true));--> statement-breakpoint
CREATE POLICY "supplierQuotes_isolation_read" ON "supplier_quotes" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((stimapulse_private.is_org_member("supplier_quotes"."organization_id", false) OR ( supplier_id = auth.user_id() AND stimapulse_private.is_org_active("supplier_quotes"."organization_id"))));--> statement-breakpoint
CREATE POLICY "supplierQuotes_isolation_insert" ON "supplier_quotes" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (stimapulse_private.is_org_member("supplier_quotes"."organization_id", true));--> statement-breakpoint
CREATE POLICY "supplierQuotes_isolation_update" ON "supplier_quotes" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (stimapulse_private.is_org_member("supplier_quotes"."organization_id", true)) WITH CHECK (stimapulse_private.is_org_member("supplier_quotes"."organization_id", true));--> statement-breakpoint
CREATE POLICY "supplierQuotes_isolation_delete" ON "supplier_quotes" AS PERMISSIVE FOR DELETE TO "authenticated" USING (stimapulse_private.is_org_member("supplier_quotes"."organization_id", true));--> statement-breakpoint
CREATE POLICY "telemetryConnections_isolation_read" ON "telemetry_connections" AS PERMISSIVE FOR SELECT TO "authenticated" USING (stimapulse_private.is_org_member("telemetry_connections"."organization_id", false));--> statement-breakpoint
CREATE POLICY "telemetryConnections_isolation_insert" ON "telemetry_connections" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (stimapulse_private.is_org_member("telemetry_connections"."organization_id", true));--> statement-breakpoint
CREATE POLICY "telemetryConnections_isolation_update" ON "telemetry_connections" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (stimapulse_private.is_org_member("telemetry_connections"."organization_id", true)) WITH CHECK (stimapulse_private.is_org_member("telemetry_connections"."organization_id", true));--> statement-breakpoint
CREATE POLICY "telemetryConnections_isolation_delete" ON "telemetry_connections" AS PERMISSIVE FOR DELETE TO "authenticated" USING (stimapulse_private.is_org_member("telemetry_connections"."organization_id", true));--> statement-breakpoint
CREATE POLICY "telemetrySamples_isolation_read" ON "telemetry_samples" AS PERMISSIVE FOR SELECT TO "authenticated" USING (stimapulse_private.is_org_member("telemetry_samples"."organization_id", false));--> statement-breakpoint
CREATE POLICY "telemetrySamples_isolation_insert" ON "telemetry_samples" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (stimapulse_private.is_org_member("telemetry_samples"."organization_id", true));--> statement-breakpoint
CREATE POLICY "telemetrySamples_isolation_update" ON "telemetry_samples" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (stimapulse_private.is_org_member("telemetry_samples"."organization_id", true)) WITH CHECK (stimapulse_private.is_org_member("telemetry_samples"."organization_id", true));--> statement-breakpoint
CREATE POLICY "telemetrySamples_isolation_delete" ON "telemetry_samples" AS PERMISSIVE FOR DELETE TO "authenticated" USING (stimapulse_private.is_org_member("telemetry_samples"."organization_id", true));--> statement-breakpoint
ALTER POLICY "mpesa_c2b_transactions_read_access" ON "mpesa_c2b_transactions" TO authenticated USING (stimapulse_private.is_org_member("mpesa_c2b_transactions"."organization_id", false));--> statement-breakpoint
ALTER POLICY "mpesa_transactions_read_access" ON "mpesa_transactions" TO authenticated USING (stimapulse_private.is_org_member("mpesa_transactions"."organization_id", false));--> statement-breakpoint
ALTER POLICY "organization_members_read_access" ON "organization_members" TO authenticated USING (stimapulse_private.is_org_member("organization_members"."organization_id", false));--> statement-breakpoint
ALTER POLICY "organization_read_access" ON "organizations" TO authenticated USING (stimapulse_private.is_org_member("organizations"."id", false));--> statement-breakpoint
ALTER POLICY "stripe_transactions_read_access" ON "stripe_transactions" TO authenticated USING (stimapulse_private.is_org_member("stripe_transactions"."organization_id", false));