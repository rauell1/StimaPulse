import { NextResponse, after } from "next/server";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { uploadedAssets } from "@/db/schema/operations";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { AI_DATA_USE_ATTESTATION, MAX_UPLOAD_SIZE, uploadAssetSchema } from "@/features/uploads/schemas";
import { logger } from "@/lib/observability/logger";
import { createInMemoryRateLimiter } from "@/lib/security/rate-limit";
import { QuotaExceeded, quotaFailure, reserveUsage } from "@/lib/security/reservations";
import { objectStorageConfigured, putObject } from "@/lib/storage/object-storage";
import { uploadPrefix } from "@/lib/uploads/ownership";
import { httpScannerEnabled, scanUploadedAsset } from "@/lib/uploads/http-scanner";
import { releaseWithoutScan, scanningEnabled } from "@/lib/uploads/release-unscanned";
import { markOperationsDirty } from "@/lib/operations/status-cache";

/**
 * Server-side upload into S3-compatible object storage, replacing the Vercel
 * Blob client upload (/api/uploads + /api/uploads/complete) when object
 * storage is configured. The same checks apply: signed-in member of the
 * organization (not a viewer), the per-organization rate limit and usage
 * quotas, allowed file type, the 20 MB limit, and an owned upload path.
 */

const uploadLimiter = createInMemoryRateLimiter({ limit: 10, windowMs: 3_600_000 }, "upload");

export const maxDuration = 180;
export const dynamic = "force-dynamic";

const metadataSchema = uploadAssetSchema.extend({ aiDataUse: z.literal(AI_DATA_USE_ATTESTATION).optional() });

export async function POST(request: Request): Promise<NextResponse> {
  if (!objectStorageConfigured()) return NextResponse.json({ error: "Not Found" }, { status: 404 });
  const context = await getWorkspaceContext();
  if (!context?.organization || !context.authUserId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (context.organization.role === "viewer") return NextResponse.json({ error: "Upload not permitted" }, { status: 403 });

  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (declaredLength > MAX_UPLOAD_SIZE + 64 * 1024) return NextResponse.json({ error: "File exceeds the 20MB limit." }, { status: 413 });

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Invalid upload request" }, { status: 400 });
  const parsed = metadataSchema.safeParse({
    fileName: file.name,
    contentType: file.type,
    byteSize: file.size,
    aiDataUse: form?.get("aiDataUse") || undefined,
  });
  if (!parsed.success) return NextResponse.json({ error: "Invalid file metadata or unapproved MIME type." }, { status: 400 });

  const organizationId = context.organization.id;
  try {
    const limit = await uploadLimiter.check(organizationId);
    if (!limit.allowed) {
      return NextResponse.json({ error: limit.available === false ? "Upload protection unavailable. Try later." : "Upload limit reached. Try later." }, { status: 429 });
    }
    await db().batch([
      reserveUsage(organizationId, randomUUID(), "upload-token", 1, 100),
      reserveUsage(organizationId, randomUUID(), "upload-transfer-bytes", MAX_UPLOAD_SIZE, 512 * 1024 * 1024),
    ]);

    const objectKey = uploadPrefix(organizationId, context.authUserId) + randomUUID();
    await putObject(objectKey, await file.arrayBuffer(), parsed.data.contentType);

    const existing = await db().select({ id: uploadedAssets.id }).from(uploadedAssets)
      .where(and(eq(uploadedAssets.objectKey, objectKey), eq(uploadedAssets.organizationId, organizationId))).limit(1);
    const assetId = existing[0]?.id ?? (await db().insert(uploadedAssets).values({
      organizationId,
      objectKey,
      fileName: parsed.data.fileName,
      contentType: parsed.data.contentType,
      byteSize: parsed.data.byteSize,
      uploadedBy: context.authUserId,
      scanStatus: "pending",
      aiDataUse: parsed.data.aiDataUse ?? null,
    }).returning({ id: uploadedAssets.id }))[0]?.id;
    if (!assetId) throw new Error("Asset record was not created");
    await markOperationsDirty();

    logger.info("asset upload completed", { assetId, org: organizationId, storage: "object-storage" });
    // Push-on-upload HTTP scanner runs only when configured; otherwise release
    // unscanned if no scanner is active.
    if (httpScannerEnabled()) after(() => scanUploadedAsset(assetId));
    else if (!scanningEnabled()) after(() => releaseWithoutScan(assetId));
    return NextResponse.json({ assetId, pathname: objectKey, url: objectKey });
  } catch (error) {
    logger.error("direct upload failed", { error: error instanceof Error ? error.message : "unknown" });
    return NextResponse.json(
      { error: "Upload request could not be completed" },
      { status: quotaFailure(error) || error instanceof QuotaExceeded ? 429 : 503 },
    );
  }
}
