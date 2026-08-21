// Mock all required env variables to bypass validation

// Mock all required env variables to bypass validation
process.env.NEON_AUTH_BASE_URL = "https://ep-dummy.neonauth.us-east-1.aws.neon.tech";
process.env.NEON_AUTH_COOKIE_SECRET = "12345678901234567890123456789012";
process.env.PUBLIC_REGISTRATIONS_ENABLED = "false";
process.env.APP_BASE_URL = "http://localhost:3000";
process.env.BACKGROUND_JOBS_MODE = "inline";
process.env.REPORT_ARTIFACTS_MODE = "dynamic";

// Copy the unpooled URL so the script can connect to the DB
if (process.env.DATABASE_URL_UNPOOLED && !process.env.DATABASE_URL?.startsWith("postgres")) {
  process.env.DATABASE_URL = process.env.DATABASE_URL_UNPOOLED;
}

import { and, count, desc, eq, inArray } from "drizzle-orm";
import { db } from "./src/db";
import {
  organizations,
  marketDataRecords,
  optimizationStudies,
  fleetAssets,
  financeCases,
  procurementRfqs,
  supplierQuotes,
  telemetryConnections,
  sites,
  scenarios,
  auditEvents,
} from "./src/db/schema";

async function run() {
  const orgs = await db().select().from(organizations).limit(1);
  if (orgs.length === 0) {
    console.log("No orgs found.");
    return;
  }
  const organizationId = orgs[0].id;
  console.log("Using org:", organizationId);

  try {
    // Fire count queries in parallel with detail queries; counts are not inspected but confirm queries execute.
    await Promise.all([
      db().select({ value: count() }).from(marketDataRecords).where(eq(marketDataRecords.organizationId, organizationId)),
      db().select({ value: count() }).from(optimizationStudies).where(eq(optimizationStudies.organizationId, organizationId)),
      db().select({ value: count() }).from(fleetAssets).where(eq(fleetAssets.organizationId, organizationId)),
      db().select({ value: count() }).from(financeCases).where(eq(financeCases.organizationId, organizationId)),
      db().select({ value: count() }).from(procurementRfqs).where(eq(procurementRfqs.organizationId, organizationId)),
      db().select({ value: count() }).from(supplierQuotes).where(eq(supplierQuotes.organizationId, organizationId)),
      db().select({ value: count() }).from(telemetryConnections).where(eq(telemetryConnections.organizationId, organizationId)),
      db().select({ id: sites.id, name: sites.name }).from(sites).where(eq(sites.organizationId, organizationId)).orderBy(sites.name),
      db().select({ id: scenarios.id, name: scenarios.name, siteName: sites.name }).from(scenarios)
        .innerJoin(sites, eq(scenarios.siteId, sites.id))
        .where(eq(sites.organizationId, organizationId))
        .orderBy(sites.name, scenarios.name),
    ]);

    const [recentStudies, recentMarketData, recentFleetAssets, recentFinanceCases, recentRfqs, recentTelemetryConnections] = await Promise.all([
      db().select({ id: optimizationStudies.id, objective: optimizationStudies.objective, status: optimizationStudies.status, candidates: optimizationStudies.candidates, createdAt: optimizationStudies.createdAt })
        .from(optimizationStudies)
        .where(eq(optimizationStudies.organizationId, organizationId))
        .orderBy(desc(optimizationStudies.createdAt))
        .limit(5),
      db().select({
        id: marketDataRecords.id,
        type: marketDataRecords.type,
        countryCode: marketDataRecords.countryCode,
        utility: marketDataRecords.utility,
        currency: marketDataRecords.currency,
        version: marketDataRecords.version,
        effectiveFrom: marketDataRecords.effectiveFrom,
        reviewStatus: marketDataRecords.reviewStatus,
        sourceTitle: marketDataRecords.sourceTitle,
        sourceUrl: marketDataRecords.sourceUrl,
        payload: marketDataRecords.payload,
        notes: marketDataRecords.notes,
      })
        .from(marketDataRecords)
        .where(eq(marketDataRecords.organizationId, organizationId))
        .orderBy(desc(marketDataRecords.createdAt))
        .limit(5),
      db().select({
        id: fleetAssets.id,
        name: fleetAssets.name,
        assetType: fleetAssets.assetType,
        status: fleetAssets.status,
        siteName: sites.name,
        externalId: fleetAssets.externalId,
        specifications: fleetAssets.specifications,
      })
        .from(fleetAssets)
        .innerJoin(sites, eq(fleetAssets.siteId, sites.id))
        .where(eq(fleetAssets.organizationId, organizationId))
        .orderBy(desc(fleetAssets.createdAt))
        .limit(5),
      db().select({
        id: financeCases.id,
        name: financeCases.name,
        structureType: financeCases.structureType,
        assumptions: financeCases.assumptions,
        results: financeCases.results,
        scenarioName: scenarios.name,
        countryCode: sites.countryCode,
      })
        .from(financeCases)
        .innerJoin(scenarios, eq(financeCases.scenarioId, scenarios.id))
        .innerJoin(sites, eq(scenarios.siteId, sites.id))
        .where(eq(financeCases.organizationId, organizationId))
        .orderBy(desc(financeCases.createdAt))
        .limit(5),
      db().select({
        id: procurementRfqs.id,
        title: procurementRfqs.title,
        status: procurementRfqs.status,
        evaluationCurrency: procurementRfqs.evaluationCurrency,
        scenarioName: scenarios.name,
        lines: procurementRfqs.lines,
      })
        .from(procurementRfqs)
        .innerJoin(scenarios, eq(procurementRfqs.scenarioId, scenarios.id))
        .where(eq(procurementRfqs.organizationId, organizationId))
        .orderBy(desc(procurementRfqs.createdAt))
        .limit(5),
      db().select({
        id: telemetryConnections.id,
        provider: telemetryConnections.provider,
        externalSiteId: telemetryConnections.externalSiteId,
        status: telemetryConnections.status,
        siteName: sites.name,
        configuration: telemetryConnections.configuration,
      })
        .from(telemetryConnections)
        .innerJoin(sites, eq(telemetryConnections.siteId, sites.id))
        .where(eq(telemetryConnections.organizationId, organizationId))
        .orderBy(desc(telemetryConnections.createdAt))
        .limit(5),
    ]);
    console.log("Summary queries loaded successfully.");

    const fetchAudit = async (type: string, ids: string[]) => {
      if (ids.length === 0) return;
      await db().select().from(auditEvents).where(and(eq(auditEvents.organizationId, organizationId), eq(auditEvents.subjectType, type), inArray(auditEvents.subjectId, ids))).orderBy(auditEvents.createdAt);
    };

    await Promise.all([
      fetchAudit("market_data_record", recentMarketData.map(r => r.id)),
      fetchAudit("fleet_asset", recentFleetAssets.map(r => r.id)),
      fetchAudit("finance_case", recentFinanceCases.map(r => r.id)),
      fetchAudit("procurement_rfq", recentRfqs.map(r => r.id)),
      fetchAudit("telemetry_connection", recentTelemetryConnections.map(r => r.id)),
      fetchAudit("optimization_study", recentStudies.map(r => r.id)),
    ]);
    console.log("Audit logs loaded successfully.");
    console.log("ALL QUERIES PASSED.");
  } catch (error) {
    console.error("CRASH DETECTED IN QUERIES:");
    console.error(error);
  }
}

run().catch(console.error).finally(() => process.exit(0));
