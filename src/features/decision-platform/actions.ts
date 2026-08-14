"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  auditEvents,
  financeCases,
  fleetAssets,
  marketDataRecords,
  optimizationStudies,
  procurementRfqs,
  scenarios,
  sites,
  telemetryConnections,
} from "@/db/schema";
import { approveMarketData, marketDataRecordSchema } from "@/domain/market-data";
import { evaluateFinancingCase } from "@/domain/project-finance";
import { optimizationProblemSchema } from "@/domain/optimizer";
import { can, type Action } from "@/lib/authz/policy";
import { dispatchOptimizationStudy } from "@/lib/jobs/optimization";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { processOptimizationStudy } from "./optimization-worker";

async function authorize(action: Action) {
  const context = await getWorkspaceContext();
  const organization = context?.organization;
  if (!context || !organization) throw new Error("Authentication and an organization are required.");
  const actor = { authUserId: context.authUserId, organizationId: organization.id, role: organization.role };
  if (!can(actor, action, { organizationId: organization.id })) throw new Error("You do not have permission for this action.");
  return actor;
}

async function ownedScenario(scenarioId: string, organizationId: string) {
  const rows = await db().select({ id: scenarios.id }).from(scenarios)
    .innerJoin(sites, eq(scenarios.siteId, sites.id))
    .where(and(eq(scenarios.id, scenarioId), eq(sites.organizationId, organizationId))).limit(1);
  return rows[0] ?? null;
}

export async function createMarketDataAction(formData: FormData): Promise<void> {
  const actor = await authorize("market-data.manage");
  const id = crypto.randomUUID();
  const record = marketDataRecordSchema.parse({
    id,
    type: String(formData.get("type")),
    countryCode: String(formData.get("countryCode")).toUpperCase(),
    admin1: null,
    utility: String(formData.get("utility") || "") || null,
    currency: String(formData.get("currency") || "").toUpperCase() || null,
    version: String(formData.get("version")),
    effectiveFrom: String(formData.get("effectiveFrom")),
    effectiveTo: null,
    sourceUrl: String(formData.get("sourceUrl")),
    sourceTitle: String(formData.get("sourceTitle")),
    payload: { value: String(formData.get("value") ?? "") },
    completeness: "complete",
    reviewStatus: "in-review",
    reviewedBy: null,
    reviewedAt: null,
    notes: "",
  });
  await db().insert(marketDataRecords).values({
    ...record,
    organizationId: actor.organizationId,
    reviewedAt: record.reviewedAt ? new Date(record.reviewedAt) : null,
  });
  revalidatePath("/workspace/decisions");
}

export async function approveMarketDataAction(formData: FormData): Promise<void> {
  const actor = await authorize("market-data.manage");
  const id = String(formData.get("id"));
  const rows = await db().select().from(marketDataRecords)
    .where(and(eq(marketDataRecords.id, id), eq(marketDataRecords.organizationId, actor.organizationId))).limit(1);
  const row = rows[0];
  if (!row) throw new Error("Market-data record not found.");
  const approved = approveMarketData(marketDataRecordSchema.parse({ ...row, reviewedAt: row.reviewedAt?.toISOString() ?? null }), actor.authUserId, new Date().toISOString());
  await db().batch([
    db().update(marketDataRecords).set({ reviewStatus: approved.reviewStatus, reviewedBy: approved.reviewedBy, reviewedAt: new Date(approved.reviewedAt!), updatedAt: new Date() }).where(eq(marketDataRecords.id, id)),
    db().insert(auditEvents).values({ organizationId: actor.organizationId, authUserId: actor.authUserId, action: "market-data.approve", subjectType: "market_data_record", subjectId: id }),
  ]);
  revalidatePath("/workspace/decisions");
}

