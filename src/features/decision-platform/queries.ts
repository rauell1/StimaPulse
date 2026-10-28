import { readOptimizationSnapshot } from "./optimization-snapshot";
import "server-only";

import { and, count, desc, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import { tariffRateMajorFromRecord, type ApprovedTariffRate } from "@/domain/market-data";
import type { OptimizationCandidate, OptimizationProblem } from "@/domain/optimizer";
import { evaluateConfiguration, type ConfigurationEvaluation } from "@/domain/optimizer";
import { annualizePreviewInputs } from "@/domain/annualize-preview";
import type { AnnualSimulationInputs } from "@/domain/annual-schema";
import {
  auditEvents,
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
  const [market, studies, fleet, finance, rfqs, quotes, telemetry, recentStudies, recentMarketData, recentFleetAssets, recentFinanceCases, recentRfqs, recentTelemetryConnections, recentSupplierQuotes, siteOptions, scenarioOptions] = await Promise.all([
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
    database.select({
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
    database.select({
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
    database.select({
      id: financeCases.id,
      name: financeCases.name,
      structureType: financeCases.structureType,
      assumptions: financeCases.assumptions,
      results: financeCases.results,
      scenarioId: financeCases.scenarioId,
      scenarioName: scenarios.name,
      countryCode: sites.countryCode,
    })
      .from(financeCases)
      .innerJoin(scenarios, eq(financeCases.scenarioId, scenarios.id))
      .innerJoin(sites, eq(scenarios.siteId, sites.id))
      .where(eq(financeCases.organizationId, organizationId))
      .orderBy(desc(financeCases.createdAt))
      .limit(5),
    database.select({
      id: procurementRfqs.id,
      title: procurementRfqs.title,
      status: procurementRfqs.status,
      evaluationCurrency: procurementRfqs.evaluationCurrency,
      scenarioId: procurementRfqs.scenarioId,
      scenarioName: scenarios.name,
      lines: procurementRfqs.lines,
    })
      .from(procurementRfqs)
      .innerJoin(scenarios, eq(procurementRfqs.scenarioId, scenarios.id))
      .where(eq(procurementRfqs.organizationId, organizationId))
      .orderBy(desc(procurementRfqs.createdAt))
      .limit(5),
    database.select({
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
    database.select({
      id: supplierQuotes.id,
      rfqId: supplierQuotes.rfqId,
      currency: supplierQuotes.currency,
      quote: supplierQuotes.quote,
      submittedAt: supplierQuotes.submittedAt,
    })
      .from(supplierQuotes)
      .where(eq(supplierQuotes.organizationId, organizationId))
      .orderBy(desc(supplierQuotes.submittedAt))
      .limit(20),
    database.select({ id: sites.id, name: sites.name }).from(sites).where(eq(sites.organizationId, organizationId)).orderBy(sites.name),
    database.select({ id: scenarios.id, name: scenarios.name, siteName: sites.name, countryCode: sites.countryCode }).from(scenarios)
      .innerJoin(sites, eq(scenarios.siteId, sites.id))
      .where(and(eq(sites.organizationId, organizationId), isNull(sites.deletedAt), isNull(scenarios.deletedAt)))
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
    recentMarketData,
    recentFleetAssets,
    recentFinanceCases,
    recentRfqs,
    recentSupplierQuotes,
    recentTelemetryConnections,
    siteOptions,
    scenarioOptions,
  };
}

/**
 * The newest approved tariff record per market, resolved as the default
 * rate basis for new simulations. A market appears only when its newest
 * approved record carries a parseable per-kWh rate.
 */
export async function listApprovedTariffs(
  organizationId: string,
): Promise<Record<string, ApprovedTariffRate>> {
  const rows = await db()
    .select({
      countryCode: marketDataRecords.countryCode,
      payload: marketDataRecords.payload,
      sourceTitle: marketDataRecords.sourceTitle,
      sourceUrl: marketDataRecords.sourceUrl,
      version: marketDataRecords.version,
      effectiveFrom: marketDataRecords.effectiveFrom,
    })
    .from(marketDataRecords)
    .where(
      and(
        eq(marketDataRecords.organizationId, organizationId),
        eq(marketDataRecords.type, "tariff"),
        eq(marketDataRecords.reviewStatus, "approved"),
      ),
    )
    .orderBy(
      marketDataRecords.countryCode,
      desc(marketDataRecords.effectiveFrom),
      desc(marketDataRecords.createdAt),
    );

  const byCountry: Record<string, ApprovedTariffRate> = {};
  for (const row of rows) {
    if (byCountry[row.countryCode]) continue; // first row per country is newest
    const rateMajor = tariffRateMajorFromRecord({
      payload: row.payload as Record<string, unknown>,
    });
    if (rateMajor === null) continue;
    byCountry[row.countryCode] = {
      rateMajor,
      sourceTitle: row.sourceTitle,
      sourceUrl: row.sourceUrl,
      version: row.version,
      effectiveFrom: row.effectiveFrom,
    };
  }
  return byCountry;
}

export interface OptimizationStudyDetail {
  id: string;
  status: string;
  objective: string;
  problem: OptimizationProblem | null;
  candidates: OptimizationCandidate[] | null;
  requestedBy: string;
  createdAt: Date;
  completedAt: Date | null;
  scenarioId: string;
  scenarioName: string;
  countryCode: string;
}

/** One optimization study with its scenario and market context. */
export async function getOptimizationStudy(
  organizationId: string,
  studyId: string,
): Promise<OptimizationStudyDetail | null> {
  const rows = await db()
    .select({
      id: optimizationStudies.id,
      status: optimizationStudies.status,
      objective: optimizationStudies.objective,
      problem: optimizationStudies.problem,
      candidates: optimizationStudies.candidates,
      requestedBy: optimizationStudies.requestedBy,
      createdAt: optimizationStudies.createdAt,
      completedAt: optimizationStudies.completedAt,
      scenarioId: optimizationStudies.scenarioId,
      scenarioName: scenarios.name,
      countryCode: sites.countryCode,
    })
    .from(optimizationStudies)
    .innerJoin(scenarios, eq(optimizationStudies.scenarioId, scenarios.id))
    .innerJoin(sites, eq(scenarios.siteId, sites.id))
    .where(
      and(eq(optimizationStudies.id, studyId), eq(sites.organizationId, organizationId)),
    )
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  return {
    ...row,
    problem: row.problem as OptimizationProblem | null,
    candidates: row.candidates as OptimizationCandidate[] | null,
  };
}

/**
 * The scenario's saved design evaluated under the study's own cost model
 * and constraints (plus the annualized base inputs the study searched,
 * which cost sensitivity reuses). Returns null when the scenario has no
 * stored preview inputs or the study is not in the caller's organization.
 */
export async function getSavedDesignMetrics(
  organizationId: string,
  studyId: string,
): Promise<{ evaluation: ConfigurationEvaluation; baseInputs: AnnualSimulationInputs } | null> {
  const rows = await db()
    .select({
      problem: optimizationStudies.problem,
    })
    .from(optimizationStudies)
    .innerJoin(scenarios, eq(optimizationStudies.scenarioId, scenarios.id))
    .innerJoin(sites, eq(scenarios.siteId, sites.id))
    .where(
      and(eq(optimizationStudies.id, studyId), eq(sites.organizationId, organizationId)),
    )
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  const parsed = (() => { try { return readOptimizationSnapshot(row.problem); } catch { return null; } })();
  if (!parsed) return null;
  const problem = parsed;
  const previewInputs = parsed.execution.inputs;
  const baseInputs = annualizePreviewInputs(previewInputs);
  return {
    evaluation: evaluateConfiguration(
      baseInputs,
      problem,
      previewInputs.pv.dcKwp,
      previewInputs.battery.usableKwh,
      previewInputs.inverter.acKw,
    ),
    baseInputs,
  };
}

export interface MarketDataHistoryEntry {
  action: string;
  createdAt: Date;
  /** Display name captured at event time, when the actor had one. */
  actorName: string | null;
}

/**
 * The audit trail for a set of records of one subject type, oldest first,
 * grouped by record id. For market data this is the review history
 * (submit, reject, resubmit, approve); for other delivery records it is
 * the create/delete trail.
 */
export async function listAuditHistory(
  organizationId: string,
  subjectType: string,
  recordIds: string[],
): Promise<Record<string, MarketDataHistoryEntry[]>> {
  if (recordIds.length === 0) return {};
  const rows = await db()
    .select({
      subjectId: auditEvents.subjectId,
      action: auditEvents.action,
      createdAt: auditEvents.createdAt,
      metadata: auditEvents.metadata,
    })
    .from(auditEvents)
    .where(
      and(
        eq(auditEvents.organizationId, organizationId),
        eq(auditEvents.subjectType, subjectType),
        inArray(auditEvents.subjectId, recordIds),
      ),
    )
    .orderBy(auditEvents.createdAt);

  const byRecord: Record<string, MarketDataHistoryEntry[]> = {};
  for (const row of rows) {
    if (!row.subjectId) continue;
    const metadata = row.metadata as { actorName?: unknown } | null;
    (byRecord[row.subjectId] ??= []).push({
      action: row.action,
      createdAt: row.createdAt,
      actorName:
        typeof metadata?.actorName === "string" ? metadata.actorName : null,
    });
  }
  return byRecord;
}
