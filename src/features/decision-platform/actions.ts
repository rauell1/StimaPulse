"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  assumptionSets,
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
import { approveMarketData, marketDataRecordSchema, rejectMarketData, submitMarketData } from "@/domain/market-data";
import { evaluateFinancingCase } from "@/domain/project-finance";
import { balancedWeightsError, balancedWeightsFromRatios, optimizationProblemSchema, rerunProblem, type BalancedWeights } from "@/domain/optimizer";
import { can, type Action } from "@/lib/authz/policy";
import { reviewedInputs, assertTariffEvidence } from "@/domain/decision-evidence";
import { reserveUsage, quotaFailure } from "@/lib/security/reservations";
import { outboxInsert, dispatchOutbox } from "@/lib/jobs/outbox";
import { serverEnv } from "@/lib/config/env";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { firstIssueMessage, type ActionState } from "@/features/workspace/schemas";
import { readOptimizationSnapshot, snapshotOptimization } from "./optimization-snapshot";
import { previewInputsSchema } from "@/domain/schema";
import { formMoneyInput, MoneyFieldError } from "@/features/workspace/money-input";
import { SUPPORTED_MARKETS } from "@/features/workspace/schemas";
import { processOptimizationStudy } from "./optimization-worker";

async function authorize(action: Action) {
  const context = await getWorkspaceContext();
  const organization = context?.organization;
  if (!context || !organization) {
    throw new Error("Sign in and choose an organization first.");
  }
  const actor = {
    authUserId: context.authUserId,
    organizationId: organization.id,
    role: organization.role,
    displayName: context.displayName,
    planTier: organization.planTier,
    planExpiresAt: organization.planExpiresAt,
  };
  if (!can(actor, action, { organizationId: organization.id })) {
    throw new Error("You don't have permission for this action.");
  }
  return actor;
}

/** Map an action failure to a message safe to show inline in the form. */
function toActionError(error: unknown): string {
  if (error instanceof z.ZodError) return firstIssueMessage(error);
  if (error instanceof Error && error.message) return error.message;
  return "Something went wrong. Try again.";
}

async function ownedScenario(scenarioId: string, organizationId: string) {
  const rows = await db().select({ id: scenarios.id, countryCode: sites.countryCode }).from(scenarios)
    .innerJoin(sites, eq(scenarios.siteId, sites.id))
    .where(and(eq(scenarios.id, scenarioId), eq(sites.organizationId, organizationId))).limit(1);
  return rows[0] ?? null;
}

/**
 * Balanced-objective weights from the form, or undefined for any other
 * objective (which ignores weights). The form submits RATIOS to the
 * balanced defaults (1 = default emphasis); they are validated in those
 * units so errors read naturally, then converted to the raw weights the
 * engine scores with. Throws on unusable values so the caller surfaces
 * the message inline.
 */
function readBalancedWeights(formData: FormData, objective: string): BalancedWeights | undefined {
  if (objective !== "balanced") return undefined;
  const ratios: BalancedWeights = {
    lifecycleCost: Number(formData.get("weightLifecycleCost")),
    renewableShortfall: Number(formData.get("weightRenewableShortfall")),
    unserved: Number(formData.get("weightUnserved")),
  };
  const error = balancedWeightsError(ratios);
  if (error) throw new Error(error);
  return balancedWeightsFromRatios(ratios);
}

export async function createMarketDataAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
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
    await db().batch([
      db().insert(marketDataRecords).values({
        ...record,
        organizationId: actor.organizationId,
        reviewedAt: record.reviewedAt ? new Date(record.reviewedAt) : null,
      }),
      db().insert(auditEvents).values({
        organizationId: actor.organizationId,
        authUserId: actor.authUserId,
        action: "market-data.submit",
        subjectType: "market_data_record",
        subjectId: id,
        metadata: { actorName: actor.displayName },
      }),
    ]);
    revalidatePath("/workspace/decisions");
    return {};
  } catch (error) {
    return { error: quotaFailure(error) ? "Daily optimization quota reached. Try again tomorrow." : toActionError(error) };
  }
}

