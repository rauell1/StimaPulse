"use server";

import { reviewedInputs } from "@/domain/decision-evidence";
import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, like, desc } from "drizzle-orm";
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
import { outboxInsert } from "@/lib/jobs/outbox";
import { dispatchOutbox } from "@/lib/jobs/outbox";
import { serverEnv } from "@/lib/config/env";
import { effectivePlan, PLANS, monthWindow } from "@/lib/billing/plans";
import { reserveUsage, quotaFailure } from "@/lib/security/reservations";
import {
  SERVER_ENGINE_NAME,
  ENGINE_VERSION,
} from "@/domain/engine";
import { SCHEMA_VERSION, type PreviewInputs } from "@/domain/schema";
import {
  fetchSolarResource,
  type SolarResourceLookup,
} from "@/lib/solar/nasa-power";
import {
  fetchGoogleBuildingInsights,
  solarProviderCapabilities,
} from "@/lib/solar/google-solar";
import { getWorkspaceContext } from "./queries";
import { processAuthoritativeRun } from "./run-worker";
import { scheduleAuthoritativeRunRecovery } from "./run-kickoff";
import { expireStalledRuns, terminateRun } from "@/lib/jobs/run-recovery";

import { emitTelemetry } from "@/lib/observability/telemetry";
import type { ActionState } from "./schemas";

/**
 * Authoritative run lifecycle (ADR-0002): a queued job record is written
 * first, every transition lands in calculation_run_events, and execution
 * is dispatched to a signed QStash worker in production. Local development
 * and tests can execute inline without external credentials. Identical
 * requests are deduplicated by an idempotency key over (scenario,
 * assumption set, engine, versions) - identical inputs yield the same run.
 */

