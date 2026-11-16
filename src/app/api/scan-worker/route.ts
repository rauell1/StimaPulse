import { after } from "next/server";
import { get } from "@/lib/storage/blob-compat";
import { z } from "zod";
import { serverEnv } from "@/lib/config/env";
import { validWorkerToken, claimScan, ownedScan, finishScan } from "@/lib/jobs/malware-scan";
import { claimDocumentAnalysis, claimStrandedAnalysis, executeDocumentAnalysis } from "@/lib/jobs/document-analysis";
import { recordHeartbeat } from "@/lib/operations/heartbeat-store";
import { SCAN_WORKER_COMPONENT, workerStatusSchema } from "@/lib/operations/heartbeat";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 180;
const ids = z.object({ assetId: z.uuid(), attemptId: z.uuid() });
const resultSchema = ids.extend({ op: z.literal("result"), verdict: z.enum(["clean", "infected", "error"]),
  sha256: z.string().regex(/^[a-f0-9]{64}$/).optional(),
}).refine(value => value.verdict === "error" || Boolean(value.sha256));
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
function authorized(request: Request) {
  return validWorkerToken(request.headers.get("authorization"), serverEnv().MALWARE_SCAN_WORKER_TOKEN);
}
async function smallJson(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = []; let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read(); if (done) break;
      size += value.length; if (size > 4096) { await reader.cancel(); return null; }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch { return null; } finally { reader.releaseLock(); }
}
export async function POST(request: Request) {
  if (!authorized(request)) return json({ error: "Unauthorized" }, 401);
  const body = await smallJson(request);
  if (body?.op === "claim" || body?.op === "heartbeat") {
    // Older workers send no status; a malformed status is rejected rather than stored.
    const status = body.status === undefined ? { success: true as const, data: {} } : workerStatusSchema.safeParse(body.status);
    if (!status.success) return json({ error: "Invalid worker status" }, 400);
    // A heartbeat-only poll means the local scan engine is unavailable: never claim then.
    const engineDown = body.op === "heartbeat";
    await recordHeartbeat(SCAN_WORKER_COMPONENT, engineDown ? "engine_unavailable" : status.data.lastError ? "degraded" : "ok", status.data);
    if (engineDown) return json({ accepted: true });
    const job = await claimScan();
    // An idle worker poll doubles as the durable recovery tick for interrupted analyses.
    if (!job) after(async () => {
      const stranded = await claimStrandedAnalysis();
      if (stranded) await executeDocumentAnalysis(stranded);
    });
    return json({ job });
  }
  const parsed = resultSchema.safeParse(body);
  if (!parsed.success) return json({ error: "Invalid scan result" }, 400);
  const { assetId, attemptId, verdict, sha256 } = parsed.data;
  if (!await finishScan(assetId, attemptId, verdict, sha256)) return json({ error: "Scan lease expired or not owned" }, 409);
  if (verdict === "clean") {
    // A failure to start analysis never invalidates a completed security scan.
    after(async () => {
      const asset = await claimDocumentAnalysis(assetId);
      if (asset) await executeDocumentAnalysis(asset);
    });
  }
  return json({ accepted: true });
}
export async function GET(request: Request) {
  if (!authorized(request)) return json({ error: "Unauthorized" }, 401);
  // Lease credentials stay out of URLs and access logs.
  const parsed = ids.safeParse({ assetId: request.headers.get("x-scan-asset"), attemptId: request.headers.get("x-scan-attempt") });
  if (!parsed.success) return json({ error: "Invalid scan lease" }, 400);
  const asset = await ownedScan(parsed.data.assetId, parsed.data.attemptId);
  if (!asset) return json({ error: "Scan lease expired or not owned" }, 409);
  const blob = await get(asset.objectKey, { access: "private", useCache: false });
  if (!blob || blob.statusCode !== 200) return json({ error: "File unavailable" }, 502);
  return new Response(blob.stream, { headers: { "Content-Type": "application/octet-stream",
    "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}
