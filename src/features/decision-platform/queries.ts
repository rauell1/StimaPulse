import "server-only";

import { count, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  financeCases,
  fleetAssets,
  marketDataRecords,
  optimizationStudies,
  procurementRfqs,
  supplierQuotes,
  telemetryConnections,
  scenarios,
  sites,
} from "@/db/schema";

export async function getDecisionPlatformSummary(organizationId: string) {
  const database = db();
  const [market, studies, fleet, finance, rfqs, quotes, telemetry, recentStudies, siteOptions, scenarioOptions] = await Promise.all([
    database.select({ value: count() }).from(marketDataRecords).where(eq(marketDataRecords.organizationId, organizationId)),
    database.select({ value: count() }).from(optimizationStudies).where(eq(optimizationStudies.organizationId, organizationId)),
    database.select({ value: count() }).from(fleetAssets).where(eq(fleetAssets.organizationId, organizationId)),
    database.select({ value: count() }).from(financeCases).where(eq(financeCases.organizationId, organizationId)),
    database.select({ value: count() }).from(procurementRfqs).where(eq(procurementRfqs.organizationId, organizationId)),
    database.select({ value: count() }).from(supplierQuotes).where(eq(supplierQuotes.organizationId, organizationId)),
    database.select({ value: count() }).from(telemetryConnections).where(eq(telemetryConnections.organizationId, organizationId)),
    database.select({ id: optimizationStudies.id, objective: optimizationStudies.objective, status: optimizationStudies.status, candidates: optimizationStudies.candidates, createdAt: optimizationStudies.createdAt })
      .from(optimizationStudies)
      .where(eq(optimizationStudies.organizationId, organizationId))
      .orderBy(desc(optimizationStudies.createdAt))
      .limit(5),
    database.select({ id: sites.id, name: sites.name }).from(sites).where(eq(sites.organizationId, organizationId)).orderBy(sites.name),
    database.select({ id: scenarios.id, name: scenarios.name, siteName: sites.name }).from(scenarios)
      .innerJoin(sites, eq(scenarios.siteId, sites.id))
      .where(eq(sites.organizationId, organizationId))
      .orderBy(sites.name, scenarios.name),
  ]);
  return {
    marketRecords: market[0]?.value ?? 0,
    optimizationStudies: studies[0]?.value ?? 0,
    fleetAssets: fleet[0]?.value ?? 0,
    financeCases: finance[0]?.value ?? 0,
    rfqs: rfqs[0]?.value ?? 0,
    supplierQuotes: quotes[0]?.value ?? 0,
    telemetryConnections: telemetry[0]?.value ?? 0,
    recentStudies,
    siteOptions,
    scenarioOptions,
  };
}