export async function deleteMarketDataAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const actor = await authorize("market-data.manage");
    const id = String(formData.get("id"));
    const owned = await db().select({ id: marketDataRecords.id }).from(marketDataRecords)
      .where(and(eq(marketDataRecords.id, id), eq(marketDataRecords.organizationId, actor.organizationId))).limit(1);
    if (!owned[0]) return { error: "That market record was not found." };
    await db().batch([
      db().delete(marketDataRecords).where(eq(marketDataRecords.id, id)),
      db().insert(auditEvents).values({ organizationId: actor.organizationId, authUserId: actor.authUserId, action: "market-data.delete", subjectType: "market_data_record", subjectId: id, metadata: { actorName: actor.displayName } }),
    ]);
    revalidatePath("/workspace/decisions");
    return {};
  } catch (error) {
    return { error: quotaFailure(error) ? "Daily optimization quota reached. Try again tomorrow." : toActionError(error) };
  }
}

export async function resubmitMarketDataAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const actor = await authorize("market-data.manage");
    const id = String(formData.get("id"));
    const rows = await db().select().from(marketDataRecords)
      .where(and(eq(marketDataRecords.id, id), eq(marketDataRecords.organizationId, actor.organizationId))).limit(1);
    const row = rows[0];
    if (!row) return { error: "That market record was not found." };

    const current = marketDataRecordSchema.parse({
      ...row,
      reviewedAt: row.reviewedAt?.toISOString() ?? null,
    });
    if (current.reviewStatus !== "rejected") {
      return { error: "Only rejected records can be resubmitted for review." };
    }

    const edited = marketDataRecordSchema.parse({
      ...current,
      utility: String(formData.get("utility") || "") || null,
      currency: String(formData.get("currency") || "").toUpperCase() || null,
      version: String(formData.get("version")),
      effectiveFrom: String(formData.get("effectiveFrom")),
      sourceUrl: String(formData.get("sourceUrl")),
      sourceTitle: String(formData.get("sourceTitle")),
      payload: { value: String(formData.get("value") ?? "") },
    });

    // Restarts the review loop: rejected -> in-review, reviewer evidence cleared.
    const resubmitted = submitMarketData(edited);
    await db().batch([
      db().update(marketDataRecords).set({
        utility: resubmitted.utility,
        currency: resubmitted.currency,
        version: resubmitted.version,
        effectiveFrom: resubmitted.effectiveFrom,
        sourceUrl: resubmitted.sourceUrl,
        sourceTitle: resubmitted.sourceTitle,
        payload: resubmitted.payload,
        reviewStatus: resubmitted.reviewStatus,
        reviewedBy: null,
        reviewedAt: null,
        // A fresh review starts clean - the rejection reason is not carried over.
        notes: "",
        updatedAt: new Date(),
      }).where(eq(marketDataRecords.id, id)),
      db().insert(auditEvents).values({ organizationId: actor.organizationId, authUserId: actor.authUserId, action: "market-data.resubmit", subjectType: "market_data_record", subjectId: id, metadata: { actorName: actor.displayName } }),
    ]);
    revalidatePath("/workspace/decisions");
    return {};
  } catch (error) {
    return { error: quotaFailure(error) ? "Daily optimization quota reached. Try again tomorrow." : toActionError(error) };
  }
}

export async function approveMarketDataAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const actor = await authorize("market-data.manage");
    const id = String(formData.get("id"));
    const rows = await db().select().from(marketDataRecords)
      .where(and(eq(marketDataRecords.id, id), eq(marketDataRecords.organizationId, actor.organizationId))).limit(1);
    const row = rows[0];
    if (!row) return { error: "That market record was not found." };
    const approved = approveMarketData(
      marketDataRecordSchema.parse({ ...row, reviewedAt: row.reviewedAt?.toISOString() ?? null }),
      actor.authUserId,
      new Date().toISOString(),
    );
    await db().batch([
      db().update(marketDataRecords).set({ reviewStatus: approved.reviewStatus, reviewedBy: approved.reviewedBy, reviewedAt: new Date(approved.reviewedAt!), updatedAt: new Date() }).where(eq(marketDataRecords.id, id)),
      db().insert(auditEvents).values({ organizationId: actor.organizationId, authUserId: actor.authUserId, action: "market-data.approve", subjectType: "market_data_record", subjectId: id, metadata: { actorName: actor.displayName } }),
    ]);
    revalidatePath("/workspace/decisions");
    return {};
  } catch (error) {
    return { error: quotaFailure(error) ? "Daily optimization quota reached. Try again tomorrow." : toActionError(error) };
  }
}