function runIdempotencyKey(scenarioId: string, assumptionSetId: string, evidence: string): string {
  return createHash("sha256")
    .update(
      [scenarioId, assumptionSetId, SERVER_ENGINE_NAME, ENGINE_VERSION, SCHEMA_VERSION, evidence].join("|"),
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
  return { authUserId: session.user.id, organizationId, plan: effectivePlan(actor) } as const;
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
  const baseKey = runIdempotencyKey(scenarioId, scenario.assumptionSetId, JSON.stringify([formData.get("tariffSourceUrl"),formData.get("tariffReviewedAt"),formData.get("tariffEffectiveFrom"),formData.get("tariffEffectiveTo")]));
  await expireStalledRuns(ctx.organizationId, scenarioId);
  const existing = await db()
    .select({ id: calculationRuns.id, status: calculationRuns.status, idempotencyKey: calculationRuns.idempotencyKey })
    .from(calculationRuns)
    .where(like(calculationRuns.idempotencyKey, `${baseKey}%`))
    .orderBy(desc(calculationRuns.createdAt))
    .limit(1);
    
  if (existing[0]?.status === "succeeded") {
    redirect(`/workspace/projects/${scenarioId}?run=${existing[0].id}`);
  }
  if (existing[0] && ["queued", "running"].includes(existing[0].status)) {
    return { error: "An identical run is already in progress." };
  }

  const attemptMatch = existing[0]?.idempotencyKey?.match(/-(\d+)$/);
  const attempt = attemptMatch ? parseInt(attemptMatch[1], 10) + 1 : (existing.length > 0 ? 1 : 0);
  const key = attempt === 0 ? baseKey : `${baseKey}-${attempt}`;

  const setRows = await db()
    .select({ data: assumptionSets.data })
    .from(assumptionSets)
    .where(eq(assumptionSets.id, scenario.assumptionSetId))
    .limit(1);
  let inputs = (setRows[0]?.data as { previewInputs?: PreviewInputs })
    ?.previewInputs;
  if (!inputs) return { error: "This scenario has no stored inputs." };
  try { inputs=reviewedInputs(inputs,formData,ctx.authUserId); } catch { return {error:"Provide current, reviewed tariff evidence with matching currency."}; }

  const runId = crypto.randomUUID();
  const database = db();

  // 1. Record the queued job before any work happens.
  try {
    await database.batch([
      reserveUsage(ctx.organizationId, runId, "authoritative-run", 1, PLANS[ctx.plan].calculationsPerDay),
      reserveUsage(ctx.organizationId, crypto.randomUUID(), "plan-run", 1, PLANS[ctx.plan].calculationsPerMonth, monthWindow()),
      outboxInsert("authoritative-run", runId, ctx.organizationId),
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
  } catch (error: unknown) {
    if (quotaFailure(error)) return { error: "Your calculation allowance has been reached. Check Plan and usage for your remaining allowance or request an upgrade." };
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "23505" &&
      "message" in error &&
      typeof error.message === "string" &&
      error.message.includes("idempotency")
    ) {
      return { error: "An identical run is already in progress." };
    }
    throw error;
  }

  const dispatch = { mode: serverEnv().BACKGROUND_JOBS_MODE };
  if (dispatch.mode === "qstash") {
    // Register before publication: failed callbacks must not leave a new run
    // waiting for a separately configured reconciliation cron.
    scheduleAuthoritativeRunRecovery(runId, async () => {
      try {
        const result = await dispatchOutbox();
        if (result.failed) emitTelemetry({ event: "jobs.dispatch_failed", failed: result.failed });
      } catch {
        emitTelemetry({ event: "jobs.dispatch_failed" });
      }
    });
  }

  emitTelemetry({
    event: "run.authoritative.requested",
    organizationId: ctx.organizationId,
    runId,
    scenarioId,
    mode: dispatch.mode,
  });

  if (dispatch.mode === "inline") {
    try {
      await processAuthoritativeRun(runId);
    } catch {
      await terminateRun(ctx.organizationId, runId, "failed");
      revalidatePath(`/workspace/projects/${scenarioId}`);
      return { error: "The run failed - see the run history for details." };
    }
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

  await terminateRun(ctx.organizationId, runId, "cancelled", ctx.authUserId);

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
  datasetVersion?: string;
  monthlyPeakSunHours?: number[];
  monthlyAmbientTempC?: number[];
  provider?: "nasa" | "google";
  googleAvailable?: boolean;
  eeaRestricted?: boolean;
  /** Rooftop layout from Google buildingInsights, when provided. */
  panelCount?: number;
  roofAreaM2?: number;
  annualProductionKwh?: number;
  /** Informational note about provider fallback or data composition. */
  note?: string;
}

const round2 = (value: number) => Math.round(value * 100) / 100;
const round1 = (value: number) => Math.round(value * 10) / 10;

function nasaState(result: SolarResourceLookup): Pick<
  SolarLookupState,
  "peakSunHours" | "source" | "datasetVersion" | "monthlyPeakSunHours" | "monthlyAmbientTempC"
> {
  return {
    peakSunHours: round2(result.peakSunHours),
    source: result.source,
    datasetVersion: result.datasetVersion,
    monthlyPeakSunHours: result.monthlyPeakSunHours.map(round1),
    monthlyAmbientTempC: result.monthlyAmbientTempC.map(round1),
  };
}

/**
 * Solar resource lookup for the Plan site step.
 *
 * Provider selection: NASA POWER by default; the Google Solar API
 * (buildingInsights) when configured and requested, with NASA as the
 * always-on fallback. Returns the full measured seasonal profile (monthly
 * insolation and temperature) plus the annual figure, so the caller can
 * apply a real site-specific profile instead of a flat average. All
 * failures degrade visibly - never a silently invented number.
 */
export async function lookupSolarResourceAction(
  _previous: SolarLookupState,
  formData: FormData,
): Promise<SolarLookupState> {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");

  const latitudeText = String(formData.get("latitude") ?? "").trim();
  const longitudeText = String(formData.get("longitude") ?? "").trim();
  const latitude = latitudeText ? Number(latitudeText) : Number.NaN;
  const longitude = longitudeText ? Number(longitudeText) : Number.NaN;
  const requestedProvider = String(formData.get("provider") ?? "nasa");
  const capabilities = solarProviderCapabilities();
  const google = requestedProvider === "google" && capabilities.googleAvailable;
  const baseState = {
    googleAvailable: capabilities.googleAvailable,
    eeaRestricted: capabilities.eeaRestricted,
  };

  const outOfRangeError = {
    ...baseState,
    error: "Enter a valid latitude (−90…90) and longitude (−180…180).",
  };
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180
  ) {
    return outOfRangeError;
  }

  if (google) {
    const googleResult = await fetchGoogleBuildingInsights(latitude, longitude);
    if (googleResult.ok) {
      // Google has no temperature; fill it from NASA when reachable, else
      // leave it to the caller to keep the plan's current values.
      const nasa = await fetchSolarResource(latitude, longitude);
      return {
        ...baseState,
        provider: "google",
        peakSunHours: round2(googleResult.peakSunHours),
        source: googleResult.source,
        datasetVersion: googleResult.datasetVersion,
        monthlyPeakSunHours: googleResult.monthlyPeakSunHours.map(round1),
        monthlyAmbientTempC: nasa.ok
          ? nasa.monthlyAmbientTempC.map(round1)
          : undefined,
        panelCount: googleResult.panelCount,
        roofAreaM2: googleResult.roofAreaM2,
        annualProductionKwh: googleResult.annualProductionKwh,
        note: nasa.ok
          ? `Rooftop layout from Google Solar API; ambient temperature from ${nasa.source}.`
          : "Rooftop layout from Google Solar API; ambient temperature kept from the plan (NASA POWER unreachable).",
      };
    }
    // Google failed for this location: fall back to NASA with a visible note.
    const nasa = await fetchSolarResource(latitude, longitude);
    if (nasa.ok) {
      return {
        ...baseState,
        provider: "nasa",
        ...nasaState(nasa),
        note:
          googleResult.reason === "no-building"
            ? "No building found near this location in the Solar API - fell back to NASA POWER."
            : "Google Solar API unavailable right now - fell back to NASA POWER.",
      };
    }
    emitTelemetry({ event: "service.external.unavailable", service: "solar-data", reason: nasa.reason });
    return {
      ...baseState,
      provider: "nasa",
      error:
        nasa.reason === "out-of-range"
          ? outOfRangeError.error
          : "Neither the Google Solar API nor NASA POWER is reachable - keep your manual value; nothing was changed.",
    };
  }

  const result = await fetchSolarResource(latitude, longitude);
  if (!result.ok) {
    if (result.reason !== "out-of-range") {
      emitTelemetry({ event: "service.external.unavailable", service: "nasa-power", reason: result.reason });
    }
    return {
      ...baseState,
      error:
        result.reason === "out-of-range"
          ? outOfRangeError.error
          : "NASA POWER is unreachable right now - keep your manual value; nothing was changed.",
    };
  }
  return {
    ...baseState,
    provider: "nasa",
    ...nasaState(result),
  };
}
