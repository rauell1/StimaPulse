import { z } from "zod";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { resolveActor } from "@/lib/authz/membership";
import { can } from "@/lib/authz/policy";
import { apiRateLimiter, getClientIp, rateLimitKey, rateLimitUnavailableResponse, tooManyRequestsResponse } from "@/lib/security/rate-limit";
import { readBoundedText, RequestBodyError } from "@/lib/security/request-body";
import { indexEngineeringMarkdown } from "@/lib/ai/rag/indexer";
import { extractKplcTariffCandidate, extractSupplierPriceList } from "@/lib/ai/structured-ingestion";

export const runtime = "nodejs";
export const maxDuration = 60;

const pageSchema = z.object({
  page: z.number().int().positive().max(2000),
  text: z.string().trim().min(1).max(100_000),
}).strict();

const knowledgeTriggerSchema = z.object({
  uploadedAssetId: z.string().uuid(),
  category: z.enum(["standard", "regulation", "pvsyst"]),
  sourceTitle: z.string().trim().min(1).max(255),
  contentSha256: z.string().regex(/^[a-f0-9]{64}$/),
  pages: z.array(pageSchema).min(1).max(200),
}).strict();

const extractionTriggerSchema = z.object({
  uploadedAssetId: z.string().uuid(),
  category: z.enum(["supplier-pricelist", "kplc-tariff"]),
  pages: z.array(pageSchema).min(1).max(100),
}).strict();

const triggerSchema = z.discriminatedUnion("category", [
  knowledgeTriggerSchema.extend({ category: z.literal("standard") }),
  knowledgeTriggerSchema.extend({ category: z.literal("regulation") }),
  knowledgeTriggerSchema.extend({ category: z.literal("pvsyst") }),
  extractionTriggerSchema.extend({ category: z.literal("supplier-pricelist") }),
  extractionTriggerSchema.extend({ category: z.literal("kplc-tariff") }),
]);

/**
 * Lightweight, zero-PDF-parsing ingestion trigger.
 *
 * Accepts already-extracted page Markdown/text (e.g. from Cloudflare Workers AI
 * `toMarkdown` or an external parser) so no heavy PDF parsing runs on the
 * Worker isolate CPU. Dispatches to tenant-scoped RAG indexing or review-only
 * structured extraction for supplier price lists and KPLC tariffs.
 */
export async function POST(request: Request): Promise<Response> {
  const context = await getWorkspaceContext();
  if (!context?.organization || !context.authUserId) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const organizationId = context.organization.id;
  const actor = await resolveActor(context.authUserId, organizationId);
  const permitted = Boolean(
    actor &&
      (can(actor, "equipment.manage", { organizationId }) ||
        can(actor, "market-data.manage", { organizationId })),
  );
  if (!permitted) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  const decision = await apiRateLimiter.check(
    rateLimitKey("ingest-trigger", context.authUserId || getClientIp(request.headers)),
  );
  if (decision.available === false) return rateLimitUnavailableResponse();
  if (!decision.allowed) {
    return tooManyRequestsResponse(decision, "Too many ingestion requests. Please wait a moment.");
  }

  let raw: unknown;
  try {
    raw = JSON.parse(await readBoundedText(request, 350_000));
  } catch (error) {
    return Response.json(
      { error: "Invalid or oversized ingestion request" },
      { status: error instanceof RequestBodyError ? error.status : 400 },
    );
  }

  const parsed = triggerSchema.safeParse(raw);
  if (!parsed.success) {
    return Response.json({ error: "Invalid ingestion payload" }, { status: 400 });
  }

  try {
    const payload = parsed.data;
    if (payload.category === "supplier-pricelist") {
      const result = await extractSupplierPriceList({
        organizationId,
        uploadedAssetId: payload.uploadedAssetId,
        pages: payload.pages,
      });
      return Response.json({ status: "review-required", ...result }, { status: 200 });
    }
    if (payload.category === "kplc-tariff") {
      const result = await extractKplcTariffCandidate({
        organizationId,
        uploadedAssetId: payload.uploadedAssetId,
        pages: payload.pages,
      });
      return Response.json({ status: "review-required", ...result }, { status: 200 });
    }

    const result = await indexEngineeringMarkdown({
      organizationId,
      uploadedAssetId: payload.uploadedAssetId,
      sourceTitle: payload.sourceTitle,
      category: payload.category,
      contentSha256: payload.contentSha256,
      pages: payload.pages.map((item) => ({ page: item.page, markdown: item.text })),
    });
    return Response.json({ status: "indexed", ...result }, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Ingestion failed.";
    return Response.json({ error: message }, { status: 422 });
  }
}
