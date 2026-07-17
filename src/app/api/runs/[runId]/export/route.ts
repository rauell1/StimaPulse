import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { auditEvents } from "@/db/schema";
import { resolveActor } from "@/lib/authz/membership";
import { can } from "@/lib/authz/policy";
import { apiError } from "@/lib/api/responses";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { getRunRecord } from "@/features/workspace/run-queries";

export const dynamic = "force-dynamic";

/**
 * Machine-readable export of a calculation run (ADR-0003): the complete
 * reproducibility record - inputs, outputs, engine and data versions.
 * Org-fenced; requires report.generate; audited.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ runId: string }> },
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) return apiError(401, "unauthenticated", "Sign in first.");

  const context = await getWorkspaceContext();
  const organizationId = context?.organization?.id;
  if (!organizationId) return apiError(404, "not_found", "Not found.");

  const actor = await resolveActor(session.user.id, organizationId);
  if (!actor || !can(actor, "report.generate", { organizationId })) {
    return apiError(403, "forbidden", "You don't have permission to export runs.");
  }

  const { runId } = await params;
  const run = await getRunRecord(organizationId, runId);
  // Foreign and missing ids are indistinguishable by design.
  if (!run) return apiError(404, "not_found", "Not found.");

  await db().insert(auditEvents).values({
    organizationId,
    authUserId: session.user.id,
    action: "report.generate",
    subjectType: "calculation_run",
    subjectId: run.id,
    metadata: { format: "json" },
  });

  return NextResponse.json(
    {
      exportedAt: new Date().toISOString(),
      exportFormat: "safaricharge-run-record/1",
      run,
    },
    {
      headers: {
        "content-disposition": `attachment; filename="safaricharge-run-${run.id}.json"`,
        "cache-control": "no-store",
      },
    },
  );
}
