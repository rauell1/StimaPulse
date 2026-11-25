"use server";

import { calculationDatabaseCode } from "./calculation-errors";
import type { SizingCatalog } from "@/domain/sizing/catalog";
import { reviewedInputs } from "@/domain/decision-evidence";
import { assumptionFingerprint, evidenceIdentity, runIdempotencyKey } from "./calculation-identity";
import { dispatchCalculation } from "./calculation-dispatch";
import { requestAuthoritativeRunAction } from "./run-actions";
import { outboxInsert } from "@/lib/jobs/outbox";
import { reserveUsage, quotaFailure } from "@/lib/security/reservations";
import { effectivePlan, PLANS, monthWindow, type PlanTier } from "@/lib/billing/plans";
import { loadSizingCatalog } from "./sizing-catalog-source";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import {
  sites,
  scenarios,
  assumptionSets,
  calculationRuns,
  calculationRunEvents,
  auditEvents,
} from "@/db/schema";
import { resolveActor } from "@/lib/authz/membership";
import { can, type Action } from "@/lib/authz/policy";
import { logger } from "@/lib/observability/logger";
import { emitTelemetry } from "@/lib/observability/telemetry";
import { runPreview, ENGINE_NAME, ENGINE_VERSION, SERVER_ENGINE_NAME } from "@/domain/engine";
import { SCHEMA_VERSION, type PreviewInputs } from "@/domain/schema";
import {
  draftToPreviewInputs,
  planDraftSchema,
  type PlanDraft,
} from "./plan-draft";
import { getWorkspaceContext } from "./queries";
import type { ActionState } from "./schemas";
import { hasEnergySystems } from "./systems";
import { persistMultiDayOutlook, runMultiDay } from "./multi-day";
import { draftKeySchema } from "./assessment-draft";
import { finishDraftQuery } from "./draft-persistence";
import { buildThreeScenarioDrafts } from "./scenario-variants";

/**
 * Scenario mutations. Assumption sets are APPEND-ONLY: saving an existing
 * scenario writes the next version and repoints the scenario head - nothing
 * is edited in place. Every save also persists an immutable preview run
 * (authority: "preview") computed server-side from the validated draft, so
 * stored results never depend on what a client claimed to have calculated.
 */

const saveScenarioSchema = z.object({
  siteId: z.string().uuid(),
  name: z.string().trim().min(1, "Give this assessment a name.").max(200, "Use a shorter assessment name."),
  scenarioId: z.string().uuid().optional(), // present = new version
  draft: planDraftSchema,
  draftKey: draftKeySchema.optional(),
});

interface AuthorizedScenarioContext {
  authUserId: string;
  organizationId: string;
  plan: PlanTier;
}

async function authorize(
  action: Action, extra?: Action,
): Promise<AuthorizedScenarioContext | { error: string }> {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");
  const context = await getWorkspaceContext();
  const organizationId = context?.organization?.id;
  if (!organizationId) return { error: "Create an organization first." };
  const actor = await resolveActor(session.user.id, organizationId);
  if (!actor || !can(actor, action, { organizationId }) || (extra && !can(actor, extra, { organizationId }))) {
    return { error: "You don't have permission for this action." };
  }
  return { authUserId: session.user.id, organizationId, plan: effectivePlan(actor) };
}

