import "server-only";
import { createHash } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { uploadedAssets } from "@/db/schema/operations";
import { claimDocumentAnalysis, executeDocumentAnalysis } from "@/lib/jobs/document-analysis";
import { logger } from "@/lib/observability/logger";
import { get } from "@/lib/storage/blob-compat";
import { UNSCANNED_STATUS } from "@/lib/uploads/scan-policy";

/**
 * Malware scanning runs only when the PC scan worker is configured
 * (MALWARE_SCAN_WORKER_TOKEN). The owner disabled it on 2026-11-25, so uploads
 * are released without a scan: see docs/MALWARE_SCAN_WORKER.md. Setting the
 * token again turns scanning back on for new uploads.
 */
export function scanningEnabled(): boolean {
  // Same rule as MALWARE_SCAN_WORKER_TOKEN in src/lib/config/env.ts (64+ characters).
  return (process.env.MALWARE_SCAN_WORKER_TOKEN ?? "").length >= 64;
}

/**
 * Releases a pending upload for use without a malware scan. It records the
 * file's SHA-256 (analysis refuses a file that changed since release), marks
 * it "unscanned" (never "clean", so it stays distinguishable from scanned
 * files) and starts document analysis when the uploader allowed it.
 * Does nothing while scanning is enabled or when the asset is not pending.
 */
export async function releaseWithoutScan(assetId: string): Promise<void> {
  if (scanningEnabled()) return;
  const [asset] = await db().select().from(uploadedAssets)
    .where(and(eq(uploadedAssets.id, assetId), eq(uploadedAssets.scanStatus, "pending"), isNull(uploadedAssets.deletedAt))).limit(1);
  if (!asset) return;
  const object = await get(asset.objectKey, { access: "private", useCache: false });
  if (!object?.stream || object.statusCode !== 200) {
    logger.warn("upload-release-skipped", { assetId, reason: "object-unavailable" });
    return;
  }
  const sha256 = createHash("sha256").update(Buffer.from(await new Response(object.stream).arrayBuffer())).digest("hex");
  const released = await db().update(uploadedAssets)
    .set({ scanStatus: UNSCANNED_STATUS, scanVerifiedAt: new Date(), scanSha256: sha256, scanAttemptId: null, scanLeaseUntil: null })
    .where(and(eq(uploadedAssets.id, assetId), eq(uploadedAssets.scanStatus, "pending"))).returning({ id: uploadedAssets.id });
  if (!released.length) return;
  logger.info("upload-released-without-scan", { assetId });
  const claimed = await claimDocumentAnalysis(assetId);
  if (claimed) await executeDocumentAnalysis(claimed);
}