export async function rejectMarketDataAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const actor = await authorize("market-data.manage");
    const id = String(formData.get("id"));
    const rows = await db().select().from(marketDataRecords)
      .where(and(eq(marketDataRecords.id, id), eq(marketDataRecords.organizationId, actor.organizationId))).limit(1);
    const row = rows[0];
    if (!row) return { error: "That market record was not found." };
    const rejected = rejectMarketData(
      marketDataRecordSchema.parse({
        ...row,
        reviewedAt: row.reviewedAt?.toISOString() ?? null,
        notes: String(formData.get("notes") || ""),
      }),
      actor.authUserId,
      new Date().toISOString(),
    );
    await db().batch([
      db().update(marketDataRecords).set({ reviewStatus: rejected.reviewStatus, reviewedBy: rejected.reviewedBy, reviewedAt: new Date(rejected.reviewedAt!), notes: rejected.notes, updatedAt: new Date() }).where(eq(marketDataRecords.id, id)),
      db().insert(auditEvents).values({ organizationId: actor.organizationId, authUserId: actor.authUserId, action: "market-data.reject", subjectType: "market_data_record", subjectId: id, metadata: { actorName: actor.displayName } }),
    ]);
    revalidatePath("/workspace/decisions");
    return {};
  } catch (error) {
    return { error: quotaFailure(error) ? "Daily optimization quota reached. Try again tomorrow." : toActionError(error) };
  }
}

export async function requestOptimizationStudyAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const actor = await authorize("optimization.request");
    const scenarioId = String(formData.get("scenarioId"));
    if (!await ownedScenario(scenarioId, actor.organizationId)) {
      throw new Error("That project option was not found.");
    }
    const snapshots = await db().select({ id: assumptionSets.id, data: assumptionSets.data })
      .from(scenarios).innerJoin(assumptionSets, eq(scenarios.activeAssumptionSetId, assumptionSets.id))
      .where(eq(scenarios.id, scenarioId)).limit(1);
    const snapshot = snapshots[0];
    const inputs = reviewedInputs(previewInputsSchema.parse((snapshot?.data as { previewInputs?: unknown })?.previewInputs),formData,actor.authUserId);
    if (formData.get("costReviewed") !== "on") throw new Error("Confirm that the costs were reviewed for this scenario.");
    const objective = String(formData.get("objective"));
    const weights = readBalancedWeights(formData, objective);
    const problem = snapshotOptimization(optimizationProblemSchema.parse({
      objective,
      weights,
      maximumCapexMinor: null,
      minimumRenewableFrac: null,
      maximumUnservedKwh: 0,
      pvCandidatesKwp: [0, 5, 10, 20],
      batteryCandidatesKwh: [0, 5, 10, 20],
      inverterCandidatesKw: [5, 10, 20],
      cost: Object.fromEntries([
        ["pvMinorPerKwp", "pvCostPerKwp"], ["batteryMinorPerKwh", "batteryCostPerKwh"],
        ["inverterMinorPerKw", "inverterCostPerKw"], ["fixedMinor", "fixedCost"],
      ].map(([key, field]) => [key, formMoneyInput(formData, field, inputs.site.currency)])),
    }), inputs, { assumptionSetId: snapshot.id, costCurrency: String(formData.get("costCurrency")),
      costSource: String(formData.get("costSource") ?? ""), costReviewedAt: String(formData.get("costReviewedAt")),
      costReviewedBy: actor.authUserId });
    const studyId = crypto.randomUUID();
    await db().batch([
      reserveUsage(actor.organizationId, studyId, "optimization-study", 1, 20),
      outboxInsert("optimization-study", studyId, actor.organizationId),
      db().insert(optimizationStudies).values({ id: studyId, organizationId: actor.organizationId, scenarioId, objective: problem.objective, problem, requestedBy: actor.authUserId }),
      db().insert(auditEvents).values({ organizationId: actor.organizationId, authUserId: actor.authUserId, action: "optimization.request", subjectType: "optimization_study", subjectId: studyId, metadata: { actorName: actor.displayName } }),
    ]);
    const dispatch = { mode: serverEnv().BACKGROUND_JOBS_MODE };
    if (dispatch.mode === "qstash") await dispatchOutbox().catch(() => undefined);
    if (dispatch.mode === "inline") await processOptimizationStudy(studyId);
    revalidatePath("/workspace/decisions");
    return {};
  } catch (error) {
    if (error instanceof MoneyFieldError) return { error: "Check the highlighted amount.", fieldErrors: {[error.field]:error.message} };
    return { error: quotaFailure(error) ? "Daily optimization quota reached. Try again tomorrow." : toActionError(error) };
  }
}