/** Site must belong to the caller's org (404-style null otherwise). */
async function siteInOrg(siteId: string, organizationId: string) {
  const rows = await db()
    .select({
      id: sites.id,
      gridEnabled: sites.gridEnabled,
      solarEnabled: sites.solarEnabled,
      evChargingEnabled: sites.evChargingEnabled,
    })
    .from(sites)
    .where(
      and(
        eq(sites.id, siteId),
        eq(sites.organizationId, organizationId),
        isNull(sites.deletedAt),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

async function scenarioInOrg(scenarioId: string, organizationId: string) {
  const rows = await db()
    .select({ id: scenarios.id, siteId: scenarios.siteId, name: scenarios.name })
    .from(scenarios)
    .innerJoin(sites, eq(scenarios.siteId, sites.id))
    .where(
      and(
        eq(scenarios.id, scenarioId),
        eq(sites.organizationId, organizationId),
        isNull(scenarios.deletedAt),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

async function nextAssumptionVersion(scenarioId: string): Promise<number> {
  const rows = await db()
    .select({ version: assumptionSets.version })
    .from(assumptionSets)
    .where(eq(assumptionSets.scenarioId, scenarioId))
    .orderBy(assumptionSets.version);
  return rows.length === 0 ? 1 : rows[rows.length - 1].version + 1;
}

export async function saveScenarioAction(previous: ActionState, formData: FormData): Promise<ActionState> {
  return saveAssessment(previous, formData, false);
}
export async function calculateScenarioAction(previous: ActionState, formData: FormData): Promise<ActionState> {
  return saveAssessment(previous, formData, true);
}
async function saveAssessment(_previous: ActionState, formData: FormData, calculate: boolean): Promise<ActionState> {
  const authorization = await authorize("scenario.create", calculate ? "run.request-authoritative" : undefined);
  if ("error" in authorization) return authorization;
  const ctx = authorization;

  let payload: z.infer<typeof saveScenarioSchema>;
  try {
    payload = saveScenarioSchema.parse({
      draftKey: formData.get("draftKey") || undefined,
      siteId: formData.get("siteId"),
      name: formData.get("name"),
      scenarioId: formData.get("scenarioId") || undefined,
      draft: JSON.parse(String(formData.get("draft"))),
    });
  } catch (error) {
    const nameIssue = error instanceof z.ZodError ? error.issues.find(issue => issue.path[0] === "name") : undefined;
    return { error: "Check the assessment name and entries, then try again.", ...(nameIssue ? {fieldErrors: {name: nameIssue.message}} : {}) };
  }

  const site = await siteInOrg(payload.siteId, ctx.organizationId);
  if (!site) return { error: "That site was not found." };
  if (!hasEnergySystems(site)) {
    return { error: "Energy scenarios require Electricity, Solar, or EV to be enabled for the site." };
  }

  if (payload.scenarioId) {
    const existing = await scenarioInOrg(payload.scenarioId, ctx.organizationId);
    if (!existing || existing.siteId !== payload.siteId) return { error: "That assessment was not found in this project." };
  }

  if (payload.draftKey && payload.scenarioId && payload.draftKey !== `scenario:${payload.scenarioId}`) return { error: "Reload the assessment and try again." };
  if (payload.draftKey && !payload.scenarioId && !payload.draftKey.startsWith("new:")) return { error: "Reload the assessment and try again." };

  // Server-side authoritative-for-preview computation from validated inputs.
  let inputs: PreviewInputs;
  let catalog: SizingCatalog;
  let result;
  try {
    catalog = await loadSizingCatalog(ctx.organizationId, payload.draft.countryCode);
    inputs = draftToPreviewInputs(payload.draft, { catalog });
    if (calculate) {
      try { inputs = reviewedInputs(inputs, formData, ctx.authUserId); }
      catch { return { error: "Confirm current electricity prices, source and dates before calculating.", fieldErrors: { tariffReviewed: "Review the electricity price source and dates." } }; }
    }

  } catch (error) {
    logger.error("scenario save: preview failed", {
      reason: error instanceof Error ? error.message : "unknown",
    });
    const message = error instanceof Error && /^(The selected|Select the exact|Equipment compatibility|Enable equipment|Enter both|Installed equipment|Workspace equipment|No compatible|The requested)/.test(error.message) ? error.message : "Review the energy inputs before calculating. Your changes remain in this form.";
    return { error: message };
  }

  async function reuseSavedCalculation(): Promise<ActionState | null> {
    if (!calculate) return null;
    const rows = await db().select({ id: scenarios.id, name: scenarios.name, assumptionSetId: scenarios.activeAssumptionSetId }).from(scenarios)
      .innerJoin(sites, eq(sites.id, scenarios.siteId)).where(and(eq(sites.organizationId, ctx.organizationId), eq(scenarios.siteId, payload.siteId), isNull(scenarios.deletedAt), payload.scenarioId ? eq(scenarios.id, payload.scenarioId) : eq(scenarios.name, payload.name))).limit(1);
    const saved = rows[0];
    if (!saved?.assumptionSetId) return null;
    const sets = await db().select({ data: assumptionSets.data }).from(assumptionSets).where(eq(assumptionSets.id, saved.assumptionSetId)).limit(1);
    const savedInputs = (sets[0]?.data as { previewInputs?: PreviewInputs } | undefined)?.previewInputs;
    if (!savedInputs || assumptionFingerprint(savedInputs) !== assumptionFingerprint(inputs!)) return null;
    const database = db();
    try { await database.batch([
      database.update(scenarios).set({ name: payload.name }).where(eq(scenarios.id, saved.id)),
      database.insert(auditEvents).values({ organizationId: ctx.organizationId, authUserId: ctx.authUserId, action: "scenario.calculate.reused", subjectType: "scenario", subjectId: saved.id }),
      ...(payload.draftKey ? [database.execute(finishDraftQuery(ctx.organizationId, ctx.authUserId, payload.draftKey))] : []),
    ]); } catch (error) {
      if (calculationDatabaseCode(error) === "23505") return { error: "Choose a different assessment name.", fieldErrors: { name: "This project already has an assessment with that name." } };
      return { error: "Your saved calculation could not be accessed. Reload and try again." };
    }
    const request = new FormData();
    for (const key of ["tariffReviewed", "tariffSourceUrl", "tariffSourceDescription", "tariffReviewedAt", "tariffEffectiveFrom", "tariffEffectiveTo"]) request.set(key, String(formData.get(key) ?? ""));
    request.set("scenarioId", saved.id);
    request.set("expectedAssumptionSetId", saved.assumptionSetId);
    return requestAuthoritativeRunAction({}, request);
  }
  const reused = await reuseSavedCalculation();
  if (reused) return reused;
  try {
    result = {
      ...runPreview(inputs),
      outlook: persistMultiDayOutlook(runMultiDay(payload.draft, catalog, 60)),
    };
  } catch { return { error: "These energy inputs could not be calculated. Review them and try again." }; }
  const scenarioId = payload.scenarioId ?? crypto.randomUUID();
  const assumptionSetId = crypto.randomUUID();
  const runId = crypto.randomUUID();
  const version = payload.scenarioId
    ? await nextAssumptionVersion(scenarioId)
    : 1;
  const now = new Date();
  const calculationId = calculate ? crypto.randomUUID() : null;

  try {
    const database = db();
    const assumptionInsert = database.insert(assumptionSets).values({
      id: assumptionSetId,
      scenarioId,
      version,
      schemaVersion: SCHEMA_VERSION,
      data: { draft: payload.draft, previewInputs: inputs },
      regionalDataVersions: inputs.regionalDataVersions,
      createdBy: ctx.authUserId,
    });
    const runInsert = database.insert(calculationRuns).values({
      id: runId,
      scenarioId,
      assumptionSetId,
      engineName: ENGINE_NAME,
      engineVersion: ENGINE_VERSION,
      schemaVersion: SCHEMA_VERSION,
      authority: "preview",
      status: "succeeded",
      inputs,
      outputs: result,
      warnings: result.warnings,
      requestedBy: ctx.authUserId,
      startedAt: now,
      completedAt: now,
    });
    const auditInsert = database.insert(auditEvents).values({
      organizationId: ctx.organizationId,
      authUserId: ctx.authUserId,
      action: payload.scenarioId ? "scenario.update" : "scenario.create",
      subjectType: "scenario",
      subjectId: scenarioId,
      metadata: { assumptionVersion: version },
    });

    const calculationWrites = calculationId ? [
      reserveUsage(ctx.organizationId, calculationId, "authoritative-run", 1, PLANS[ctx.plan].calculationsPerDay),
      reserveUsage(ctx.organizationId, crypto.randomUUID(), "plan-run", 1, PLANS[ctx.plan].calculationsPerMonth, monthWindow()),
      outboxInsert("authoritative-run", calculationId, ctx.organizationId),
      database.insert(calculationRuns).values({ id: calculationId, scenarioId, assumptionSetId, engineName: SERVER_ENGINE_NAME, engineVersion: ENGINE_VERSION,
        schemaVersion: SCHEMA_VERSION, authority: "authoritative", status: "queued", inputs, requestedBy: ctx.authUserId,
        idempotencyKey: runIdempotencyKey(scenarioId, assumptionSetId, evidenceIdentity(formData)) }),
      database.insert(calculationRunEvents).values({ runId: calculationId, sequence: 1, eventType: "queued" }),
      database.insert(auditEvents).values({ organizationId: ctx.organizationId, authUserId: ctx.authUserId, action: "run.request-authoritative", subjectType: "calculation_run", subjectId: calculationId }),
    ] : [];
    const draftFinished = payload.draftKey ? [database.execute(finishDraftQuery(ctx.organizationId,ctx.authUserId,payload.draftKey))] : [];
    if (payload.scenarioId) {
      await database.batch([
        assumptionInsert,
        database
          .update(scenarios)
          .set({
            name: payload.name,
            activeAssumptionSetId: assumptionSetId,
            updatedAt: now,
          })
          .where(eq(scenarios.id, scenarioId)),
        runInsert,
        auditInsert,
        ...calculationWrites,
        ...draftFinished,
      ]);
    } else {
      await database.batch([
        database.insert(scenarios).values({
          id: scenarioId,
          siteId: payload.siteId,
          name: payload.name,
          status: "active",
          activeAssumptionSetId: assumptionSetId,
        }),
        assumptionInsert,
        runInsert,
        auditInsert,
        ...calculationWrites,
        ...draftFinished,
      ]);
    }
  } catch (error) {
    const uniqueConflict = calculationDatabaseCode(error) === "23505";
    if (calculate && (uniqueConflict || quotaFailure(error))) {
      const reusedAfterConflict = await reuseSavedCalculation();
      if (reusedAfterConflict) return reusedAfterConflict;
    }
    if (quotaFailure(error)) return { error: "Today's or this month's fair-use calculation limit has been reached. Check Usage for your remaining allowance." };
    if (uniqueConflict && payload.scenarioId) return { error: "Another change was saved while calculating. Reload the latest assessment and try again." };
    if (uniqueConflict) return { error: "An assessment with this name already exists. Open it before changing its inputs.", fieldErrors: { name: "Choose a different name or open the existing assessment." } };
    const cause = (error as Error)?.cause as { constraint?: string } | undefined;
    if (cause?.constraint === "scenarios_site_name_unique") {
      return { error: "Choose a different assessment name.", fieldErrors: {name: "This project already has an assessment with that name."} };
    }
    logger.error("scenario save failed", {
      reason: error instanceof Error ? error.message : "unknown",
    });
    return { error: "We couldn't save the scenario. Please try again." };
  }

  emitTelemetry({
    event: "plan.save.completed",
    organizationId: ctx.organizationId,
    scenarioId,
    isNew: !payload.scenarioId,
    assumptionVersion: version,
  });
  revalidatePath("/workspace");
  revalidatePath("/workspace/projects");
  if (calculationId) { dispatchCalculation(calculationId); redirect(`/workspace/projects/${scenarioId}?run=${calculationId}&calculating=1`); }
  // A design saved from the Studio can continue straight into the full
  // assessment, which opens with everything it already holds.
  redirect(formData.get("continueTo") === "assessment" ? `/workspace/projects/${scenarioId}/assessment` : `/workspace/projects/${scenarioId}`);
}

export async function duplicateScenarioAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await authorize("scenario.duplicate");
  if ("error" in ctx) return ctx;

  const scenarioId = String(formData.get("scenarioId") ?? "");
  const source = await scenarioInOrg(scenarioId, ctx.organizationId);
  if (!source) return { error: "That scenario was not found." };

  const latest = await db()
    .select({ data: assumptionSets.data })
    .from(assumptionSets)
    .where(eq(assumptionSets.scenarioId, scenarioId))
    .orderBy(assumptionSets.version)
    .then((rows) => rows[rows.length - 1]);
  if (!latest) return { error: "That scenario has no saved assumptions." };

  const draft = (latest.data as { draft?: PlanDraft }).draft;
  if (!draft) return { error: "That scenario cannot be duplicated." };

  const catalog = await loadSizingCatalog(ctx.organizationId, draft.countryCode);
  const inputs = draftToPreviewInputs(draft, { catalog });
  const result = {
    ...runPreview(inputs),
    outlook: persistMultiDayOutlook(runMultiDay(draft, catalog, 60)),
  };
  const newScenarioId = crypto.randomUUID();
  const assumptionSetId = crypto.randomUUID();
  const now = new Date();
  const copyName = `${source.name} (copy ${now.toISOString().slice(11, 19)})`;

  const database = db();
  await database.batch([
    database.insert(scenarios).values({
      id: newScenarioId,
      siteId: source.siteId,
      name: copyName,
      status: "draft",
      activeAssumptionSetId: assumptionSetId,
    }),
    database.insert(assumptionSets).values({
      id: assumptionSetId,
      scenarioId: newScenarioId,
      version: 1,
      schemaVersion: SCHEMA_VERSION,
      data: { draft, previewInputs: inputs },
      regionalDataVersions: inputs.regionalDataVersions,
      createdBy: ctx.authUserId,
    }),
    database.insert(calculationRuns).values({
      scenarioId: newScenarioId,
      assumptionSetId,
      engineName: ENGINE_NAME,
      engineVersion: ENGINE_VERSION,
      schemaVersion: SCHEMA_VERSION,
      authority: "preview",
      status: "succeeded",
      inputs,
      outputs: result,
      warnings: result.warnings,
      requestedBy: ctx.authUserId,
      startedAt: now,
      completedAt: now,
    }),
    database.insert(auditEvents).values({
      organizationId: ctx.organizationId,
      authUserId: ctx.authUserId,
      action: "scenario.duplicate",
      subjectType: "scenario",
      subjectId: newScenarioId,
      metadata: { sourceScenarioId: scenarioId },
    }),
  ]);

  revalidatePath("/workspace/projects");
  redirect(`/workspace/projects/${newScenarioId}`);
}

export async function generateThreeOptionsAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await authorize("scenario.create");
  if ("error" in ctx) return ctx;

  const scenarioId = String(formData.get("scenarioId") ?? "");
  const source = await scenarioInOrg(scenarioId, ctx.organizationId);
  if (!source) return { error: "That scenario was not found." };

  const latest = await db()
    .select({ data: assumptionSets.data })
    .from(assumptionSets)
    .where(eq(assumptionSets.scenarioId, scenarioId))
    .orderBy(assumptionSets.version)
    .then((rows) => rows[rows.length - 1]);
  if (!latest) return { error: "That scenario has no saved assumptions." };

  const draft = (latest.data as { draft?: PlanDraft }).draft;
  if (!draft) return { error: "That scenario cannot be expanded into 3 options." };

  const catalog = await loadSizingCatalog(ctx.organizationId, draft.countryCode);
  const now = new Date();
  const suffix = now.toISOString().slice(11, 19);
  const variants = buildThreeScenarioDrafts(draft, source.name, suffix);
  const database = db();

  const generatedIds: string[] = [];
  const scenarioRows: Array<{
    id: string;
    siteId: string;
    name: string;
    status: "draft" | "active" | "archived";
    activeAssumptionSetId: string;
  }> = [];
  const assumptionRows: Array<{
    id: string;
    scenarioId: string;
    version: number;
    schemaVersion: string;
    data: { draft: PlanDraft; previewInputs: PreviewInputs };
    regionalDataVersions: Record<string, string>;
    createdBy: string;
  }> = [];
  const runRows: Array<{
    scenarioId: string;
    assumptionSetId: string;
    engineName: string;
    engineVersion: string;
    schemaVersion: "1.0.0" | "1.1.0" | "1.2.0" | "1.3.0" | "1.4.0" | "1.5.0";
    authority: "preview" | "authoritative" | "illustrative";
    status: "queued" | "running" | "succeeded" | "failed" | "cancelled";
    inputs: PreviewInputs;
    outputs: ReturnType<typeof runPreview> & { outlook?: ReturnType<typeof persistMultiDayOutlook> };
    warnings: ReturnType<typeof runPreview>["warnings"];
    requestedBy: string;
    startedAt: Date;
    completedAt: Date;
  }> = [];

  for (const variant of variants) {
    const inputs = draftToPreviewInputs(variant.draft, { catalog });
    const result = {
      ...runPreview(inputs),
      outlook: persistMultiDayOutlook(runMultiDay(variant.draft, catalog, 60)),
    };
    const newScenarioId = crypto.randomUUID();
    const assumptionSetId = crypto.randomUUID();
    generatedIds.push(newScenarioId);
    scenarioRows.push({
      id: newScenarioId,
      siteId: source.siteId,
      name: variant.name,
      status: "draft",
      activeAssumptionSetId: assumptionSetId,
    });
    assumptionRows.push({
      id: assumptionSetId,
      scenarioId: newScenarioId,
      version: 1,
      schemaVersion: SCHEMA_VERSION,
      data: { draft: variant.draft, previewInputs: inputs },
      regionalDataVersions: inputs.regionalDataVersions,
      createdBy: ctx.authUserId,
    });
    runRows.push({
      scenarioId: newScenarioId,
      assumptionSetId,
      engineName: ENGINE_NAME,
      engineVersion: ENGINE_VERSION,
      schemaVersion: SCHEMA_VERSION,
      authority: "preview",
      status: "succeeded",
      inputs,
      outputs: result,
      warnings: result.warnings,
      requestedBy: ctx.authUserId,
      startedAt: now,
      completedAt: now,
    });
  }

  await database.batch([
    database.insert(scenarios).values(scenarioRows),
    database.insert(assumptionSets).values(assumptionRows),
    database.insert(calculationRuns).values(runRows),
    database.insert(auditEvents).values({
      organizationId: ctx.organizationId,
      authUserId: ctx.authUserId,
      action: "scenario.batch_compare_created",
      subjectType: "scenario",
      subjectId: scenarioId,
      metadata: { generatedIds },
    }),
  ]);

  revalidatePath("/workspace/projects");
  redirect(`/workspace/projects/compare?ids=${generatedIds.join(",")}`);
}

export async function deleteScenarioAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await authorize("scenario.delete");
  if ("error" in ctx) return ctx;

  const scenarioId = String(formData.get("scenarioId") ?? "");
  const target = await scenarioInOrg(scenarioId, ctx.organizationId);
  if (!target) return { error: "That scenario was not found." };

  const database = db();
  await database.batch([
    database
      .update(scenarios)
      .set({ deletedAt: new Date() })
      .where(eq(scenarios.id, scenarioId)),
    database.insert(auditEvents).values({
      organizationId: ctx.organizationId,
      authUserId: ctx.authUserId,
      action: "scenario.delete",
      subjectType: "scenario",
      subjectId: scenarioId,
    }),
  ]);

  revalidatePath("/workspace/projects");
  // Deleters may choose where to land (e.g. stay on the portfolio page). Only
  // same-origin paths are accepted; anything else falls back to projects.
  const redirectTo = String(formData.get("redirectTo") ?? "");
  if (redirectTo.startsWith("/") && !redirectTo.startsWith("//")) {
    redirect(redirectTo);
  }
  redirect("/workspace/projects");
}
