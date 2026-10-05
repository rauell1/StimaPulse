import { Receiver } from "@upstash/qstash";
import { z } from "zod";
import { processAuthoritativeRun } from "@/features/workspace/run-worker";
import { serverEnv } from "@/lib/config/env";
import { logger } from "@/lib/observability/logger";

export const maxDuration = 60;
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const jobSchema = z.object({
  type: z.literal("authoritative-run"),
  runId: z.string().uuid(),
});

export async function POST(request: Request): Promise<Response> {
  const env = serverEnv();
  if (env.BACKGROUND_JOBS_MODE !== "qstash") {
    return Response.json({ error: "Queue processing is disabled" }, { status: 503 });
  }

  const signature = request.headers.get("upstash-signature");
  if (!signature) return Response.json({ error: "Missing signature" }, { status: 401 });
  const body = await request.text();
  const receiver = new Receiver({
    currentSigningKey: env.QSTASH_CURRENT_SIGNING_KEY!,
    nextSigningKey: env.QSTASH_NEXT_SIGNING_KEY!,
  });
  const verified = await receiver
    .verify({ signature, body, url: request.url })
    .catch(() => false);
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
    const result = await processAuthoritativeRun(parsed.data.runId);
    return Response.json(result);
  } catch (error) {
    logger.error("authoritative run job failed", {
      runId: parsed.data.runId,
      reason: error instanceof Error ? error.message : "unknown",
    });
    // A 5xx tells QStash to retry according to the publish policy.
    return Response.json({ error: "Job failed" }, { status: 500 });
  }
}