/**
 * Re-runs a study from its results page: creates a NEW study derived from
 * the stored one - same candidate grid, constraints and costs, with the
 * objective and balanced weights from the form - then dispatches it and
 * lands the user on the new study's results page. The original study and
 * its results are left intact for comparison.
 */
export async function rerunOptimizationStudyAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  let createdId: string | null = null;
  try {
    const actor = await authorize("optimization.request");
    const sourceId = String(formData.get("studyId"));
    const rows = await db()
      .select({
        scenarioId: optimizationStudies.scenarioId,
        problem: optimizationStudies.problem,
      })
      .from(optimizationStudies)
      .innerJoin(scenarios, eq(optimizationStudies.scenarioId, scenarios.id))
      .innerJoin(sites, eq(scenarios.siteId, sites.id))
      .where(
        and(eq(optimizationStudies.id, sourceId), eq(sites.organizationId, actor.organizationId)),
      )
      .limit(1);
    const row = rows[0];
    if (!row) return { error: "That optimization study was not found." };
    const objective = String(formData.get("objective"));
    const weights = readBalancedWeights(formData, objective);
    const original = readOptimizationSnapshot(row.problem);
    assertTariffEvidence(original.execution.inputs);
    const problem = { ...rerunProblem(
      original,
      objective,
      weights,
    ), execution: original.execution };
    const studyId = crypto.randomUUID();
    await db().batch([
      reserveUsage(actor.organizationId, studyId, "optimization-study", 1, 20),
      outboxInsert("optimization-study", studyId, actor.organizationId),
      db().insert(optimizationStudies).values({ id: studyId, organizationId: actor.organizationId, scenarioId: row.scenarioId, objective: problem.objective, problem, requestedBy: actor.authUserId }),
      db().insert(auditEvents).values({ organizationId: actor.organizationId, authUserId: actor.authUserId, action: "optimization.request", subjectType: "optimization_study", subjectId: studyId, metadata: { actorName: actor.displayName } }),
    ]);
    const dispatch = { mode: serverEnv().BACKGROUND_JOBS_MODE };
    if (dispatch.mode === "qstash") await dispatchOutbox().catch(() => undefined);
    if (dispatch.mode === "inline") await processOptimizationStudy(studyId);
    createdId = studyId;
  } catch (error) {
    return { error: quotaFailure(error) ? "Daily optimization quota reached. Try again tomorrow." : toActionError(error) };
  }
  if (!createdId) return { error: "The re-run could not be created." };
  revalidatePath("/workspace/decisions");
  redirect(`/workspace/decisions/optimization/${createdId}`);
}

export async function createFleetAssetAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const actor = await authorize("fleet.manage");
    const siteId = String(formData.get("siteId"));
    const owned = await db().select({ id: sites.id }).from(sites).where(and(eq(sites.id, siteId), eq(sites.organizationId, actor.organizationId))).limit(1);
    if (!owned[0]) throw new Error("That site was not found.");
    const assetId = crypto.randomUUID();
    await db().batch([
      db().insert(fleetAssets).values({ id: assetId, organizationId: actor.organizationId, siteId, assetType: String(formData.get("assetType")), name: String(formData.get("name")), specifications: {} }),
      db().insert(auditEvents).values({ organizationId: actor.organizationId, authUserId: actor.authUserId, action: "fleet.create", subjectType: "fleet_asset", subjectId: assetId, metadata: { actorName: actor.displayName } }),
    ]);
    revalidatePath("/workspace/decisions");
    return {};
  } catch (error) {
    return { error: quotaFailure(error) ? "Daily optimization quota reached. Try again tomorrow." : toActionError(error) };
  }
}