export async function requestOptimizationStudyAction(formData: FormData): Promise<void> {
  const actor = await authorize("optimization.request");
  const scenarioId = String(formData.get("scenarioId"));
  if (!await ownedScenario(scenarioId, actor.organizationId)) throw new Error("Scenario not found.");
  const problem = optimizationProblemSchema.parse({
    objective: String(formData.get("objective")),
    maximumCapexMinor: null,
    minimumRenewableFrac: null,
    maximumUnservedKwh: 0,
    pvCandidatesKwp: [0, 5, 10, 20],
    batteryCandidatesKwh: [0, 5, 10, 20],
    inverterCandidatesKw: [5, 10, 20],
    cost: { pvMinorPerKwp: 80_000, batteryMinorPerKwh: 60_000, inverterMinorPerKw: 40_000, fixedMinor: 100_000 },
  });
  const studyId = crypto.randomUUID();
  await db().insert(optimizationStudies).values({ id: studyId, organizationId: actor.organizationId, scenarioId, objective: problem.objective, problem, requestedBy: actor.authUserId });
  const dispatch = await dispatchOptimizationStudy(studyId);
  if (dispatch.mode === "inline") await processOptimizationStudy(studyId);
  revalidatePath("/workspace/decisions");
}

export async function createFleetAssetAction(formData: FormData): Promise<void> {
  const actor = await authorize("fleet.manage");
  const siteId = String(formData.get("siteId"));
  const owned = await db().select({ id: sites.id }).from(sites).where(and(eq(sites.id, siteId), eq(sites.organizationId, actor.organizationId))).limit(1);
  if (!owned[0]) throw new Error("Site not found.");
  await db().insert(fleetAssets).values({ organizationId: actor.organizationId, siteId, assetType: String(formData.get("assetType")), name: String(formData.get("name")), specifications: {} });
  revalidatePath("/workspace/decisions");
}

export async function createFinanceCaseAction(formData: FormData): Promise<void> {
  const actor = await authorize("finance.manage");
  const scenarioId = String(formData.get("scenarioId"));
  if (!await ownedScenario(scenarioId, actor.organizationId)) throw new Error("Scenario not found.");
  const capexMinor = Number(formData.get("capexMinor"));
  const assumptions = { projectCapexMinor: capexMinor, annualRevenueMinor: Number(formData.get("annualRevenueMinor")), annualOperatingCostMinor: Number(formData.get("annualOperatingCostMinor")), analysisYears: 20, discountRateFrac: 0.1, structure: { type: "cash" as const, equityMinor: capexMinor } };
  const results = evaluateFinancingCase(assumptions);
  await db().insert(financeCases).values({ organizationId: actor.organizationId, scenarioId, name: String(formData.get("name")), structureType: "cash", assumptions, results, createdBy: actor.authUserId });
  revalidatePath("/workspace/decisions");
}

export async function createRfqAction(formData: FormData): Promise<void> {
  const actor = await authorize("procurement.manage");
  const scenarioId = String(formData.get("scenarioId"));
  if (!await ownedScenario(scenarioId, actor.organizationId)) throw new Error("Scenario not found.");
  await db().insert(procurementRfqs).values({ organizationId: actor.organizationId, scenarioId, title: String(formData.get("title")), evaluationCurrency: String(formData.get("currency")).toUpperCase(), lines: [], createdBy: actor.authUserId });
  revalidatePath("/workspace/decisions");
}

export async function createTelemetryConnectionAction(formData: FormData): Promise<void> {
  const actor = await authorize("telemetry.manage");
  const siteId = String(formData.get("siteId"));
  const owned = await db().select({ id: sites.id }).from(sites).where(and(eq(sites.id, siteId), eq(sites.organizationId, actor.organizationId))).limit(1);
  if (!owned[0]) throw new Error("Site not found.");
  await db().insert(telemetryConnections).values({ organizationId: actor.organizationId, siteId, provider: String(formData.get("provider")), externalSiteId: String(formData.get("externalSiteId")), status: "pending", configuration: {} });
  revalidatePath("/workspace/decisions");
}
