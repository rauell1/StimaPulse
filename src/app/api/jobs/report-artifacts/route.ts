import { Receiver } from "@upstash/qstash";
import { z } from "zod";
import { processReportArtifact } from "@/features/workspace/report-worker";
import { serverEnv } from "@/lib/config/env";
import { logger } from "@/lib/observability/logger";

export const maxDuration = 60;
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const jobSchema = z.object({ type: z.literal("report-artifact"), runId: z.string().uuid() });

export async function POST(request: Request): Promise<Response> {
  const env = serverEnv();
  if (env.REPORT_ARTIFACTS_MODE !== "blob") {
    return Response.json({ error: "Report artifacts are disabled" }, { status: 503 });
  }
  const signature = request.headers.get("upstash-signature");
  if (!signature) return Response.json({ error: "Missing signature" }, { status: 401 });
  const body = await request.text();
  const receiver = new Receiver({
    currentSigningKey: env.QSTASH_CURRENT_SIGNING_KEY!,
    nextSigningKey: env.QSTASH_NEXT_SIGNING_KEY!,
  });
  const verified = await receiver.verify({ signature, body, url: request.url }).catch(() => false);
  if (!verified) return Response.json({ error: "Invalid signature" }, { status: 401 });
  let raw: unknown;
  try {
    raw = JSON.parse(body);
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = jobSchema.safeParse(raw);
  if (!parsed.success) return Response.json({ error: "Invalid job" }, { status: 400 });
  try {
    await processReportArtifact(parsed.data.runId);
    return Response.json({ status: "succeeded" });
  } catch (error) {
    logger.error("report artifact job failed", {
      runId: parsed.data.runId,
      reason: error instanceof Error ? error.message : "unknown",
    });
    return Response.json({ error: "Job failed" }, { status: 500 });
  }
}