export async function deleteFleetAssetAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const actor = await authorize("fleet.manage");
    const id = String(formData.get("id"));
    const owned = await db().select({ id: fleetAssets.id }).from(fleetAssets)
      .where(and(eq(fleetAssets.id, id), eq(fleetAssets.organizationId, actor.organizationId))).limit(1);
    if (!owned[0]) return { error: "That asset was not found." };
    await db().batch([
      db().delete(fleetAssets).where(eq(fleetAssets.id, id)),
      db().insert(auditEvents).values({ organizationId: actor.organizationId, authUserId: actor.authUserId, action: "fleet.delete", subjectType: "fleet_asset", subjectId: id, metadata: { actorName: actor.displayName } }),
    ]);
    revalidatePath("/workspace/decisions");
    return {};
  } catch (error) {
    return { error: quotaFailure(error) ? "Daily optimization quota reached. Try again tomorrow." : toActionError(error) };
  }
}

export async function createFinanceCaseAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const actor = await authorize("finance.manage");
    const scenarioId = String(formData.get("scenarioId"));
    const scenario = await ownedScenario(scenarioId, actor.organizationId);
    if (!scenario) throw new Error("That project option was not found.");
    const market = SUPPORTED_MARKETS.find(item => item.countryCode === scenario.countryCode);
    if (!market) throw new Error("This project needs a supported country before you can enter costs.");
    const currency = market.currency;
    const capexMinor = formMoneyInput(formData, "upfrontCost", currency);
    const annualRevenueMinor = formMoneyInput(formData, "annualRevenue", currency);
    const annualOperatingCostMinor = formMoneyInput(formData, "annualOperatingCost", currency);
    const assumptions = {
      projectCapexMinor: capexMinor,
      annualRevenueMinor,
      annualOperatingCostMinor,
      analysisYears: 20,
      discountRateFrac: 0.1,
      structure: { type: "cash" as const, equityMinor: capexMinor },
    };
    const results = evaluateFinancingCase(assumptions);
    const caseId = crypto.randomUUID();
    await db().batch([
      db().insert(financeCases).values({ id: caseId, organizationId: actor.organizationId, scenarioId, name: String(formData.get("name")), structureType: "cash", assumptions, results, createdBy: actor.authUserId }),
      db().insert(auditEvents).values({ organizationId: actor.organizationId, authUserId: actor.authUserId, action: "finance.create", subjectType: "finance_case", subjectId: caseId, metadata: { actorName: actor.displayName } }),
    ]);
    revalidatePath("/workspace/decisions");
    return {};
  } catch (error) {
    if (error instanceof MoneyFieldError) return { error: "Check the highlighted amount.", fieldErrors: {[error.field]:error.message} };
    return { error: quotaFailure(error) ? "Daily optimization quota reached. Try again tomorrow." : toActionError(error) };
  }
}

export async function deleteFinanceCaseAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const actor = await authorize("finance.manage");
    const id = String(formData.get("id"));
    const owned = await db().select({ id: financeCases.id }).from(financeCases)
      .where(and(eq(financeCases.id, id), eq(financeCases.organizationId, actor.organizationId))).limit(1);
    if (!owned[0]) return { error: "That finance case was not found." };
    await db().batch([
      db().delete(financeCases).where(eq(financeCases.id, id)),
      db().insert(auditEvents).values({ organizationId: actor.organizationId, authUserId: actor.authUserId, action: "finance.delete", subjectType: "finance_case", subjectId: id, metadata: { actorName: actor.displayName } }),
    ]);
    revalidatePath("/workspace/decisions");
    return {};
  } catch (error) {
    return { error: quotaFailure(error) ? "Daily optimization quota reached. Try again tomorrow." : toActionError(error) };
  }
}

