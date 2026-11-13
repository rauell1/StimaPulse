import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { auditEvents, calculationRuns, scenarios, sites } from "@/db/schema";
import {
  evaluateTelemetryDrift,
  normalizeVendorTelemetry,
  telemetryIngestRequestSchema,
} from "@/domain/telemetry-ingest";
import type { PreviewInputs, PreviewResult } from "@/domain/schema";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { apiError } from "@/lib/api/responses";
import { auth } from "@/lib/auth";
import { resolveActor } from "@/lib/authz/membership";
import { can } from "@/lib/authz/policy";
import {
  apiRateLimiter,
  getClientIp,
  rateLimitKey,
  rateLimitUnavailableResponse,
  tooManyRequestsResponse,
} from "@/lib/security/rate-limit";
import { readBoundedText, RequestBodyError } from "@/lib/security/request-body";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

function matchesConfiguredSecret(headerValue: string | null): boolean {
  const configured = process.env.TELEMETRY_INGEST_SECRET?.trim();
  if (!configured || !headerValue) return false;
  const token = headerValue.startsWith("Bearer ")
    ? headerValue.slice("Bearer ".length).trim()
    : headerValue.trim();
  if (!token) return false;
  const expectedDigest = createHash("sha256").update(configured).digest();
  const actualDigest = createHash("sha256").update(token).digest();
  return timingSafeEqual(expectedDigest, actualDigest);
}

export async function POST(req: Request) {
  const ip = getClientIp(req.headers);
  const decision = await apiRateLimiter.check(
    rateLimitKey("telemetry-ingest", ip),
  );
  if (decision.available === false) return rateLimitUnavailableResponse();
  if (!decision.allowed) return tooManyRequestsResponse(decision);

  const authHeader = req.headers.get("authorization");
  const isSecretAuthorized = matchesConfiguredSecret(authHeader);

  let sessionUserId: string | null = null;
  let sessionOrgId: string | null = null;

  if (!isSecretAuthorized) {
    const { data: session } = await auth.getSession();
    if (!session?.user) {
      return apiError(401, "unauthenticated", "Sign in or supply a valid ingestion bearer key.");
    }
    const context = await getWorkspaceContext();
    const orgId = context?.organization?.id ?? null;
    if (!orgId) return apiError(403, "forbidden", "Choose an organization first.");
    const actor = await resolveActor(session.user.id, orgId);
    if (!actor || !can(actor, "telemetry.manage", { organizationId: orgId })) {
      return apiError(403, "forbidden", "You do not have permission to ingest telemetry.");
    }
    sessionUserId = session.user.id;
    sessionOrgId = orgId;
  }

  let rawBody: unknown;
  try {
    rawBody = JSON.parse(await readBoundedText(req, 512_000));
  } catch (err) {
    if (err instanceof RequestBodyError) {
      return apiError(err.status, "invalid_request", "Telemetry payload is too large or timed out.");
    }
    return apiError(400, "invalid_request", "Expected valid JSON telemetry payload.");
  }

  const parsedReq = telemetryIngestRequestSchema.safeParse(rawBody);
  if (!parsedReq.success) {
    return apiError(
      400,
      "invalid_request",
      `Validation failed: ${parsedReq.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join(", ")}`,
    );
  }

  let samples;
  try {
    samples = normalizeVendorTelemetry(parsedReq.data);
  } catch (err) {
    return apiError(
      400,
      "invalid_request",
      err instanceof Error ? err.message : "Could not normalize vendor telemetry payload.",
    );
  }

  const siteRows = await db()
    .select({
      id: sites.id,
      organizationId: sites.organizationId,
      timezone: sites.timezone,
    })
    .from(sites)
    .where(
      and(
        eq(sites.id, parsedReq.data.siteId),
        isNull(sites.deletedAt),
        ...(sessionOrgId ? [eq(sites.organizationId, sessionOrgId)] : []),
      ),
    )
    .limit(1);

  const site = siteRows[0];
  if (!site) {
    return apiError(404, "not_found", "Target site not found.");
  }

  const targetRuns = await db()
    .select({
      id: calculationRuns.id,
      inputs: calculationRuns.inputs,
      outputs: calculationRuns.outputs,
    })
    .from(calculationRuns)
    .innerJoin(scenarios, eq(calculationRuns.scenarioId, scenarios.id))
    .where(
      and(
        eq(scenarios.siteId, site.id),
        isNull(scenarios.deletedAt),
        eq(calculationRuns.status, "succeeded"),
        ...(parsedReq.data.runId ? [eq(calculationRuns.id, parsedReq.data.runId)] : []),
      ),
    )
    .orderBy(desc(calculationRuns.completedAt))
    .limit(1);

  const targetRun = targetRuns[0] ?? null;
  if (parsedReq.data.runId && !targetRun) {
    return apiError(404, "not_found", "Target calculation run not found for this site.");
  }

  const auditActorId = sessionUserId ?? `webhook:${parsedReq.data.vendor}`;

  if (!targetRun || !targetRun.outputs) {
    await db().insert(auditEvents).values({
      organizationId: site.organizationId,
      authUserId: auditActorId,
      action: "telemetry.ingest",
      subjectType: "site",
      subjectId: site.id,
      metadata: {
        vendor: parsedReq.data.vendor,
        sampleCount: samples.length,
        matchedRunId: null,
        alertCount: 0,
      },
    });

    return NextResponse.json(
      {
        ok: true,
        siteId: site.id,
        runId: null,
        vendor: parsedReq.data.vendor,
        ingestedSamples: samples.length,
        reconciliation: null,
        alerts: [],
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  }

  const evaluation = evaluateTelemetryDrift({
    vendor: parsedReq.data.vendor,
    samples,
    inputs: targetRun.inputs as PreviewInputs,
    outputs: targetRun.outputs as PreviewResult,
    timeZone: site.timezone || "UTC",
  });

  await db().execute(sql`
    WITH updated AS (
      UPDATE calculation_runs r
      SET outputs = jsonb_set(COALESCE(r.outputs, '{}'::jsonb), '{liveTelemetry}', ${JSON.stringify(evaluation)}::jsonb, true)
      FROM scenarios c, sites s
      WHERE r.id = ${targetRun.id}::uuid
        AND r.scenario_id = c.id
        AND c.site_id = s.id
        AND s.organization_id = ${site.organizationId}::uuid
        AND r.status = 'succeeded'
      RETURNING r.id
    )
    INSERT INTO audit_events (organization_id, auth_user_id, action, subject_type, subject_id, metadata)
    SELECT
      ${site.organizationId}::uuid,
      ${auditActorId},
      'telemetry.ingest',
      'calculation_run',
      updated.id,
      ${JSON.stringify({
        vendor: evaluation.vendor,
        sampleCount: evaluation.sampleCount,
        alertCount: evaluation.alerts.length,
        solarPerformanceRatio: evaluation.reconciliation.solarPerformanceRatio,
      })}::jsonb
    FROM updated
  `);

  return NextResponse.json(
    {
      ok: true,
      siteId: site.id,
      runId: targetRun.id,
      evaluation,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
