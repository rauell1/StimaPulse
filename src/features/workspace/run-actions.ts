"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import {
  scenarios,
  sites,
  assumptionSets,
  calculationRuns,
  calculationRunEvents,
  auditEvents,
} from "@/db/schema";
import { resolveActor } from "@/lib/authz/membership";
import { can, type Action } from "@/lib/authz/policy";
import { logger } from "@/lib/observability/logger";
import { checkAuthoritativeRunQuota } from "@/lib/security/quotas";
import {
  runAuthoritativeServer,
  SERVER_ENGINE_NAME,
  ENGINE_VERSION,
} from "@/domain/engine";
import { SCHEMA_VERSION, type PreviewInputs } from "@/domain/schema";
import { fetchSolarResource } from "@/lib/solar/nasa-power";
import { getWorkspaceContext } from "./queries";
import type { ActionState } from "./schemas";

/**
 * Authoritative run lifecycle (ADR-0002): a queued job record is written
 * first, every transition lands in calculation_run_events, and execution
 * happens in-invocation with the versioned server TS engine. Identical
 * requests are deduplicated by an idempotency key over (scenario,
 * assumption set, engine, versions) - identical inputs yield the same run.
 */

function runIdempotencyKey(scenarioId: string, assumptionSetId: string): string {
  return createHash("sha256")
    .update(
      [scenarioId, assumptionSetId, SERVER_ENGINE_NAME, ENGINE_VERSION, SCHEMA_VERSION].join("|"),
    )
    .digest("hex");
}

async function authorize(action: Action) {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");
  const context = await getWorkspaceContext();
  const organizationId = context?.organization?.id;
  if (!organizationId) return { error: "Create an organization first." } as const;
  const actor = await resolveActor(session.user.id, organizationId);
  if (!actor || !can(actor, action, { organizationId })) {
    return { error: "You don't have permission for this action." } as const;
  }
  return { authUserId: session.user.id, organizationId } as const;
}

async function scenarioWithAssumptions(scenarioId: string, organizationId: string) {
  const rows = await db()
    .select({
      id: scenarios.id,
      assumptionSetId: scenarios.activeAssumptionSetId,
    })
    .from(scenarios)
    .innerJoin(sites, eq(scenarios.siteId, sites.id))
    .where(
      and(eq(scenarios.id, scenarioId), eq(sites.organizationId, organizationId)),
    )
    .limit(1);
  return rows[0] ?? null;
}

export async function requestAuthoritativeRunAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await authorize("run.request-authoritative");
  if ("error" in ctx) return ctx;

  const scenarioId = String(formData.get("scenarioId") ?? "");
  const scenario = await scenarioWithAssumptions(scenarioId, ctx.organizationId);
  if (!scenario) return { error: "That scenario was not found." };
  if (!scenario.assumptionSetId) {
    return { error: "Save the scenario's assumptions before running." };
  }

  // Idempotency: an identical succeeded run already answers this request.
  const key = runIdempotencyKey(scenarioId, scenario.assumptionSetId);
  const existing = await db()
    .select({ id: calculationRuns.id, status: calculationRuns.status })
    .from(calculationRuns)
    .where(eq(calculationRuns.idempotencyKey, key))
    .limit(1);
  if (existing[0]?.status === "succeeded") {
    redirect(`/workspace/projects/${scenarioId}?run=${existing[0].id}`);
  }
  if (existing[0] && ["queued", "running"].includes(existing[0].status)) {
    return { error: "An identical run is already in progress." };
  }

  const quota = await checkAuthoritativeRunQuota(ctx.organizationId);
  if (!quota.allowed) {
    return {
      error: `Daily authoritative-run quota reached (${quota.used}/${quota.limit}). Try again tomorrow.`,
    };
  }

  const setRows = await db()
    .select({ data: assumptionSets.data })
    .from(assumptionSets)
    .where(eq(assumptionSets.id, scenario.assumptionSetId))
    .limit(1);
  const inputs = (setRows[0]?.data as { previewInputs?: PreviewInputs })
    ?.previewInputs;
  if (!inputs) return { error: "This scenario has no stored inputs." };

  const runId = crypto.randomUUID();
  const database = db();

  // 1. Record the queued job before any work happens.
  await database.batch([
    database.insert(calculationRuns).values({
      id: runId,
      scenarioId,
      assumptionSetId: scenario.assumptionSetId,
      engineName: SERVER_ENGINE_NAME,
      engineVersion: ENGINE_VERSION,
      schemaVersion: SCHEMA_VERSION,
      authority: "authoritative",
      status: "queued",
      inputs,
      idempotencyKey: key,
      requestedBy: ctx.authUserId,
    }),
    database.insert(calculationRunEvents).values({
      runId,
      sequence: 1,
      eventType: "queued",
    }),
    database.insert(auditEvents).values({
      organizationId: ctx.organizationId,
      authUserId: ctx.authUserId,
      action: "run.request-authoritative",
      subjectType: "calculation_run",
      subjectId: runId,
    }),
  ]);

  // 2. Execute in-invocation (ADR-0002; ms-scale for the TS engine).
  const startedAt = new Date();
  await database.batch([
    database
      .update(calculationRuns)
      .set({ status: "running", startedAt })
      .where(eq(calculationRuns.id, runId)),
    database
      .insert(calculationRunEvents)
      .values({ runId, sequence: 2, eventType: "running" }),
  ]);

  try {
    const result = runAuthoritativeServer(inputs);
    await database.batch([
      database
        .update(calculationRuns)
        .set({
          status: "succeeded",
          outputs: result,
          warnings: result.warnings,
          completedAt: new Date(),
        })
        .where(eq(calculationRuns.id, runId)),
      database.insert(calculationRunEvents).values({
        runId,
        sequence: 3,
        eventType: "succeeded",
      }),
    ]);
  } catch (error) {
    logger.error("authoritative run failed", {
      runId,
      reason: error instanceof Error ? error.message : "unknown",
    });
    await database.batch([
      database
        .update(calculationRuns)
        .set({
          status: "failed",
          failureCode: "engine-error",
          failureMessage: "The calculation could not be completed with these inputs.",
          completedAt: new Date(),
        })
        .where(eq(calculationRuns.id, runId)),
      database.insert(calculationRunEvents).values({
        runId,
        sequence: 3,
        eventType: "failed",
      }),
    ]);
    return { error: "The run failed - see the run history for details." };
  }

  revalidatePath(`/workspace/projects/${scenarioId}`);
  redirect(`/workspace/projects/${scenarioId}?run=${runId}`);
}