export async function createRfqAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const actor = await authorize("procurement.manage");
    const scenarioId = String(formData.get("scenarioId"));
    if (!await ownedScenario(scenarioId, actor.organizationId)) {
      throw new Error("That project option was not found.");
    }
    const rfqId = crypto.randomUUID();
    await db().batch([
      db().insert(procurementRfqs).values({ id: rfqId, organizationId: actor.organizationId, scenarioId, title: String(formData.get("title")), evaluationCurrency: String(formData.get("currency")).toUpperCase(), lines: [], createdBy: actor.authUserId }),
      db().insert(auditEvents).values({ organizationId: actor.organizationId, authUserId: actor.authUserId, action: "procurement.create", subjectType: "procurement_rfq", subjectId: rfqId, metadata: { actorName: actor.displayName } }),
    ]);
    revalidatePath("/workspace/decisions");
    return {};
  } catch (error) {
    return { error: quotaFailure(error) ? "Daily optimization quota reached. Try again tomorrow." : toActionError(error) };
  }
}

export async function deleteRfqAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const actor = await authorize("procurement.manage");
    const id = String(formData.get("id"));
    const owned = await db().select({ id: procurementRfqs.id }).from(procurementRfqs)
      .where(and(eq(procurementRfqs.id, id), eq(procurementRfqs.organizationId, actor.organizationId))).limit(1);
    if (!owned[0]) return { error: "That RFQ was not found." };
    await db().batch([
      db().delete(procurementRfqs).where(eq(procurementRfqs.id, id)),
      db().insert(auditEvents).values({ organizationId: actor.organizationId, authUserId: actor.authUserId, action: "procurement.delete", subjectType: "procurement_rfq", subjectId: id, metadata: { actorName: actor.displayName } }),
    ]);
    revalidatePath("/workspace/decisions");
    return {};
  } catch (error) {
    return { error: quotaFailure(error) ? "Daily optimization quota reached. Try again tomorrow." : toActionError(error) };
  }
}

export async function createTelemetryConnectionAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const actor = await authorize("telemetry.manage");
    const siteId = String(formData.get("siteId"));
    const owned = await db().select({ id: sites.id }).from(sites).where(and(eq(sites.id, siteId), eq(sites.organizationId, actor.organizationId))).limit(1);
    if (!owned[0]) throw new Error("That site was not found.");
    const connectionId = crypto.randomUUID();
    await db().batch([
      db().insert(telemetryConnections).values({ id: connectionId, organizationId: actor.organizationId, siteId, provider: String(formData.get("provider")), externalSiteId: String(formData.get("externalSiteId")), status: "pending", configuration: {} }),
      db().insert(auditEvents).values({ organizationId: actor.organizationId, authUserId: actor.authUserId, action: "telemetry.create", subjectType: "telemetry_connection", subjectId: connectionId, metadata: { actorName: actor.displayName } }),
    ]);
    revalidatePath("/workspace/decisions");
    return {};
  } catch (error) {
    return { error: quotaFailure(error) ? "Daily optimization quota reached. Try again tomorrow." : toActionError(error) };
  }
}

export async function deleteTelemetryConnectionAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const actor = await authorize("telemetry.manage");
    const id = String(formData.get("id"));
    const owned = await db().select({ id: telemetryConnections.id }).from(telemetryConnections)
      .where(and(eq(telemetryConnections.id, id), eq(telemetryConnections.organizationId, actor.organizationId))).limit(1);
    if (!owned[0]) return { error: "That connection was not found." };
    await db().batch([
      db().delete(telemetryConnections).where(eq(telemetryConnections.id, id)),
      db().insert(auditEvents).values({ organizationId: actor.organizationId, authUserId: actor.authUserId, action: "telemetry.delete", subjectType: "telemetry_connection", subjectId: id, metadata: { actorName: actor.displayName } }),
    ]);
    revalidatePath("/workspace/decisions");
    return {};
  } catch (error) {
    return { error: quotaFailure(error) ? "Daily optimization quota reached. Try again tomorrow." : toActionError(error) };
  }
}
