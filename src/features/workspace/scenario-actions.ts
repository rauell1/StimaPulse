"use server";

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
  auditEvents,
} from "@/db/schema";
import { resolveActor } from "@/lib/authz/membership";
import { can, type Action } from "@/lib/authz/policy";
import { logger } from "@/lib/observability/logger";
import { emitTelemetry } from "@/lib/observability/telemetry";
import { runPreview, ENGINE_NAME, ENGINE_VERSION } from "@/domain/engine";
import { SCHEMA_VERSION } from "@/domain/schema";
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
}

async function authorize(
  action: Action,
): Promise<AuthorizedScenarioContext | { error: string }> {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");
  const context = await getWorkspaceContext();
  const organizationId = context?.organization?.id;
  if (!organizationId) return { error: "Create an organization first." };
  const actor = await resolveActor(session.user.id, organizationId);
  if (!actor || !can(actor, action, { organizationId })) {
    return { error: "You don't have permission for this action." };
  }
  return { authUserId: session.user.id, organizationId };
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

export async function saveScenarioAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await authorize("scenario.create");
  if ("error" in ctx) return ctx;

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
  let inputs;
  let result;
  try {
    const catalog = await loadSizingCatalog(ctx.organizationId, payload.draft.countryCode);
    inputs = draftToPreviewInputs(payload.draft, { catalog });
    result = {
      ...runPreview(inputs),
      outlook: persistMultiDayOutlook(runMultiDay(payload.draft, catalog, 60)),
    };
  } catch (error) {
    logger.error("scenario save: preview failed", {
      reason: error instanceof Error ? error.message : "unknown",
    });
    return { error: "These inputs cannot be simulated. Adjust and try again." };
  }

  const scenarioId = payload.scenarioId ?? crypto.randomUUID();
  const assumptionSetId = crypto.randomUUID();
  const runId = crypto.randomUUID();
  const version = payload.scenarioId
    ? await nextAssumptionVersion(scenarioId)
    : 1;
  const now = new Date();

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
        ...draftFinished,
      ]);
    }
  } catch (error) {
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
  redirect(`/workspace/projects/${scenarioId}`);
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
  revalidatePath("/workspace/portfolio");
  // Deleters may choose where to land (e.g. stay on the portfolio page). Only
  // same-origin paths are accepted; anything else falls back to projects.
  const redirectTo = String(formData.get("redirectTo") ?? "");
  if (redirectTo.startsWith("/") && !redirectTo.startsWith("//")) {
    redirect(redirectTo);
  }
  redirect("/workspace/projects");
}
