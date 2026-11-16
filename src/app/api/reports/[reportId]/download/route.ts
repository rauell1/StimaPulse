import { get } from "@/lib/storage/blob-compat";
import { and, eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { generatedReports } from "@/db/schema";
import { apiError } from "@/lib/api/responses";
import { resolveActor } from "@/lib/authz/membership";
import { can } from "@/lib/authz/policy";
import { serverEnv } from "@/lib/config/env";
import { emitTelemetry } from "@/lib/observability/telemetry";
import { getWorkspaceContext } from "@/features/workspace/queries";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ reportId: string }> },
): Promise<Response> {
  const { data: session } = await auth.getSession();
  if (!session?.user) return apiError(401, "unauthenticated", "Sign in first.");
  const context = await getWorkspaceContext();
  const organizationId = context?.organization?.id;
  if (!organizationId) return apiError(404, "not_found", "Not found.");
  const actor = await resolveActor(session.user.id, organizationId);
  if (!actor || !can(actor, "report.read", { organizationId })) {
    return apiError(403, "forbidden", "You don't have permission to read reports.");
  }

  const { reportId } = await params;
  const rows = await db()
    .select({
      objectKey: generatedReports.objectKey,
      runId: generatedReports.calculationRunId,
    })
    .from(generatedReports)
    .where(
      and(
        eq(generatedReports.id, reportId),
        eq(generatedReports.organizationId, organizationId),
        eq(generatedReports.status, "succeeded"),
      ),
    )
    .limit(1);
  const report = rows[0];
  if (!report?.objectKey) return apiError(404, "not_found", "Not found.");

  const blob = await get(report.objectKey, {
    access: "private",
    token: serverEnv().BLOB_READ_WRITE_TOKEN,
  });
  if (!blob || blob.statusCode !== 200 || !blob.stream) {
    return apiError(404, "not_found", "Not found.");
  }
  emitTelemetry({ event: "report.accessed", organizationId, reportId, runId: report.runId });
  return new Response(blob.stream, {
    headers: {
      "content-type": blob.blob.contentType,
      "content-disposition": `attachment; filename="stimapulse-run-${report.runId}.json"`,
      "cache-control": "private, no-store",
    },
  });
}
