import "server-only";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { auditEvents } from "@/db/schema";
import { getDocumentBrand } from "./document-brand";
import { resolveActor } from "@/lib/authz/membership";
import { can } from "@/lib/authz/policy";
import { effectivePlan } from "@/lib/billing/plans";
import { apiError } from "@/lib/api/responses";
import { getWorkspaceContext } from "./queries";
import { getRunRecord } from "./run-queries";
import {
  buildRunDocument,
  parseDocumentExportOptions,
  type DocumentExportOptions,
} from "@/lib/reports/run-document";
import { renderWordDocument } from "@/lib/reports/word-document";
import { renderPdfDocument } from "@/lib/reports/pdf-document";

export async function exportRunDocument(
  params: Promise<{ runId: string }>,
  format: "docx" | "pdf",
  request?: Request,
) {
  const options: DocumentExportOptions = request
    ? parseDocumentExportOptions(new URL(request.url).searchParams)
    : {};
  const { data: session } = await auth.getSession();
  if (!session?.user) return apiError(401, "unauthenticated", "Sign in first.");
  const context = await getWorkspaceContext();
  const organizationId = context?.organization?.id;
  if (!organizationId) return apiError(404, "not_found", "Not found.");
  const actor = await resolveActor(session.user.id, organizationId);
  if (!actor || !can(actor, "report.generate", { organizationId })) return apiError(403, "forbidden", "You don't have permission to export runs.");
  if (effectivePlan(actor) === "free") return apiError(403, "upgrade_required", "Word and PDF proposals are included with Pro. Request an upgrade from Plan and usage.");
  const parsed = z.string().uuid().safeParse((await params).runId);
  if (!parsed.success) return apiError(400, "invalid_request", "Invalid run ID.");
  const run = await getRunRecord(organizationId, parsed.data);
  if (!run) return apiError(404, "not_found", "Not found.");
  if (run.status !== "succeeded" || !run.outputs) return apiError(409, "run_incomplete", "Calculate results before downloading this proposal.");
  const brand = await getDocumentBrand(organizationId);
  if (!brand) return apiError(404, "not_found", "Not found.");
  try {
    const model = buildRunDocument(run, brand, options);
    const bytes = format === "docx" ? await renderWordDocument(model) : await renderPdfDocument(model);
    await db().insert(auditEvents).values({ organizationId, authUserId: session.user.id, action: "report.generate", subjectType: "calculation_run", subjectId: run.id, metadata: { format, templateVersion: 3 } });
    return new Response(new Uint8Array(bytes), { headers: {
      "Content-Type": format === "docx" ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : "application/pdf",
      "Content-Disposition": `attachment; filename="${model.filename}.${format}"`,
      "Content-Length": String(bytes.byteLength), "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    } });
  } catch {
    return apiError(500, "export_failed", "The document could not be generated. Please try again.");
  }
}
