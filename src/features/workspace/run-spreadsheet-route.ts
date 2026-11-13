import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { auditEvents } from "@/db/schema";
import { resolveActor } from "@/lib/authz/membership";
import { can } from "@/lib/authz/policy";
import { apiError } from "@/lib/api/responses";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { getRunRecord } from "@/features/workspace/run-queries";
import {
  buildRunCsv,
  buildRunWorkbook,
  type CsvSheetKey,
} from "@/lib/reports/spreadsheet-export";

const CSV_SHEETS = new Set<CsvSheetKey>(["bom", "cashflows", "dispatch", "monthly"]);

export async function exportRunSpreadsheet(
  request: Request,
  params: Promise<{ runId: string }>,
  format: "xlsx" | "csv",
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

  const parsedRunId = z.string().uuid().safeParse((await params).runId);
  if (!parsedRunId.success) {
    return apiError(400, "invalid_request", "Invalid run ID.");
  }

  const run = await getRunRecord(organizationId, parsedRunId.data);
  if (!run) return apiError(404, "not_found", "Not found.");
  if (run.status !== "succeeded" || !run.outputs) {
    return apiError(409, "run_incomplete", "Calculate results before exporting spreadsheets.");
  }

  const url = new URL(request.url);
  const hideUnitPrices = url.searchParams.get("hideUnitPrices") === "1" || url.searchParams.get("hideUnitPrices") === "true";
  const rawSheet = (url.searchParams.get("sheet") ?? "bom") as CsvSheetKey;
  if (format === "csv" && !CSV_SHEETS.has(rawSheet)) {
    return apiError(400, "invalid_request", "Invalid CSV sheet parameter.");
  }

  await db().insert(auditEvents).values({
    organizationId,
    authUserId: session.user.id,
    action: "report.generate",
    subjectType: "calculation_run",
    subjectId: run.id,
    metadata: format === "csv" ? { format: "csv", sheet: rawSheet, hideUnitPrices } : { format: "xlsx", hideUnitPrices },
  });

  if (format === "xlsx") {
    const { filename, bytes } = buildRunWorkbook(run, { hideUnitPrices });
    return new NextResponse(Buffer.from(bytes), {
      headers: {
        "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "content-disposition": `attachment; filename="${filename}"`,
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
      },
    });
  }

  const { filename, content } = buildRunCsv(run, rawSheet, { hideUnitPrices });
  return new NextResponse(content, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${filename}"`,
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