export async function cancelRunAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await authorize("run.cancel");
  if ("error" in ctx) return ctx;

  const runId = String(formData.get("runId") ?? "");
  // Org-scope the run through its scenario→site chain.
  const rows = await db()
    .select({ id: calculationRuns.id, scenarioId: calculationRuns.scenarioId, status: calculationRuns.status })
    .from(calculationRuns)
    .innerJoin(scenarios, eq(calculationRuns.scenarioId, scenarios.id))
    .innerJoin(sites, eq(scenarios.siteId, sites.id))
    .where(and(eq(calculationRuns.id, runId), eq(sites.organizationId, ctx.organizationId)))
    .limit(1);
  const run = rows[0];
  if (!run) return { error: "That run was not found." };
  if (!["queued", "running"].includes(run.status)) {
    return { error: "Only stuck queued or running runs can be cancelled." };
  }

  const database = db();
  await database.batch([
    database
      .update(calculationRuns)
      .set({ status: "cancelled", completedAt: new Date() })
      .where(
        and(
          eq(calculationRuns.id, runId),
          inArray(calculationRuns.status, ["queued", "running"]),
        ),
      ),
    database.insert(calculationRunEvents).values({
      runId,
      sequence: 99,
      eventType: "cancelled",
    }),
    database.insert(auditEvents).values({
      organizationId: ctx.organizationId,
      authUserId: ctx.authUserId,
      action: "run.cancel",
      subjectType: "calculation_run",
      subjectId: runId,
    }),
  ]);

  revalidatePath(`/workspace/projects/${run.scenarioId}`);
  return {};
}

export async function deleteRunAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await authorize("run.delete");
  if ("error" in ctx) return ctx;

  const runId = String(formData.get("runId") ?? "");
  if (!runId) return { error: "Missing run ID." };

  // Org-scope the run through its scenario→site chain.
  const rows = await db()
    .select({
      id: calculationRuns.id,
      scenarioId: calculationRuns.scenarioId,
    })
    .from(calculationRuns)
    .innerJoin(scenarios, eq(calculationRuns.scenarioId, scenarios.id))
    .innerJoin(sites, eq(scenarios.siteId, sites.id))
    .where(
      and(
        eq(calculationRuns.id, runId),
        eq(sites.organizationId, ctx.organizationId),
      ),
    )
    .limit(1);

  const run = rows[0];
  if (!run) return { error: "That calculation run was not found." };

  const database = db();
  await database.batch([
    database
      .delete(calculationRunEvents)
      .where(eq(calculationRunEvents.runId, runId)),
    database
      .delete(calculationRuns)
      .where(eq(calculationRuns.id, runId)),
    database.insert(auditEvents).values({
      organizationId: ctx.organizationId,
      authUserId: ctx.authUserId,
      action: "run.delete",
      subjectType: "calculation_run",
      subjectId: runId,
    }),
  ]);

  revalidatePath(`/workspace/projects/${run.scenarioId}`);
  return {};
}

export interface SolarLookupState {
  error?: string;
  peakSunHours?: number;
  source?: string;
}

/** NASA POWER lookup for the Plan site step; degrades visibly on failure. */
export async function lookupSolarResourceAction(
  _previous: SolarLookupState,
  formData: FormData,
): Promise<SolarLookupState> {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");

  const latitude = Number(formData.get("latitude"));
  const longitude = Number(formData.get("longitude"));
  const result = await fetchSolarResource(latitude, longitude);
  if (!result.ok) {
    return {
      error:
        result.reason === "out-of-range"
          ? "Enter a valid latitude (−90…90) and longitude (−180…180)."
          : "NASA POWER is unreachable right now - keep your manual value; nothing was changed.",
    };
  }
  return {
    peakSunHours: Math.round(result.peakSunHours * 100) / 100,
    source: result.source,
  };
}
