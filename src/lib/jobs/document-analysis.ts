import { isVerifiedClean, scanMessage, UNSCANNED_STATUS } from "@/lib/uploads/scan-policy";
import { randomUUID } from "node:crypto";
import { and, eq, isNull, or, lt, inArray, isNotNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { organizations } from "@/db/schema/tenancy";
import { uploadedAssets } from "@/db/schema/operations";
import { analyzeDocument } from "@/lib/ai/analyze-document";
import { logger } from "@/lib/observability/logger";
import { markOperationsDirty } from "@/lib/operations/status-cache";
import { AI_DATA_USE_ATTESTATION, AI_NOT_PERMITTED_MESSAGE } from "@/features/uploads/schemas";

export const ANALYSIS_MAX_ATTEMPTS = 3;
export const ANALYSIS_LEASE_MS = 240_000;
export function analysisState(asset: typeof uploadedAssets.$inferSelect) {
  if (!isVerifiedClean(asset)) return { status: ["infected", "failed"].includes(asset.scanStatus) ? "blocked" : "scanning", result: null, error: scanMessage(asset.scanStatus) };
  // Historical completed results stay visible; nothing new is sent without attestation.
  if (asset.analysisStatus !== "completed" && asset.aiDataUse !== AI_DATA_USE_ATTESTATION) return { status: "not_permitted", result: null, error: AI_NOT_PERMITTED_MESSAGE, retryable: false };
  const stale = asset.analysisStatus === "processing" && (!asset.analysisStartedAt || Date.now() - asset.analysisStartedAt.getTime() > ANALYSIS_LEASE_MS);
  if (asset.analysisStatus !== "completed" && (asset.analysisStatus !== "processing" || stale) && asset.analysisAttempts >= ANALYSIS_MAX_ATTEMPTS) return { status: "failed", result: null, error: "Analysis retry limit reached. Contact support.", retryable: false };
  return { status: stale ? "failed" : asset.analysisStatus,
    result: asset.analysisStatus === "completed" ? asset.analysisResult : null,
    error: stale ? "Analysis was interrupted. Please retry." : asset.analysisError };
}

// Atomic claim prevents repeated clicks/uploads from launching duplicate work.
export async function claimDocumentAnalysis(assetId: string) {
  const attemptId = randomUUID();
  const rows = await db().update(uploadedAssets).set({ analysisStatus: "processing", analysisStartedAt: new Date(),
    analysisAttemptId: attemptId, analysisAttempts: sql`${uploadedAssets.analysisAttempts} + 1`, analysisError: null, analysisResult: null }).where(and(
      sql`exists (select 1 from ${organizations} where ${organizations.id} = ${uploadedAssets.organizationId} and ${organizations.deletedAt} is null)`,
      lt(uploadedAssets.analysisAttempts, ANALYSIS_MAX_ATTEMPTS),
      eq(uploadedAssets.aiDataUse, AI_DATA_USE_ATTESTATION),
      inArray(uploadedAssets.scanStatus, ["clean", UNSCANNED_STATUS]), isNotNull(uploadedAssets.scanVerifiedAt), eq(uploadedAssets.id, assetId), isNull(uploadedAssets.deletedAt), eq(uploadedAssets.contentType, "application/pdf"),
      or(inArray(uploadedAssets.analysisStatus, ["idle", "failed"]), and(eq(uploadedAssets.analysisStatus, "processing"),
        or(isNull(uploadedAssets.analysisStartedAt), lt(uploadedAssets.analysisStartedAt, new Date(Date.now() - ANALYSIS_LEASE_MS)))))
    )).returning();
  if (rows[0]) await markOperationsDirty();
  return rows[0];
}

/**
 * Durable recovery for work stranded by a deployment/function interruption or a
 * failed post-scan trigger: one never-started or lease-expired analysis is
 * re-claimed through the same atomic, budgeted claim. Provider failures stay
 * "failed" and still require a user retry.
 */
export async function claimStrandedAnalysis() {
  const result = await db().execute(sql`
    SELECT a.id FROM uploaded_assets a JOIN organizations o ON o.id = a.organization_id
    WHERE a.deleted_at IS NULL AND o.deleted_at IS NULL AND a.content_type = 'application/pdf'
      AND a.scan_status IN ('clean', ${UNSCANNED_STATUS}) AND a.scan_verified_at IS NOT NULL AND a.scan_verified_at < now() - interval '2 minutes'
      AND a.ai_data_use = ${AI_DATA_USE_ATTESTATION} AND a.analysis_attempts < ${ANALYSIS_MAX_ATTEMPTS}
      AND (a.analysis_status = 'idle' OR (a.analysis_status = 'processing'
        AND (a.analysis_started_at IS NULL OR a.analysis_started_at < now() - make_interval(secs => ${ANALYSIS_LEASE_MS / 1000}))))
    ORDER BY a.scan_verified_at LIMIT 1`);
  const id = result.rows[0]?.id;
  return id ? claimDocumentAnalysis(String(id)) : undefined;
}

export async function executeDocumentAnalysis(asset: typeof uploadedAssets.$inferSelect) {
  if (!isVerifiedClean(asset) || !asset.scanSha256 || asset.aiDataUse !== AI_DATA_USE_ATTESTATION) return;
  const currentAttempt = and(eq(uploadedAssets.id, asset.id), eq(uploadedAssets.analysisAttemptId, asset.analysisAttemptId!), isNull(uploadedAssets.deletedAt), sql`exists (select 1 from ${organizations} where ${organizations.id} = ${uploadedAssets.organizationId} and ${organizations.deletedAt} is null)`);
  try {
    const result = await analyzeDocument(asset.objectKey, asset.scanSha256, asset.organizationId);
    await db().update(uploadedAssets).set({ analysisStatus: "completed", analysisResult: result, analysisError: null }).where(currentAttempt);
    logger.info("document-analysis-completed", { assetId: asset.id });
  } catch (error) {
    const timedOut = error instanceof Error && ["TimeoutError", "AbortError"].includes(error.name);
    logger.error("document-analysis-failed", { assetId: asset.id, error: error instanceof Error ? error.name : "UnknownError" });
    await db().update(uploadedAssets).set({ analysisStatus: "failed", analysisError: timedOut
      ? "The AI provider timed out. Your document is saved; retry analysis."
      : "Analysis could not be completed. Your document is saved; retry analysis." }).where(currentAttempt);
    await markOperationsDirty();
  }
}
