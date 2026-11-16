import { z } from "zod";
import { auth } from "@/lib/auth";
import { apiError } from "@/lib/api/responses";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { getRunRecord } from "@/features/workspace/run-queries";
import { getDocumentBrand } from "@/features/workspace/document-brand";
import { buildRunDocument } from "@/lib/reports/run-document";
import { renderFigure } from "@/lib/reports/figures";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * One proposal figure as a PNG, for the web proposal. Same access as the
 * proposal page itself: a signed-in member of the run's organization. A
 * completed run never changes, and the brand colour is part of the URL, so
 * the browser may keep the image privately.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ runId: string; figureId: string }> }) {
  const { data: session } = await auth.getSession();
  if (!session?.user) return apiError(401, "unauthenticated", "Sign in first.");
  const context = await getWorkspaceContext();
  const organizationId = context?.organization?.id;
  if (!organizationId) return apiError(404, "not_found", "Not found.");
  const { runId, figureId } = await params;
  const parsedRun = z.uuid().safeParse(runId);
  const parsedFigure = z.string().regex(/^[A-Za-z0-9_.-]{1,80}$/).safeParse(figureId);
  if (!parsedRun.success || !parsedFigure.success) return apiError(400, "invalid_request", "Invalid figure.");
  const run = await getRunRecord(organizationId, parsedRun.data);
  if (!run || run.status !== "succeeded" || !run.outputs) return apiError(404, "not_found", "Not found.");
  const brand = await getDocumentBrand(organizationId);
  if (!brand) return apiError(404, "not_found", "Not found.");
  const model = buildRunDocument(run, brand);
  const figure = model.sections.flatMap((section) => section.figures ?? []).find((item) => item.id === parsedFigure.data);
  if (!figure) return apiError(404, "not_found", "Not found.");
  const png = await renderFigure(figure, `#${model.color}`);
  return new Response(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Content-Length": String(png.byteLength),
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
