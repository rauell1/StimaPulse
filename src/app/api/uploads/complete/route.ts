import { head } from "@vercel/blob";
import { after, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { uploadedAssets } from "@/db/schema/operations";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { dispatchMalwareScan } from "@/lib/jobs/malware-scan";
import { logger } from "@/lib/observability/logger";
import { uploadAssetSchema } from "@/features/uploads/schemas";
import { z } from "zod";

import { claimDocumentAnalysis, executeDocumentAnalysis } from "@/lib/jobs/document-analysis";

export const maxDuration = 180;
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const completionSchema = uploadAssetSchema.extend({
  pathname: z.string().min(1).max(1_024),
  url: z.string().url(),
});

export async function POST(request: Request): Promise<NextResponse> {
  const context = await getWorkspaceContext();
  if (!context?.organization || !context.authUserId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = completionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid upload metadata" }, { status: 400 });
  }

  try {
    const blob = await head(parsed.data.url);
    if (
      blob.pathname !== parsed.data.pathname ||
      blob.size !== parsed.data.byteSize ||
      blob.contentType !== parsed.data.contentType
    ) {
      return NextResponse.json({ error: "Uploaded file metadata did not match" }, { status: 400 });
    }

    const existing = await db().select({ id: uploadedAssets.id })
      .from(uploadedAssets)
      .where(and(
        eq(uploadedAssets.objectKey, blob.pathname),
        eq(uploadedAssets.organizationId, context.organization.id),
      ))
      .limit(1);

    const assetId = existing[0]?.id ?? (await db().insert(uploadedAssets).values({
      organizationId: context.organization.id,
      objectKey: blob.pathname,
      fileName: parsed.data.fileName,
      contentType: parsed.data.contentType,
      byteSize: parsed.data.byteSize,
      uploadedBy: context.authUserId,
      scanStatus: "pending",
    }).returning({ id: uploadedAssets.id }))[0]?.id;

    if (!assetId) throw new Error("Asset record was not created");

    logger.info("asset upload completed", { assetId, org: context.organization.id });
    if (!existing[0]) {
      after(async () => {
        try {
          await dispatchMalwareScan(assetId);
        } catch (error) {
          logger.error("failed to dispatch malware scan", {
            assetId,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      });
    }

    if (parsed.data.contentType === "application/pdf") {
      const claimed = await claimDocumentAnalysis(assetId);
      if (claimed) after(() => executeDocumentAnalysis(claimed));
    }
    return NextResponse.json({ assetId });
  } catch (error) {
    logger.error("failed to finalize upload", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: "Uploaded file could not be verified" }, { status: 502 });
  }
}
