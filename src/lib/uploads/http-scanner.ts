import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { uploadedAssets } from "@/db/schema/operations";
import { claimDocumentAnalysis, executeDocumentAnalysis } from "@/lib/jobs/document-analysis";
import { finishScan } from "@/lib/jobs/malware-scan";
import { logger } from "@/lib/observability/logger";
import { SCAN_WORKER_COMPONENT } from "@/lib/operations/heartbeat";
import { recordHeartbeat } from "@/lib/operations/heartbeat-store";
import { get } from "@/lib/storage/blob-compat";

const scanResponseSchema = z.object({
  verdict: z.enum(["clean", "infected"]),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  engine: z.string().max(120).optional(),
  signature: z.string().max(200).nullable().optional(),
});

function scannerConfig(): { url: string; token: string } | null {
  const rawUrl = (process.env.MALWARE_SCAN_HTTP_URL ?? "").trim().replace(/\/+$/, "");
  const token = process.env.MALWARE_SCAN_HTTP_TOKEN ?? "";
  if (!/^https?:\/\/.+/.test(rawUrl) || token.length < 64) return null;
  return { url: rawUrl, token };
}

/** True when an external push-on-upload ClamAV HTTP scanner (e.g. Oracle Cloud) is configured. */
export function httpScannerEnabled(): boolean {
  return scannerConfig() !== null;
}

/**
 * Push-on-upload malware scan against the external ClamAV HTTP service.
 * Zero polling and zero idle Worker CPU: runs only when a file is uploaded.
 */
export async function scanUploadedAsset(
  assetId: string,
  fetcher: typeof fetch = fetch,
): Promise<void> {
  const config = scannerConfig();
  if (!config) return;

  const attemptId = randomUUID();
  const claimed = await db()
    .update(uploadedAssets)
    .set({
      scanStatus: "scanning",
      scanAttemptId: attemptId,
      scanAttempts: sql`${uploadedAssets.scanAttempts} + 1`,
      scanLeaseUntil: new Date(Date.now() + 5 * 60_000),
      scanVerifiedAt: null,
    })
    .where(
      and(
        eq(uploadedAssets.id, assetId),
        eq(uploadedAssets.scanStatus, "pending"),
        isNull(uploadedAssets.deletedAt),
      ),
    )
    .returning({ id: uploadedAssets.id, objectKey: uploadedAssets.objectKey });

  const row = claimed[0];
  if (!row) return;

  try {
    const object = await get(row.objectKey, { access: "private", useCache: false });
    if (!object?.stream || object.statusCode !== 200) {
      throw new Error("Uploaded object unavailable for scanning");
    }

    const bytes = Buffer.from(await new Response(object.stream).arrayBuffer());
    const response = await fetcher(`${config.url}/scan`, {
      method: "POST",
      redirect: "manual",
      signal: AbortSignal.timeout(45_000),
      headers: {
        Authorization: `Bearer ${config.token}`,
        "Content-Type": "application/octet-stream",
        "Cache-Control": "no-cache",
      },
      body: bytes,
    });

    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`HTTP scanner returned status ${response.status}`);
    }

    const parsed = scanResponseSchema.parse(await response.json());
    await finishScan(assetId, attemptId, parsed.verdict, parsed.sha256);
    await recordHeartbeat(SCAN_WORKER_COMPONENT, "ok", {
      engine: parsed.engine ?? "ClamAV HTTP",
      mode: "http-push",
      consecutiveErrors: 0,
    });

    logger.info("http-malware-scan-completed", {
      assetId,
      verdict: parsed.verdict,
      signature: parsed.signature ?? undefined,
    });

    if (parsed.verdict === "clean") {
      const analysisAsset = await claimDocumentAnalysis(assetId);
      if (analysisAsset) await executeDocumentAnalysis(analysisAsset);
    }
  } catch (error) {
    logger.error("http-malware-scan-failed", {
      assetId,
      message: error instanceof Error ? error.message : String(error),
    });
    await finishScan(assetId, attemptId, "error");
  }
}
