import { parseMeasuredReadings, summarizeMeasuredReadings } from "@/domain/measured-readings";
import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { getRunRecord } from "@/features/workspace/run-queries";
import { resolveActor } from "@/lib/authz/membership";
import { can } from "@/lib/authz/policy";
import { readBoundedText, RequestBodyError } from "@/lib/security/request-body";
import { reserveUsage, quotaFailure } from "@/lib/security/reservations";
import { parseSolarReadings } from "@/domain/solar-readings";
import { requestMonitoring } from "@/lib/services/solar-science";
import { apiRateLimiter, rateLimitUnavailableResponse, tooManyRequestsResponse } from "@/lib/security/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 60;
const headers = { "Cache-Control": "private, no-store" };
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers });
export async function POST(request: Request, { params }: { params: Promise<{ runId: string }> }) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return reply({ error: "Request rejected." }, 403);
  const { data: session } = await auth.getSession();
  if (!session?.user) return reply({ error: "Sign in first." }, 401);
  const context = await getWorkspaceContext();
  if (!context?.organization) return reply({ error: "Choose an organization first." }, 403);
  const organizationId = context.organization.id;
  const actor = await resolveActor(session.user.id, organizationId);
  if (!actor || !can(actor, "telemetry.manage", { organizationId })) return reply({ error: "You do not have permission to check readings." }, 403);
  const { runId } = await params;
  if (!z.uuid().safeParse(runId).success) return reply({ error: "Assessment not found." }, 404);
  const run = await getRunRecord(organizationId, runId);
  if (!run?.outputs || run.status !== "succeeded") return reply({ error: "Completed assessment not found." }, 404);
  try {
    const limit = await apiRateLimiter.check(`monitoring:${organizationId}`);
    if (!limit.allowed) return tooManyRequestsResponse(limit);
  } catch { return rateLimitUnavailableResponse(); }
  try {
    const body = z.object({ csv: z.string().max(2_000_000), advanced: z.boolean().default(false), mode: z.enum(["weather", "summary"]).default("weather") }).parse(JSON.parse(await readBoundedText(request, 2_200_000)));
    if (body.mode === "summary") {
      let summary;
      try { summary = summarizeMeasuredReadings(parseMeasuredReadings(body.csv), createHash("sha256").update(body.csv).digest("hex"), { inputs: run.inputs, outputs: run.outputs }); }
      catch (error) { return reply({ error: error instanceof Error ? error.message : "Check the measured readings." }, 400); }
      await reserveUsage(organizationId, crypto.randomUUID(), "solar-monitoring", 1, 20);
      const current = await resolveActor(session.user.id, organizationId);
      if (!current || !can(current, "telemetry.manage", { organizationId })) return reply({ error: "Readings access changed. Reload." }, 403);
      const stored = await db().execute(sql`WITH changed AS (
        UPDATE calculation_runs r SET outputs=jsonb_set(r.outputs,'{measuredReadings}',${JSON.stringify(summary)}::jsonb)
        FROM scenarios c, sites s, organizations o WHERE r.id=${runId}::uuid AND r.scenario_id=c.id AND c.site_id=s.id AND s.organization_id=o.id
          AND o.id=${organizationId}::uuid AND o.deleted_at IS NULL AND r.status='succeeded' RETURNING r.id)
        INSERT INTO audit_events(organization_id,auth_user_id,action,subject_type,subject_id,metadata)
        SELECT ${organizationId}::uuid,${session.user.id},'telemetry.readings.saved','calculation_run',id::text,
          ${JSON.stringify({ sourceHash: summary.sourceHash, readings: summary.readings })}::jsonb FROM changed RETURNING id`);
      if (!stored.rows.length) return reply({ error: "Assessment no longer available." }, 404);
      return reply({ summary });
    }
    let readings: ReturnType<typeof parseSolarReadings>;
    try { readings = parseSolarReadings(body.csv); }
    catch { return reply({ error: "Check the CSV columns, readings and timestamps, then try again." }, 400); }
    const sourceHash = createHash("sha256").update(body.csv).digest("hex");
    await reserveUsage(organizationId, crypto.randomUUID(), "solar-monitoring", 1, 20);
    const saved = run.outputs.solarScience;
    const analysis = await requestMonitoring({ contractVersion: "1", inputs: run.inputs, readings, sourceHash, advanced: body.advanced,
      reference: saved?.status === "available" ? { startAt: saved.weather.startAt, solarAcKw: saved.weather.solarAcKw } : null });
    if (analysis.status !== "available") return reply({ error: analysis.message }, 503);
    // Fence ownership and erasure again after the external call. Update only
    // the analysis path, preserving all saved calculation values atomically.
    const stored = await db().execute(sql`WITH changed AS (
      UPDATE calculation_runs r SET outputs=jsonb_set(r.outputs,'{monitoring}',${JSON.stringify(analysis)}::jsonb)
      FROM scenarios c, sites s, organizations o
      WHERE r.id=${runId}::uuid AND r.scenario_id=c.id AND c.site_id=s.id AND s.organization_id=o.id
        AND o.id=${organizationId}::uuid AND o.deleted_at IS NULL AND r.status='succeeded'
      RETURNING r.id)
      INSERT INTO audit_events(organization_id,auth_user_id,action,subject_type,subject_id,metadata)
      SELECT ${organizationId}::uuid,${session.user.id},'telemetry.analyse','calculation_run',id::text,
        ${JSON.stringify({ sourceHash, analysis, inputHash: analysis.provenance.inputHash })}::jsonb FROM changed RETURNING id`);
    if (!stored.rows.length) return reply({ error: "Assessment no longer available." }, 404);
    return reply({ analysis });
  } catch (error) {
    if (quotaFailure(error)) return reply({ error: "Daily performance-check limit reached. Try again tomorrow." }, 429);
    return reply({ error: error instanceof RequestBodyError ? "The upload is too large or took too long." : "Check the CSV columns, readings and timestamps, then try again." }, error instanceof RequestBodyError ? error.status : error instanceof z.ZodError || error instanceof SyntaxError ? 400 : 503);
  }
}
