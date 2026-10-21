import { handleVideoCallback, proposalVideosEnabled } from "@/features/proposal-videos/service";
import { logger } from "@/lib/observability/logger";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

/**
 * HyperFrames Cloud calls this when a render ends. Callbacks are unsigned, so
 * the body is ignored: the unguessable token selects the video and its state
 * is read back from the provider's API before anything is stored.
 */
export async function POST(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  if (!proposalVideosEnabled()) return Response.json({ error: "Disabled" }, { status: 503 });
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return Response.json({ error: "Not found" }, { status: 404 });
  try {
    const found = await handleVideoCallback(token);
    return Response.json(found ? { status: "received" } : { error: "Not found" }, { status: found ? 200 : 404 });
  } catch (error) {
    logger.error("proposal video callback failed", { reason: error instanceof Error ? error.message : "unknown" });
    return Response.json({ error: "Try again" }, { status: 500 });
  }
}
